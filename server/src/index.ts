import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import multer from 'multer';
import {
  ActiveMusicMode,
  CampaignRole,
  EvidenceCreatorRole,
  EvidenceDocKind,
  EvidenceNodeKind,
  MusicCategory,
  Prisma,
  PrismaClient,
  SceneMusicMode,
  SceneTokenKind,
} from '@prisma/client';
import {
  STORAGE_DRIVER,
  getPrivateSignedUrl,
  persistPrivateUpload,
  removeStoredFile,
} from './storage.js';

const prisma = new PrismaClient();
const app = express();
const PORT = Number(process.env.PORT) || 3001;

// Atrás do Cloudflare Tunnel / proxy reverso: confiar no primeiro proxy.
app.set('trust proxy', 1);

// CORS restrito por ALLOWED_ORIGINS (ex.: https://seudominio.com,http://localhost:5173).
const ALLOWED_ORIGINS = String(process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean);
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || ALLOWED_ORIGINS.length === 0) {
        callback(null, true);
        return;
      }
      callback(null, ALLOWED_ORIGINS.includes(origin));
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '15mb' }));

// ============================================================================
// ADMIN UNIVERSAL (MESTRE) — cookie HttpOnly assinado por HMAC (30 dias)
// ============================================================================
const ADMIN_COOKIE = 'epifania_admin';
const ADMIN_COOKIE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const MASTER_PASSWORD = process.env.MASTER_PASSWORD || 'argus-mestre';
const ADMIN_SESSION_SECRET =
  process.env.ADMIN_SESSION_SECRET || 'epifania-dev-admin-secret';

function signAdminToken(expMs: number): string {
  const payload = Buffer.from(
    JSON.stringify({ role: 'ADMIN', exp: expMs })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', ADMIN_SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminToken(token: string | null | undefined): boolean {
  if (!token) return false;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return false;
  const expected = crypto
    .createHmac('sha256', ADMIN_SESSION_SECRET)
    .update(payload)
    .digest();
  const actual = Buffer.from(sig, 'base64url');
  if (
    expected.length !== actual.length ||
    !crypto.timingSafeEqual(expected, actual)
  ) {
    return false;
  }
  try {
    const data = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8')
    ) as { role?: string; exp?: number };
    return (
      data.role === 'ADMIN' &&
      typeof data.exp === 'number' &&
      data.exp > Date.now()
    );
  } catch {
    return false;
  }
}

function readCookie(req: express.Request, name: string): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    if (part.slice(0, idx).trim() === name) {
      const raw = part.slice(idx + 1).trim();
      try {
        return decodeURIComponent(raw);
      } catch {
        return raw;
      }
    }
  }
  return null;
}

function isAdminRequest(req: express.Request): boolean {
  return verifyAdminToken(readCookie(req, ADMIN_COOKIE));
}

function adminCookieOptions(req: express.Request) {
  const isProd = process.env.NODE_ENV === 'production';
  const secure = isProd || req.header('x-forwarded-proto') === 'https';
  // Subdomínios do mesmo domínio (seudominio.com <-> mesa.seudominio.com) são
  // same-site: 'lax' funciona. Use COOKIE_SAME_SITE=none se o frontend estiver
  // em outro domínio registrável (exige secure=true).
  const requestedSameSite = String(process.env.COOKIE_SAME_SITE || '')
    .toLowerCase()
    .trim();
  const sameSite: 'lax' | 'strict' | 'none' =
    requestedSameSite === 'none' || requestedSameSite === 'strict'
      ? requestedSameSite
      : 'lax';
  const cookieDomain = isProd
    ? String(process.env.COOKIE_DOMAIN || '').trim()
    : '';
  return {
    httpOnly: true,
    sameSite,
    secure: sameSite === 'none' ? true : secure,
    path: '/',
    ...(cookieDomain ? { domain: cookieDomain } : {}),
  };
}

const requireMaster: express.RequestHandler = (req, res, next) => {
  if (!isAdminRequest(req)) {
    res
      .status(401)
      .json({ error: 'Acesso restrito ao Mestre. Faça login em /mestre.' });
    return;
  }
  next();
};

function safeComparePassword(input: string): boolean {
  const a = crypto.createHash('sha256').update(input).digest();
  const b = crypto.createHash('sha256').update(MASTER_PASSWORD).digest();
  return crypto.timingSafeEqual(a, b);
}

app.post('/api/admin/login', (req, res) => {
  const password =
    typeof req.body?.password === 'string' ? req.body.password : '';
  if (!password || !safeComparePassword(password)) {
    res.status(401).json({ error: 'Senha do Mestre inválida.' });
    return;
  }
  const exp = Date.now() + ADMIN_COOKIE_MAX_AGE_MS;
  res.cookie(ADMIN_COOKIE, signAdminToken(exp), {
    ...adminCookieOptions(req),
    maxAge: ADMIN_COOKIE_MAX_AGE_MS,
  });
  res.json({ isMaster: true });
});

app.post('/api/admin/logout', (req, res) => {
  res.clearCookie(ADMIN_COOKIE, adminCookieOptions(req));
  res.json({ isMaster: false });
});

app.get('/api/admin/me', (req, res) => {
  // Responde 200 com isMaster false quando nao ha sessao de Mestre; evita
  // erro 401 no console do navegador durante o carregamento publico.
  res.json({ isMaster: isAdminRequest(req) });
});

// ============================================================================
// SSE BROADCASTER PARA SINCRONIZAÇÃO EM TEMPO REAL POR CAMPANHA
// ============================================================================
const campaignStreams = new Map<string, Set<express.Response>>();

function broadcastCampaignEvent(
  campaignId: string,
  event:
    | 'lobby_updated'
    | 'campaign_started'
    | 'map_updated'
    | 'character_updated'
    | 'characters_updated'
    | 'gm_updated'
    | 'grants_updated'
    | 'evidence_updated'
    | 'tokens:vitals-updated'
    | 'scene:changed'
    | 'scene_updated'
    | 'skill-tree:updated'
    | 'character:skill-points-updated',
  data: unknown
) {
  const clients = campaignStreams.get(campaignId);
  if (!clients || clients.size === 0) return;
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const client of clients) {
    try {
      client.write(payload);
    } catch {
      clients.delete(client);
    }
  }
}

/** Emite um evento para todas as campanhas conectadas (a arvore e global). */
function broadcastAllCampaignStreams(
  event: 'skill-tree:updated' | 'character:skill-points-updated',
  data: unknown
) {
  for (const campaignId of campaignStreams.keys()) {
    broadcastCampaignEvent(campaignId, event, data);
  }
}

function getSessionId(req: express.Request): string | null {
  // Token persistente do cliente (localStorage); x-session-id segue aceito por compatibilidade
  const headerVal = req.header('x-session-token') ?? req.header('x-session-id');
  if (typeof headerVal === 'string' && headerVal.trim()) {
    return headerVal.trim();
  }
  const queryVal = req.query.sessionToken ?? req.query.sessionId;
  if (typeof queryVal === 'string' && queryVal.trim()) {
    return queryVal.trim();
  }
  return null;
}

// ============================================================================
// SALA DE EVIDÊNCIAS EM TEMPO REAL (SSE por campanha, filtrado por papel)
// ============================================================================
interface EvidenceRoomClient {
  clientId: string;
  sessionId: string | null;
  master: boolean;
  name: string;
  res: express.Response;
}

const evidenceRooms = new Map<string, Set<EvidenceRoomClient>>();

function getEvidenceRoom(campaignId: string): Set<EvidenceRoomClient> {
  let room = evidenceRooms.get(campaignId);
  if (!room) {
    room = new Set();
    evidenceRooms.set(campaignId, room);
  }
  return room;
}

function writeEvidenceEvent(
  res: express.Response,
  event: string,
  data: unknown
) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

/**
 * Envia um evento da sala de evidências apenas para quem pode vê-lo.
 * `toMasters`/`toPlayers` são opcionais: se o papel não tiver payload, o
 * cliente não recebe nada (usado para pistas ocultas e notas exclusivas).
 */
function broadcastEvidenceEvent(
  campaignId: string,
  event: string,
  options: {
    toMasters?: unknown;
    toPlayers?: unknown;
    excludeClientId?: string | null;
  }
) {
  const room = evidenceRooms.get(campaignId);
  if (!room || room.size === 0) return;
  for (const client of Array.from(room)) {
    if (options.excludeClientId && client.clientId === options.excludeClientId) {
      continue;
    }
    const hasPayload = client.master
      ? 'toMasters' in options
      : 'toPlayers' in options;
    if (!hasPayload) continue;
    const payload = client.master ? options.toMasters : options.toPlayers;
    try {
      writeEvidenceEvent(client.res, event, payload);
    } catch {
      room.delete(client);
    }
  }
}

function broadcastEvidencePresence(campaignId: string) {
  const room = evidenceRooms.get(campaignId);
  if (!room || room.size === 0) return;
  const seen = new Map<
    string,
    { clientId: string; name: string; role: 'master' | 'player' }
  >();
  for (const client of room) {
    if (!seen.has(client.clientId)) {
      seen.set(client.clientId, {
        clientId: client.clientId,
        name: client.name,
        role: client.master ? 'master' : 'player',
      });
    }
  }
  const viewers = Array.from(seen.values());
  for (const client of Array.from(room)) {
    try {
      writeEvidenceEvent(client.res, 'evidence:presence', { viewers });
    } catch {
      room.delete(client);
    }
  }
}

function getCampaignIdHeader(req: express.Request): string | null {
  const headerVal = req.header('x-campaign-id');
  return typeof headerVal === 'string' && headerVal.trim() ? headerVal.trim() : null;
}

// ============================================================================
// CHAVE DO MESTRE (PIN), GM TOKEN E TRAVA DE SESSÃO ÚNICA POR AGENTE
// ============================================================================
const DEFAULT_GM_PASS = 'Mestre';
/** Sem heartbeat por 45s, a trava do agente expira e libera o slot. */
const SESSION_LOCK_TTL_MS = 45_000;

function hashGmPass(pass: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pass, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyGmPass(pass: string, storedHash: string | null | undefined): boolean {
  const raw = typeof pass === 'string' ? pass : '';
  if (storedHash && storedHash.startsWith('scrypt$')) {
    const parts = storedHash.split('$');
    const salt = parts[1];
    const expectedHex = parts[2];
    if (!salt || !expectedHex) return false;
    const expected = Buffer.from(expectedHex, 'hex');
    if (expected.length === 0) return false;
    const actual = crypto.scryptSync(raw, salt, expected.length);
    return (
      actual.length === expected.length &&
      crypto.timingSafeEqual(actual, expected)
    );
  }
  // Campanhas antigas sem hash salvo: aceita a chave padrão de testes
  const a = crypto.createHash('sha256').update(raw).digest();
  const b = crypto.createHash('sha256').update(DEFAULT_GM_PASS).digest();
  return crypto.timingSafeEqual(a, b);
}

function hashGmToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function getGmToken(req: express.Request): string | null {
  const raw = req.header('x-gm-token');
  if (typeof raw === 'string' && raw.trim()) return raw.trim();
  // EventSource (SSE) não envia cabeçalhos personalizados: aceita gmToken na query.
  const queryVal = req.query.gmToken;
  return typeof queryVal === 'string' && queryVal.trim() ? queryVal.trim() : null;
}

function hasValidGmToken(
  campaign: { gmTokenHash: string | null },
  req: express.Request
): boolean {
  const raw = getGmToken(req);
  if (!raw || !campaign.gmTokenHash) return false;
  const a = crypto.createHash('sha256').update(raw).digest();
  const b = Buffer.from(campaign.gmTokenHash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Identificador do cliente = token do dispositivo + aba (header x-client-id). */
function getClientId(req: express.Request): string | null {
  const raw = req.header('x-client-id');
  if (typeof raw === 'string' && raw.trim()) return raw.trim();
  const queryVal = req.query.clientId;
  if (typeof queryVal === 'string' && queryVal.trim()) return queryVal.trim();
  return getSessionId(req);
}

/** Mestre autenticado: por gm_token válido ou por membro MASTER da sessão. */
async function isCampaignMaster(
  campaignId: string,
  req: express.Request
): Promise<boolean> {
  if (isAdminRequest(req)) return true;
  const campaign = await prisma.campaign.findUnique({
    where: { id: campaignId },
    select: { gmTokenHash: true },
  });
  if (!campaign) return false;
  if (hasValidGmToken(campaign, req)) return true;
  const sessionId = getSessionId(req);
  if (!sessionId) return false;
  const member = await prisma.campaignMember.findUnique({
    where: { campaignId_sessionId: { campaignId, sessionId } },
    select: { role: true },
  });
  return member?.role === CampaignRole.MASTER;
}

type LockResult = { ok: true } | { ok: false; lockedByOther: boolean };

/**
 * Garante a trava de sessão única (campanha + agente).
 * Bloqueia outro dispositivo/aba com trava ativa; permite retomar a própria.
 */
async function acquireAgentLock(
  tx: Prisma.TransactionClient,
  params: {
    campaignId: string;
    campaignCharacterId: string;
    memberId: string;
    sessionId: string;
    clientId: string;
  }
): Promise<LockResult> {
  const now = new Date();
  const existing = await tx.campaignSession.findUnique({
    where: {
      campaignId_campaignCharacterId: {
        campaignId: params.campaignId,
        campaignCharacterId: params.campaignCharacterId,
      },
    },
  });
  if (
    existing &&
    existing.expiresAt.getTime() > now.getTime() &&
    existing.clientId !== params.clientId
  ) {
    return { ok: false, lockedByOther: true };
  }

  const data = {
    memberId: params.memberId,
    sessionToken: params.sessionId,
    clientId: params.clientId,
    lastHeartbeatAt: now,
    expiresAt: new Date(now.getTime() + SESSION_LOCK_TTL_MS),
  };
  await tx.campaignSession.upsert({
    where: {
      campaignId_campaignCharacterId: {
        campaignId: params.campaignId,
        campaignCharacterId: params.campaignCharacterId,
      },
    },
    create: {
      campaignId: params.campaignId,
      campaignCharacterId: params.campaignCharacterId,
      ...data,
    },
    update: data,
  });
  return { ok: true };
}

/** Nome completo em cache da instância de personagem da campanha. */
function campaignCharacterFullName(cc: {
  firstName: string;
  lastName: string;
}): string {
  return `${cc.firstName} ${cc.lastName}`.trim() || 'Investigador';
}

function formatCampaignCharacterResponse(cc: {
  id: string;
  campaignId: string;
  sourceCharacterId: string | null;
  isNpc: boolean;
  snapshotJson: Prisma.JsonValue;
  updatedAt: Date;
}) {
  const snapshot =
    cc.snapshotJson && typeof cc.snapshotJson === 'object'
      ? (cc.snapshotJson as Record<string, unknown>)
      : {};
  return {
    ...snapshot,
    id: cc.id,
    campaignId: cc.campaignId,
    sourceCharacterId: cc.sourceCharacterId,
    isNpc: cc.isNpc,
    lastSavedAt: cc.updatedAt.toISOString(),
  };
}

/** Campos de identidade em cache para listas e pré-visualizações. */
function extractIdentityCaches(snapshot: unknown) {
  const data = (snapshot && typeof snapshot === 'object'
    ? snapshot
    : {}) as Record<string, unknown>;
  const identity = (data.identity && typeof data.identity === 'object'
    ? data.identity
    : {}) as Record<string, unknown>;
  return {
    firstName: String(identity.firstName ?? '').trim() || 'Sem Nome',
    lastName: String(identity.lastName ?? '').trim(),
    archetype: String(identity.archetype ?? '').trim() || 'Investigador',
    portraitUrl: String(identity.portraitUrl ?? ''),
    portraitFilter: identity.portraitFilter === 'bw' ? 'bw' : 'sepia',
  };
}

/** Remove campos de instância para gravar a cópia própria da campanha. */
function buildInstanceSnapshot(sheet: unknown): Record<string, unknown> {
  const source = (sheet && typeof sheet === 'object' ? sheet : {}) as Record<
    string,
    unknown
  >;
  const {
    id: _id,
    campaignId: _campaignId,
    sourceCharacterId: _sourceCharacterId,
    isNpc: _isNpc,
    lastSavedAt: _lastSavedAt,
    ownerSessionId: _ownerSessionId,
    ...rest
  } = source;
  return rest;
}

const DEFAULT_TACTICAL_MAP_JSON = {
  background: null,
  camera: { x: 80, y: 60, zoom: 0.75 },
  grid: {
    visible: true,
    snapToGrid: true,
    cellSize: 64,
    opacity: 0.35,
    color: 'light',
    metersPerCell: 1.5,
  },
  tokens: [],
  selectedTokenId: null,
  textAnnotations: [],
  selectedTextId: null,
  textToolConfig: {
    fontSize: 18,
    color: '#fef3c7',
    backgroundColor: 'rgba(9, 9, 11, 0.78)',
    align: 'left',
  },
  freehandStrokes: [],
  drawConfig: {
    color: '#f59e0b',
    width: 6,
    eraser: false,
    layerOrder: 'below_tokens',
  },
  fog: {
    baseState: 'clear',
    brushMode: 'hide',
    brushRadius: 72,
    strokes: [],
  },
};

const CAMPAIGN_INCLUDE = {
  members: {
    orderBy: [{ role: 'asc' }, { slotIndex: 'asc' }],
    include: {
      character: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          archetype: true,
          portraitUrl: true,
          portraitFilter: true,
        },
      },
      campaignCharacter: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          archetype: true,
          portraitUrl: true,
          portraitFilter: true,
          isNpc: true,
        },
      },
    },
  },
} satisfies Prisma.CampaignInclude;

type CampaignWithMembers = Prisma.CampaignGetPayload<{
  include: typeof CAMPAIGN_INCLUDE;
}>;

function formatCampaignResponse(
  campaign: CampaignWithMembers,
  sessionId?: string | null
) {
  const members = campaign.members.map((m) => {
    const preview = m.campaignCharacter ?? m.character;
    return {
      id: m.id,
      campaignId: m.campaignId,
      sessionId: m.sessionId,
      displayName: m.displayName,
      role: m.role,
      slotIndex: m.slotIndex,
      isReady: m.isReady,
      lastSeenAt: m.lastSeenAt ? m.lastSeenAt.toISOString() : null,
      characterId: m.characterId,
      campaignCharacterId: m.campaignCharacterId,
      isNpc: m.campaignCharacter?.isNpc ?? false,
      character: preview
        ? {
            id: preview.id,
            firstName: preview.firstName,
            lastName: preview.lastName,
            archetype: preview.archetype,
            portraitUrl: preview.portraitUrl,
            portraitFilter: preview.portraitFilter === 'bw' ? 'bw' : 'sepia',
          }
        : null,
    };
  });

  const currentMember = sessionId
    ? members.find((m) => m.sessionId === sessionId) ?? null
    : null;

  const myMembership = currentMember
    ? {
        role: currentMember.role,
        slotIndex: currentMember.slotIndex,
        isReady: currentMember.isReady,
        displayName: currentMember.displayName,
        characterId: currentMember.characterId,
        campaignCharacterId: currentMember.campaignCharacterId,
        characterName: currentMember.character
          ? `${currentMember.character.firstName} ${currentMember.character.lastName}`.trim()
          : null,
      }
    : null;

  return {
    id: campaign.id,
    name: campaign.name,
    code: campaign.code,
    status: campaign.status,
    createdAt: campaign.createdAt.toISOString(),
    updatedAt: campaign.updatedAt.toISOString(),
    members,
    currentMember,
    myMembership,
    masterCount: members.filter((m) => m.role === 'MASTER').length,
    playerCount: members.filter((m) => m.role === 'PLAYER').length,
    playersCanEditEvidenceBoard: campaign.playersCanEditEvidenceBoard,
  };
}

function generateCampaignCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return `ARG-${suffix}`;
}

const CHARACTER_INCLUDE = {
  skills: true,
  items: { include: { item: true } },
  abilities: { include: { ability: true } },
} as const;

type CharacterWithRelations = Prisma.CharacterGetPayload<{
  include: typeof CHARACTER_INCLUDE;
}>;

function formatCatalogItemResponse(item: {
  id: string;
  name: string;
  category: string;
  price: number;
  weight: number;
  description: string;
  summary: string;
  bonus: string | null;
  damage: string | null;
  range: string | null;
  armor: string | null;
  imageUrl: string | null;
  isCustom: boolean;
}) {
  return {
    id: item.id,
    name: item.name,
    category: item.category,
    price: item.price,
    weight: item.weight,
    description: item.description,
    summary: item.summary,
    stats: {
      bonus: item.bonus ?? undefined,
      damage: item.damage ?? undefined,
      range: item.range ?? undefined,
      armor: item.armor ?? undefined,
    },
    imageUrl: item.imageUrl ?? undefined,
    isCustom: item.isCustom,
  };
}

function formatCharacterResponse(char: CharacterWithRelations) {
  const skillsMap: Record<string, number> = {};
  for (const s of char.skills) {
    skillsMap[s.skillId] = s.level;
  }

  const armorRatings: Record<string, number> = {};
  const customEquipmentMap = new Map<
    string,
    {
      id: string;
      name: string;
      category: string;
      price: number;
      weight: number;
      description: string;
      summary: string;
      stats: {
        bonus?: string;
        damage?: string;
        range?: string;
        armor?: string;
      };
      imageUrl?: string;
      isCustom: boolean;
    }
  >();

  const equippedMap = safeParseEquipped(char.equippedJson);
  const inventory = char.items.map((entry) => {
    if (entry.currentArmorRating !== null && entry.currentArmorRating !== undefined) {
      armorRatings[entry.itemId] = entry.currentArmorRating;
    }
    if (entry.item.isCustom && !customEquipmentMap.has(entry.item.id)) {
      customEquipmentMap.set(
        entry.item.id,
        formatCatalogItemResponse(entry.item)
      );
    }
    return {
      itemId: entry.itemId,
      quantity: entry.quantity,
      equipped: Boolean(equippedMap[entry.itemId]),
    };
  });

  const talents = char.abilities.map((entry) => ({
    instanceId: entry.id,
    catalogId: entry.abilityId,
    name: entry.ability.name,
    category: entry.ability.category as 'especialidade' | 'dom',
    discipline: entry.ability.discipline ?? undefined,
    costLabel: entry.ability.costLabel ?? undefined,
    minCost: entry.ability.minCost,
    maxCost: entry.ability.maxCost,
    selectedPotency: entry.selectedPotency,
    slotCost: entry.ability.slotCost ?? 1,
    description: entry.ability.description,
    isCustom: entry.ability.isCustom,
  }));

  return {
    id: char.id,
    status: 'complete',
    skillPoints: char.skillPoints ?? 0,
    identity: {
      firstName: char.firstName,
      lastName: char.lastName,
      archetype: char.archetype,
      appearance: char.appearance,
      portraitUrl: char.portraitUrl,
      portraitFilter: char.portraitFilter === 'bw' ? 'bw' : 'sepia',
      pride: char.pride,
      prideUsedInSession: char.prideUsedInSession,
      flaw: char.flaw,
      darkSecret: char.darkSecret,
      darkSecretHidden: char.darkSecretHidden,
      bigDream: char.bigDream,
      notes: char.notes,
    },
    attributes: {
      FOR: char.attrFor,
      AGI: char.attrAgi,
      INT: char.attrInt,
      PRE: char.attrPre,
    },
    keyAttribute: char.keyAttribute,
    skills: skillsMap,
    talents,
    customEquipment: Array.from(customEquipmentMap.values()),
    inventory,
    armorRatings,
    moneyBalance: char.moneyBalance,
    moneySpent: char.moneySpent,
    current: {
      health: char.currentHealth,
      stress: char.currentStress,
      sanity: char.currentSanity,
    },
    ownerSessionId: char.ownerSessionId ?? null,
    lastSavedAt: char.updatedAt.toISOString(),
  };
}

// ============================================================================
// VÍNCULO DIRETO COM A FICHA DO CATÁLOGO (referência, sem cópia)
// ============================================================================

type CampaignCharacterRecord = {
  id: string;
  campaignId: string;
  sourceCharacterId: string | null;
  isNpc: boolean;
  firstName: string;
  lastName: string;
  archetype: string;
  portraitUrl: string;
  portraitFilter: string;
  snapshotJson: Prisma.JsonValue;
  updatedAt: Date;
};

/** Formata a ficha da campanha: referência lê o Character real; legado lê o snapshot. */
function formatCampaignSheetWithSource(
  row: CampaignCharacterRecord,
  source?: CharacterWithRelations | null
) {
  if (source && !row.isNpc && row.sourceCharacterId === source.id) {
    return {
      ...formatCharacterResponse(source),
      id: row.id,
      campaignId: row.campaignId,
      sourceCharacterId: row.sourceCharacterId,
      isNpc: false,
      lastSavedAt: source.updatedAt.toISOString(),
    };
  }
  // Fallback de compatibilidade: vínculo sem ficha de origem (ou NPC) usa o snapshot.
  return formatCampaignCharacterResponse(row);
}

function campaignCharacterSourceIds(rows: CampaignCharacterRecord[]): string[] {
  return Array.from(
    new Set(
      rows
        .filter((r) => !r.isNpc && r.sourceCharacterId)
        .map((r) => r.sourceCharacterId as string)
    )
  );
}

async function loadSourceCharacterMap(
  rows: CampaignCharacterRecord[]
): Promise<Map<string, CharacterWithRelations>> {
  const ids = campaignCharacterSourceIds(rows);
  const map = new Map<string, CharacterWithRelations>();
  if (ids.length === 0) return map;
  const sources = await prisma.character.findMany({
    where: { id: { in: ids } },
    include: CHARACTER_INCLUDE,
  });
  for (const source of sources) map.set(source.id, source);
  return map;
}

function formatCampaignSheet(
  row: CampaignCharacterRecord,
  sourceMap?: Map<string, CharacterWithRelations>
) {
  const source = row.sourceCharacterId
    ? sourceMap?.get(row.sourceCharacterId) ?? null
    : null;
  return formatCampaignSheetWithSource(row, source);
}

async function maybeSourceCharacter(
  row: CampaignCharacterRecord
): Promise<CharacterWithRelations | null> {
  if (row.isNpc || !row.sourceCharacterId) return null;
  return prisma.character.findUnique({
    where: { id: row.sourceCharacterId },
    include: CHARACTER_INCLUDE,
  });
}

/** Cria (ou reutiliza) o vínculo de campanha apontando para uma ficha do catálogo. */
async function ensureCampaignReference(
  tx: Prisma.TransactionClient,
  campaignId: string,
  source: CharacterWithRelations
) {
  const existing = await tx.campaignCharacter.findFirst({
    where: { campaignId, sourceCharacterId: source.id, isNpc: false },
    orderBy: { createdAt: 'asc' },
  });
  if (existing) return existing;
  return tx.campaignCharacter.create({
    data: {
      campaignId,
      sourceCharacterId: source.id,
      isNpc: false,
      firstName: source.firstName || 'Sem Nome',
      lastName: source.lastName || '',
      archetype: source.archetype || 'Investigador',
      portraitUrl: source.portraitUrl || '',
      portraitFilter: source.portraitFilter === 'bw' ? 'bw' : 'sepia',
      snapshotJson: { isNpc: false } as Prisma.InputJsonValue,
    },
  });
}

/** Persiste uma ficha de campanha direto no Character de origem (ou snapshot legado). */
async function persistCampaignSheetUpdate(
  row: CampaignCharacterRecord,
  payload: CharacterPayload
): Promise<{ updated: CharacterWithRelations | CampaignCharacterRecord; warning?: string } | null> {
  if (!row.isNpc && row.sourceCharacterId) {
    const id = row.sourceCharacterId;
    const { maxHealth, maxSanity } = computeDerivedCaps(payload.attributes);
    let skillTreeWarnings: string[] = [];
    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.character.findUnique({ where: { id } });
      if (!existing) return null;
      await ensureCustomPayloadItems(tx, payload);
      await tx.characterSkill.deleteMany({ where: { characterId: id } });
      await tx.characterItem.deleteMany({ where: { characterId: id } });
      await tx.characterAbility.deleteMany({ where: { characterId: id } });

      const abilityEntries: Array<{ abilityId: string; selectedPotency: number }> = [];
      for (const t of payload.talents || []) {
        let abilityId = t.catalogId;
        if (!abilityId) {
          abilityId = `custom-ab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          await tx.catalogAbility.create({
            data: {
              id: abilityId,
              name: t.name,
              category: t.category === 'dom' ? 'dom' : 'especialidade',
              discipline: t.discipline ?? null,
              costLabel: t.costLabel ?? null,
              minCost: t.minCost ?? 0,
              maxCost: t.maxCost ?? 0,
              maxStacks: 1,
              slotCost: Math.max(1, Math.round(Number(t.slotCost) || 1)),
              description: t.description,
              isCustom: true,
            },
          });
        }
        abilityEntries.push({
          abilityId,
          selectedPotency: t.selectedPotency ?? t.minCost ?? 0,
        });
      }
      const skillEntries = Object.entries(payload.skills || {})
        .filter(([, level]) => Number(level) > 0)
        .map(([skillId, level]) => ({ skillId, level: Number(level) }));
      const itemEntries = (payload.inventory || [])
        .filter((entry) => entry.quantity > 0)
        .map((entry) => ({
          itemId: entry.itemId,
          quantity: entry.quantity,
          currentArmorRating:
            payload.armorRatings?.[entry.itemId] !== undefined
              ? payload.armorRatings[entry.itemId]
              : null,
        }));

      const updatedChar = await tx.character.update({
        where: { id },
        data: {
          firstName: payload.identity.firstName || existing.firstName,
          lastName: payload.identity.lastName ?? existing.lastName,
          archetype: payload.identity.archetype || existing.archetype,
          appearance: payload.identity.appearance ?? '',
          portraitUrl: payload.identity.portraitUrl ?? '',
          portraitFilter: payload.identity.portraitFilter || 'sepia',
          keyAttribute: payload.keyAttribute || 'INT',
          attrFor: payload.attributes.FOR,
          attrAgi: payload.attributes.AGI,
          attrInt: payload.attributes.INT,
          attrPre: payload.attributes.PRE,
          currentHealth: Math.min(maxHealth, Math.max(0, payload.current.health)),
          maxHealth,
          currentStress: Math.min(6, Math.max(0, payload.current.stress)),
          currentSanity: Math.min(maxSanity, Math.max(0, payload.current.sanity)),
          maxSanity,
          moneyBalance: Math.max(0, payload.moneyBalance ?? 0),
          moneySpent: Math.max(0, payload.moneySpent ?? 0),
          notes: payload.identity.notes ?? '',
          pride: payload.identity.pride ?? '',
          prideUsedInSession: Boolean(payload.identity.prideUsedInSession),
          flaw: payload.identity.flaw ?? '',
          darkSecret: payload.identity.darkSecret ?? '',
          darkSecretHidden: payload.identity.darkSecretHidden ?? true,
          bigDream: payload.identity.bigDream ?? '',
          equippedJson: serializeEquipped(payload.inventory),
          status: 'complete',
          skills: { create: skillEntries },
          items: { create: itemEntries },
          abilities: { create: abilityEntries },
        },
        include: CHARACTER_INCLUDE,
      });
      skillTreeWarnings = await syncCharacterSkillSeeds(tx, id);
      await tx.campaignCharacter.update({
        where: { id: row.id },
        data: {
          firstName: updatedChar.firstName,
          lastName: updatedChar.lastName,
          archetype: updatedChar.archetype,
          portraitUrl: updatedChar.portraitUrl,
          portraitFilter: updatedChar.portraitFilter === 'bw' ? 'bw' : 'sepia',
        },
      });
      return updatedChar;
    });
    if (!updated) return null;
    return { updated, warning: skillTreeWarnings[0] };
  }

  // Legado/NPC sem origem: continua no snapshot da campanha.
  const snapshot = buildInstanceSnapshot(payload);
  const caches = extractIdentityCaches(snapshot);
  const updated = await prisma.campaignCharacter.update({
    where: { id: row.id },
    data: { ...caches, snapshotJson: snapshot as Prisma.InputJsonValue },
  });
  return { updated };
}

// Health check público e leve da Mesa Ao Vivo (sem segredos nem dados).
app.get('/api/health', (_req, res) => {
  res.json({ service: 'table', status: 'ok', timestamp: new Date().toISOString() });
});

// Catálogos (itens e habilidades pré-populados + customizados)
app.get('/api/catalog', async (_req, res) => {
  try {
    const [items, abilities] = await Promise.all([
      prisma.catalogItem.findMany({ where: { isCustom: false }, orderBy: [{ name: 'asc' }] }),
      prisma.catalogAbility.findMany({ where: { isCustom: false }, orderBy: [{ name: 'asc' }] }),
    ]);

    res.json({
      items: items.map(formatCatalogItemResponse),
      abilities: abilities.map((ab) => ({
        id: ab.id,
        name: ab.name,
        category: ab.category,
        discipline: ab.discipline ?? undefined,
        costLabel: ab.costLabel ?? undefined,
        minCost: ab.minCost,
        maxCost: ab.maxCost,
        maxStacks: ab.maxStacks,
        description: ab.description,
        isCustom: ab.isCustom,
      })),
    });
  } catch (error) {
    console.error('Erro ao buscar catálogo:', error);
    res.status(500).json({ error: 'Falha ao carregar catálogo do banco.' });
  }
});

function formatGiftResponse(g: {
  id: string;
  name: string;
  category: string;
  discipline: string | null;
  costLabel: string | null;
  minCost: number;
  maxCost: number;
  maxStacks: number;
  slotCost: number;
  description: string;
  isActive: boolean;
}) {
  return {
    id: g.id,
    name: g.name,
    category: g.category === 'dom' ? 'dom' : 'especialidade',
    discipline: g.discipline ?? undefined,
    costLabel: g.costLabel ?? undefined,
    minCost: g.minCost,
    maxCost: g.maxCost,
    maxStacks: g.maxStacks,
    slotCost: g.slotCost,
    description: g.description,
    isActive: g.isActive,
  };
}

// Catalogo global 24/7 (mesmo formato do Worker).
app.get('/api/catalog/gifts', async (_req, res) => {
  try {
    let gifts = await prisma.catalogGift.findMany({
      where: { isActive: true },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });
    if (gifts.length === 0) {
      const legacy = await prisma.catalogAbility.findMany({
        where: { isCustom: false },
        orderBy: { name: 'asc' },
      });
      const mapped = legacy.map((g) =>
        formatGiftResponse({
          id: g.id,
          name: g.name,
          category: g.category,
          discipline: g.discipline,
          costLabel: g.costLabel,
          minCost: g.minCost,
          maxCost: g.maxCost,
          maxStacks: g.maxStacks,
          slotCost: 1,
          description: g.description,
          isActive: true,
        })
      );
      res.json({ gifts: mapped, abilities: mapped, unavailable: false });
      return;
    }
    const mapped = gifts.map(formatGiftResponse);
    res.json({ gifts: mapped, abilities: mapped, unavailable: false });
  } catch {
    res.json({ gifts: [], abilities: [], unavailable: true });
  }
});

app.get('/api/catalog/equipment', async (_req, res) => {
  try {
    let items = await prisma.catalogEquipment.findMany({
      where: { isActive: true },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });
    if (items.length === 0) {
      const legacy = await prisma.catalogItem.findMany({
        where: { isCustom: false },
        orderBy: { name: 'asc' },
      });
      const mapped = legacy.map((i) => ({
        ...formatCatalogItemResponse(i),
        isActive: true,
      }));
      res.json({ items: mapped, unavailable: false });
      return;
    }
    res.json({
      items: items.map((i) => ({
        id: i.id,
        name: i.name,
        category: i.category,
        price: i.price,
        weight: i.weight,
        description: i.description,
        summary: i.summary,
        stats: {
          bonus: i.bonus ?? undefined,
          damage: i.damage ?? undefined,
          range: i.range ?? undefined,
          armor: i.armor ?? undefined,
        },
        imageUrl: i.imageUrl ?? undefined,
        isActive: i.isActive,
      })),
      unavailable: false,
    });
  } catch {
    res.json({ items: [], unavailable: true });
  }
});

const giftBodyToData = (body: Record<string, unknown>) => ({
  name: String(body.name || '').trim(),
  category: body.category === 'dom' ? 'dom' : 'especialidade',
  discipline: body.discipline ? String(body.discipline) : null,
  costLabel: body.costLabel ? String(body.costLabel) : null,
  minCost: Math.max(0, Math.round(Number(body.minCost) || 0)),
  maxCost: Math.max(0, Math.round(Number(body.maxCost) || 0)),
  maxStacks: Math.max(1, Math.round(Number(body.maxStacks) || 1)),
  slotCost: Math.max(1, Math.round(Number(body.slotCost) || 1)),
  description: String(body.description || ''),
});

const equipmentBodyToData = (body: Record<string, unknown>) => {
  const stats = (body.stats ?? {}) as Record<string, unknown>;
  return {
    name: String(body.name || '').trim(),
    category: String(body.category || 'Equipamentos'),
    price: Math.max(0, Math.round(Number(body.price) || 0)),
    weight: Math.max(0, Number(body.weight) || 0),
    description: String(body.description || ''),
    summary: String(body.summary || ''),
    bonus: stats.bonus ? String(stats.bonus) : (body.bonus ? String(body.bonus) : null),
    damage: stats.damage ? String(stats.damage) : (body.damage ? String(body.damage) : null),
    range: stats.range ? String(stats.range) : (body.range ? String(body.range) : null),
    armor: stats.armor ? String(stats.armor) : (body.armor ? String(body.armor) : null),
    imageUrl: body.imageUrl ? String(body.imageUrl) : null,
  };
};

app.post('/api/catalog/gifts', requireMaster, async (req, res) => {
  try {
    const data = giftBodyToData(req.body ?? {});
    if (!data.name) {
      res.status(400).json({ error: 'Informe o nome do dom ou especialidade.' });
      return;
    }
    const created = await prisma.catalogGift.create({
      data: {
        id: req.body?.id ? String(req.body.id) : `gift-${Date.now()}`,
        ...data,
      },
    });
    res.status(201).json(formatGiftResponse(created));
  } catch {
    res.status(500).json({ error: 'Falha ao criar dom no catálogo.' });
  }
});

app.patch('/api/catalog/gifts/:id', requireMaster, async (req, res) => {
  try {
    const data = giftBodyToData(req.body ?? {});
    const patch: Record<string, unknown> = { ...data };
    if (!data.name) delete patch.name;
    if (req.body?.isActive !== undefined) patch.isActive = Boolean(req.body.isActive);
    const updated = await prisma.catalogGift.update({
      where: { id: String(req.params.id) },
      data: patch,
    });
    res.json(formatGiftResponse(updated));
  } catch {
    res.status(404).json({ error: 'Dom não encontrado no catálogo.' });
  }
});

app.delete('/api/catalog/gifts/:id', requireMaster, async (req, res) => {
  try {
    const updated = await prisma.catalogGift.update({
      where: { id: String(req.params.id) },
      data: { isActive: false },
    });
    res.json({ ok: true, id: updated.id, isActive: false });
  } catch {
    res.status(404).json({ error: 'Dom não encontrado no catálogo.' });
  }
});

app.post('/api/catalog/equipment', requireMaster, async (req, res) => {
  try {
    const data = equipmentBodyToData(req.body ?? {});
    if (!data.name) {
      res.status(400).json({ error: 'Informe o nome do item.' });
      return;
    }
    const created = await prisma.catalogEquipment.create({
      data: {
        id: req.body?.id ? String(req.body.id) : `eq-${Date.now()}`,
        ...data,
        summary: data.summary || data.category,
      },
    });
    res.status(201).json({ ...created, stats: {
      bonus: created.bonus ?? undefined,
      damage: created.damage ?? undefined,
      range: created.range ?? undefined,
      armor: created.armor ?? undefined,
    } });
  } catch {
    res.status(500).json({ error: 'Falha ao criar item no catálogo.' });
  }
});

app.patch('/api/catalog/equipment/:id', requireMaster, async (req, res) => {
  try {
    const data = equipmentBodyToData(req.body ?? {});
    const patch: Record<string, unknown> = { ...data };
    if (!data.name) delete patch.name;
    if (req.body?.summary === undefined) delete patch.summary;
    if (req.body?.isActive !== undefined) patch.isActive = Boolean(req.body.isActive);
    const updated = await prisma.catalogEquipment.update({
      where: { id: String(req.params.id) },
      data: patch,
    });
    res.json({ ...updated, stats: {
      bonus: updated.bonus ?? undefined,
      damage: updated.damage ?? undefined,
      range: updated.range ?? undefined,
      armor: updated.armor ?? undefined,
    } });
  } catch {
    res.status(404).json({ error: 'Item não encontrado no catálogo.' });
  }
});

app.delete('/api/catalog/equipment/:id', requireMaster, async (req, res) => {
  try {
    const updated = await prisma.catalogEquipment.update({
      where: { id: String(req.params.id) },
      data: { isActive: false },
    });
    res.json({ ok: true, id: updated.id, isActive: false });
  } catch {
    res.status(404).json({ error: 'Item não encontrado no catálogo.' });
  }
});

app.post('/api/catalog/items', async (req, res) => {
  try {
    const body = req.body;
    const id = body.id || `custom-eq-${Date.now()}`;
    const created = await prisma.catalogItem.create({
      data: {
        id,
        name: String(body.name || 'Item Personalizado'),
        category: String(body.category || 'Equipamentos'),
        price: Math.max(0, Math.round(Number(body.price) || 0)),
        weight: Math.max(0, Number(body.weight) || 0),
        description: String(body.description || ''),
        summary: String(body.summary || body.category || ''),
        bonus: body.stats?.bonus ?? null,
        damage: body.stats?.damage ?? null,
        range: body.stats?.range ?? null,
        armor: body.stats?.armor ?? null,
        imageUrl: body.imageUrl ?? null,
        isCustom: true,
      },
    });
    res.status(201).json(formatCatalogItemResponse(created));
  } catch (error) {
    console.error('Erro ao criar item:', error);
    res.status(500).json({ error: 'Falha ao criar item no catálogo.' });
  }
});

app.post('/api/catalog/abilities', async (req, res) => {
  try {
    const body = req.body;
    const id = body.id || `custom-ab-${Date.now()}`;
    const created = await prisma.catalogAbility.create({
      data: {
        id,
        name: String(body.name || 'Habilidade Personalizada'),
        category: body.category === 'dom' ? 'dom' : 'especialidade',
        discipline: body.discipline ?? null,
        costLabel: body.costLabel ?? null,
        minCost: Number(body.minCost) || 0,
        maxCost: Number(body.maxCost) || 0,
        maxStacks: Number(body.maxStacks) || 1,
        slotCost: Math.max(1, Math.round(Number(body.slotCost) || 1)),
        description: String(body.description || ''),
        isCustom: true,
      },
    });
    res.status(201).json({
      id: created.id,
      name: created.name,
      category: created.category,
      discipline: created.discipline ?? undefined,
      costLabel: created.costLabel ?? undefined,
      minCost: created.minCost,
      maxCost: created.maxCost,
      maxStacks: created.maxStacks,
      description: created.description,
      isCustom: created.isCustom,
    });
  } catch (error) {
    console.error('Erro ao criar habilidade:', error);
    res.status(500).json({ error: 'Falha ao criar habilidade no catálogo.' });
  }
});

// Listagem de personagens para o Hub de Seleção (respeitando papel na campanha)
app.get('/api/characters', async (req, res) => {
  try {
    const campaignId =
      typeof req.query.campaignId === 'string' && req.query.campaignId.trim()
        ? req.query.campaignId.trim()
        : null;
    const sessionId = getSessionId(req);
    if (req.query.status === 'draft') {
      res.status(400).json({
        error: 'Rascunhos ficam apenas no navegador e não são armazenados no servidor.',
      });
      return;
    }

    const notDraft = { status: { not: 'draft' } } as const;

    if (campaignId) {
      const members = await prisma.campaignMember.findMany({
        where: { campaignId },
      });
      const requester = sessionId
        ? members.find((m) => m.sessionId === sessionId)
        : undefined;
      const campaignAuth = await prisma.campaign.findUnique({
        where: { id: campaignId },
        select: { gmTokenHash: true },
      });
      const requesterIsMaster =
        requester?.role === CampaignRole.MASTER ||
        Boolean(campaignAuth && hasValidGmToken(campaignAuth, req));

      if (requesterIsMaster) {
        // Mestre enxerga todos os investigadores da campanha (vinculados aos jogadores) + investigadores livres
        const linkedIds = members
          .map((m) => m.characterId)
          .filter((id): id is string => Boolean(id));
        const chars = await prisma.character.findMany({
          where:
            linkedIds.length > 0
              ? {
                  AND: [
                    notDraft,
                    {
                      OR: [
                        { id: { in: linkedIds } },
                        { ownerSessionId: sessionId },
                        { ownerSessionId: null },
                      ],
                    },
                  ],
                }
              : notDraft,
          include: CHARACTER_INCLUDE,
          orderBy: { updatedAt: 'desc' },
        });
        res.json(chars.map(formatCharacterResponse));
        return;
      }

      if (requester?.role === CampaignRole.PLAYER && sessionId) {
        const chars = await prisma.character.findMany({
          where: {
            AND: [
              notDraft,
              {
                OR: [
                  ...(requester.characterId ? [{ id: requester.characterId }] : []),
                  { ownerSessionId: sessionId },
                  { ownerSessionId: null },
                ],
              },
            ],
          },
          include: CHARACTER_INCLUDE,
          orderBy: { updatedAt: 'desc' },
        });
        res.json(chars.map(formatCharacterResponse));
        return;
      }
    }

    const chars = await prisma.character.findMany({
      where: notDraft,
      include: CHARACTER_INCLUDE,
      orderBy: { updatedAt: 'desc' },
    });
    res.json(chars.map(formatCharacterResponse));
  } catch (error) {
    console.error('Erro ao listar personagens:', error);
    res.status(500).json({ error: 'Falha ao listar personagens.' });
  }
});

app.get('/api/characters/:id', async (req, res) => {
  try {
    const char = await prisma.character.findUnique({
      where: { id: req.params.id },
      include: CHARACTER_INCLUDE,
    });
    if (!char) {
      res.status(404).json({ error: 'Investigador não encontrado.' });
      return;
    }
    res.json(formatCharacterResponse(char));
  } catch (error) {
    console.error('Erro ao buscar personagem:', error);
    res.status(500).json({ error: 'Falha ao buscar investigador.' });
  }
});

// Seleção do Agente em outro dispositivo: assume a posse do registro pelo token
// da sessão para que a ficha e as anotações voltem a pertencer a este navegador.
app.post('/api/characters/:id/claim', async (req, res) => {
  try {
    const sessionId = getSessionId(req);
    if (!sessionId) {
      res.status(400).json({ error: 'Token de sessão é obrigatório.' });
      return;
    }
    const char = await prisma.character.findUnique({
      where: { id: req.params.id },
      include: CHARACTER_INCLUDE,
    });
    if (!char) {
      res.status(404).json({ error: 'Agente não encontrado.' });
      return;
    }
    if (char.ownerSessionId === sessionId) {
      res.json(formatCharacterResponse(char));
      return;
    }
    const updated = await prisma.character.update({
      where: { id: char.id },
      data: { ownerSessionId: sessionId },
      include: CHARACTER_INCLUDE,
    });
    res.json(formatCharacterResponse(updated));
  } catch (error) {
    console.error('Erro ao selecionar agente:', error);
    res.status(500).json({ error: 'Falha ao selecionar agente.' });
  }
});

interface CharacterPayload {
  identity: {
    firstName: string;
    lastName: string;
    archetype?: string;
    appearance?: string;
    portraitUrl?: string;
    portraitFilter?: string;
    pride?: string;
    prideUsedInSession?: boolean;
    flaw?: string;
    darkSecret?: string;
    darkSecretHidden?: boolean;
    bigDream?: string;
    notes?: string;
  };
  attributes: { FOR: number; AGI: number; INT: number; PRE: number };
  keyAttribute: string;
  skills: Record<string, number>;
  talents: Array<{
    catalogId?: string;
    name: string;
    category: string;
    discipline?: string;
    costLabel?: string;
    minCost?: number;
    maxCost?: number;
    selectedPotency?: number;
    slotCost?: number;
    description: string;
    isCustom?: boolean;
  }>;
  inventory: Array<{ itemId: string; quantity: number; equipped?: boolean }>;
  customEquipment?: Array<{
    id?: string;
    name?: string;
    category?: string;
    price?: number;
    weight?: number;
    description?: string;
    summary?: string;
    stats?: { bonus?: string; damage?: string; range?: string; armor?: string };
    imageUrl?: string;
  }>;
  armorRatings?: Record<string, number>;
  moneyBalance: number;
  moneySpent: number;
  current: { health: number; stress: number; sanity: number };
  status?: 'complete';
}

/** Garante que itens personalizados existam antes do vinculo em character_items. */
async function ensureCustomPayloadItems(
  tx: Prisma.TransactionClient,
  payload: CharacterPayload
): Promise<void> {
  for (const item of payload.customEquipment || []) {
    const id = String(item.id || '');
    if (!id) continue;
    const stats = item.stats || {};
    await tx.catalogItem.upsert({
      where: { id },
      create: {
        id,
        name: item.name || 'Item Personalizado',
        category: item.category || 'Equipamentos',
        price: Math.max(0, Math.round(Number(item.price) || 0)),
        weight: Math.max(0, Number(item.weight) || 0),
        description: item.description || '',
        summary: item.summary || item.category || '',
        bonus: stats.bonus ?? null,
        damage: stats.damage ?? null,
        range: stats.range ?? null,
        armor: stats.armor ?? null,
        imageUrl: item.imageUrl ?? null,
        isCustom: true,
      },
      update: {},
    });
  }
  for (const talent of payload.talents || []) {
    const id = String(talent.catalogId || '');
    if (!id) continue;
    const slotCost = Math.max(1, Math.round(Number(talent.slotCost) || 1));
    await tx.catalogAbility.upsert({
      where: { id },
      create: {
        id,
        name: talent.name || 'Talento Personalizado',
        category: talent.category === 'dom' ? 'dom' : 'especialidade',
        discipline: talent.discipline ?? null,
        costLabel: talent.costLabel ?? null,
        minCost: Math.max(0, Math.round(Number(talent.minCost) || 0)),
        maxCost: Math.max(0, Math.round(Number(talent.maxCost) || 0)),
        maxStacks: 1,
        slotCost,
        description: talent.description || '',
        isCustom: true,
      },
      update: talent.slotCost != null ? { slotCost } : {},
    });
  }
}

function safeParseEquipped(json: string | null | undefined): Record<string, boolean> {
  try {
    const parsed = JSON.parse(json || '{}');
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

function serializeEquipped(inventory: CharacterPayload['inventory'] | undefined): string {
  const map: Record<string, boolean> = {};
  for (const entry of inventory || []) {
    if (entry?.itemId && entry.equipped) map[entry.itemId] = true;
  }
  return JSON.stringify(map);
}

function computeDerivedCaps(attrs: CharacterPayload['attributes']) {
  const maxHealth = Math.max(1, Math.ceil((attrs.FOR + attrs.AGI) / 2) + 1);
  const maxSanity = Math.max(4, 10 + (attrs.INT - 4));
  return { maxHealth, maxSanity };
}

function validateSheetRules(payload: CharacterPayload): string | null {
  const { FOR, AGI, INT, PRE } = payload.attributes;
  const totalAttr = FOR + AGI + INT + PRE;
  if (totalAttr > 14) {
    return `Total de atributos (${totalAttr}) excede o limite de 14 pontos.`;
  }

  const totalSkills = Object.values(payload.skills || {}).reduce(
    (sum, v) => sum + (Number(v) || 0),
    0
  );
  if (totalSkills > 10) {
    return `Total de perícias (${totalSkills}) excede o limite de 10 pontos.`;
  }

  const maxTalents = Math.floor((INT + PRE) / 2);
  const usedTalentSlots = (payload.talents || []).reduce(
    (sum, t) => sum + Math.max(1, Math.round(Number(t.slotCost) || 1)),
    0
  );
  if (usedTalentSlots > maxTalents) {
    return `Total de vagas de Especialidades e Dons (${usedTalentSlots}) excede o limite (${maxTalents}).`;
  }

  return null;
}

app.post('/api/characters', async (req, res) => {
  try {
    const payload = req.body as CharacterPayload & { isNpc?: unknown };
    const sessionId = getSessionId(req);
    const adminCreate = isAdminRequest(req);
    if (!adminCreate && !sessionId) {
      res.status(401).json({ error: 'Sessão não identificada.' });
      return;
    }
    const validationError = validateSheetRules(payload);
    if (validationError) {
      res.status(400).json({ error: validationError });
      return;
    }

    const { maxHealth, maxSanity } = computeDerivedCaps(payload.attributes);

    let skillTreeWarnings: string[] = [];
    const created = await prisma.$transaction(async (tx) => {
      await ensureCustomPayloadItems(tx, payload);
      // Garante que habilidades personalizadas existam em catalog_abilities
      const abilityEntries: Array<{ abilityId: string; selectedPotency: number }> = [];
      for (const t of payload.talents || []) {
        let abilityId = t.catalogId;
        if (!abilityId) {
          abilityId = `custom-ab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          await tx.catalogAbility.create({
            data: {
              id: abilityId,
              name: t.name,
              category: t.category === 'dom' ? 'dom' : 'especialidade',
              discipline: t.discipline ?? null,
              costLabel: t.costLabel ?? null,
              minCost: t.minCost ?? 0,
              maxCost: t.maxCost ?? 0,
              maxStacks: 1,
              slotCost: Math.max(1, Math.round(Number(t.slotCost) || 1)),
              description: t.description,
              isCustom: true,
            },
          });
        }
        abilityEntries.push({
          abilityId,
          selectedPotency: t.selectedPotency ?? t.minCost ?? 0,
        });
      }

      const skillEntries = Object.entries(payload.skills || {})
        .filter(([, level]) => Number(level) > 0)
        .map(([skillId, level]) => ({ skillId, level: Number(level) }));

      const itemEntries = (payload.inventory || [])
        .filter((entry) => entry.quantity > 0)
        .map((entry) => ({
          itemId: entry.itemId,
          quantity: entry.quantity,
          currentArmorRating:
            payload.armorRatings?.[entry.itemId] !== undefined
              ? payload.armorRatings[entry.itemId]
              : null,
        }));

      const newChar = await tx.character.create({
        data: {
          firstName: payload.identity.firstName || 'Novo',
          lastName: payload.identity.lastName || 'Investigador',
          archetype: payload.identity.archetype || 'Investigador de Campo',
          appearance: payload.identity.appearance || '',
          portraitUrl: payload.identity.portraitUrl || '',
          portraitFilter: payload.identity.portraitFilter || 'sepia',
          keyAttribute: payload.keyAttribute || 'INT',
          attrFor: payload.attributes.FOR,
          attrAgi: payload.attributes.AGI,
          attrInt: payload.attributes.INT,
          attrPre: payload.attributes.PRE,
          currentHealth: Math.min(maxHealth, payload.current?.health ?? maxHealth),
          maxHealth,
          currentStress: Math.min(6, Math.max(0, payload.current?.stress ?? 0)),
          currentSanity: Math.min(maxSanity, payload.current?.sanity ?? maxSanity),
          maxSanity,
          moneyBalance: payload.moneyBalance ?? 1000,
          moneySpent: payload.moneySpent ?? 0,
          notes: payload.identity.notes || '',
          pride: payload.identity.pride || '',
          prideUsedInSession: Boolean(payload.identity.prideUsedInSession),
          flaw: payload.identity.flaw || '',
          darkSecret: payload.identity.darkSecret || '',
          darkSecretHidden: payload.identity.darkSecretHidden ?? true,
          bigDream: payload.identity.bigDream || '',
          equippedJson: serializeEquipped(payload.inventory),
          ownerSessionId: sessionId ?? null,
          status: 'complete',
          skills: { create: skillEntries },
          items: { create: itemEntries },
          abilities: { create: abilityEntries },
        },
        include: CHARACTER_INCLUDE,
      });
      skillTreeWarnings = await syncCharacterSkillSeeds(tx, newChar.id);
      return newChar;
    });

    res.status(201).json({
      ...formatCharacterResponse(created),
      ...(skillTreeWarnings.length > 0 ? { skillTreeWarnings } : {}),
    });
  } catch (error) {
    console.error('Erro ao criar personagem:', error);
    res.status(500).json({ error: 'Falha ao salvar novo investigador.' });
  }
});

const updateCharacterHandler: express.RequestHandler = async (req, res) => {
  try {
    const id = String(req.params.id);
    const sessionId = getSessionId(req);
    const campaignId = getCampaignIdHeader(req);
    const payload = req.body as CharacterPayload;
    const validationError = validateSheetRules(payload);
    if (validationError) {
      res.status(400).json({ error: validationError });
      return;
    }

    const adminEdit = isAdminRequest(req);
    if (!adminEdit) {
      const targetOwner = await prisma.character.findUnique({
        where: { id },
        select: { ownerSessionId: true },
      });
      if (
        targetOwner &&
        targetOwner.ownerSessionId &&
        targetOwner.ownerSessionId !== sessionId
      ) {
        res.status(403).json({
          error: 'Jogadores não podem editar a ficha de outro participante.',
        });
        return;
      }
    }
    if (!adminEdit && campaignId && sessionId) {
      const member = await prisma.campaignMember.findUnique({
        where: { campaignId_sessionId: { campaignId, sessionId } },
      });
      if (!member) {
        res.status(403).json({ error: 'Você não pertence a esta campanha.' });
        return;
      }
      if (member.role === CampaignRole.PLAYER) {
        const targetChar = await prisma.character.findUnique({
          where: { id },
          select: { ownerSessionId: true },
        });
        const isOwnLinked = member.characterId === id;
        const isOwner =
          targetChar?.ownerSessionId === sessionId ||
          targetChar?.ownerSessionId === null;
        if (!isOwnLinked && !isOwner) {
          res.status(403).json({
            error: 'Jogadores não podem editar a ficha de outro participante.',
          });
          return;
        }
      }
    }

    const { maxHealth, maxSanity } = computeDerivedCaps(payload.attributes);

    let skillTreeWarnings: string[] = [];
    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.character.findUnique({ where: { id } });
      if (!existing) return null;

      await ensureCustomPayloadItems(tx, payload);
      await tx.characterSkill.deleteMany({ where: { characterId: id } });
      await tx.characterItem.deleteMany({ where: { characterId: id } });
      await tx.characterAbility.deleteMany({ where: { characterId: id } });

      const abilityEntries: Array<{ abilityId: string; selectedPotency: number }> = [];
      for (const t of payload.talents || []) {
        let abilityId = t.catalogId;
        if (!abilityId) {
          abilityId = `custom-ab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          await tx.catalogAbility.create({
            data: {
              id: abilityId,
              name: t.name,
              category: t.category === 'dom' ? 'dom' : 'especialidade',
              discipline: t.discipline ?? null,
              costLabel: t.costLabel ?? null,
              minCost: t.minCost ?? 0,
              maxCost: t.maxCost ?? 0,
              maxStacks: 1,
              slotCost: Math.max(1, Math.round(Number(t.slotCost) || 1)),
              description: t.description,
              isCustom: true,
            },
          });
        }
        abilityEntries.push({
          abilityId,
          selectedPotency: t.selectedPotency ?? t.minCost ?? 0,
        });
      }

      const skillEntries = Object.entries(payload.skills || {})
        .filter(([, level]) => Number(level) > 0)
        .map(([skillId, level]) => ({ skillId, level: Number(level) }));

      const itemEntries = (payload.inventory || [])
        .filter((entry) => entry.quantity > 0)
        .map((entry) => ({
          itemId: entry.itemId,
          quantity: entry.quantity,
          currentArmorRating:
            payload.armorRatings?.[entry.itemId] !== undefined
              ? payload.armorRatings[entry.itemId]
              : null,
        }));

      const updatedChar = await tx.character.update({
        where: { id },
        data: {
          firstName: payload.identity.firstName || existing.firstName,
          lastName: payload.identity.lastName ?? existing.lastName,
          archetype: payload.identity.archetype || existing.archetype,
          appearance: payload.identity.appearance ?? '',
          portraitUrl: payload.identity.portraitUrl ?? '',
          portraitFilter: payload.identity.portraitFilter || 'sepia',
          keyAttribute: payload.keyAttribute || 'INT',
          attrFor: payload.attributes.FOR,
          attrAgi: payload.attributes.AGI,
          attrInt: payload.attributes.INT,
          attrPre: payload.attributes.PRE,
          currentHealth: Math.min(maxHealth, Math.max(0, payload.current.health)),
          maxHealth,
          currentStress: Math.min(6, Math.max(0, payload.current.stress)),
          currentSanity: Math.min(maxSanity, Math.max(0, payload.current.sanity)),
          maxSanity,
          moneyBalance: Math.max(0, payload.moneyBalance ?? 0),
          moneySpent: Math.max(0, payload.moneySpent ?? 0),
          notes: payload.identity.notes ?? '',
          pride: payload.identity.pride ?? '',
          prideUsedInSession: Boolean(payload.identity.prideUsedInSession),
          flaw: payload.identity.flaw ?? '',
          darkSecret: payload.identity.darkSecret ?? '',
          darkSecretHidden: payload.identity.darkSecretHidden ?? true,
          bigDream: payload.identity.bigDream ?? '',
          equippedJson: serializeEquipped(payload.inventory),
          status: 'complete',
          skills: { create: skillEntries },
          items: { create: itemEntries },
          abilities: { create: abilityEntries },
        },
        include: CHARACTER_INCLUDE,
      });
      skillTreeWarnings = await syncCharacterSkillSeeds(tx, id);
      return updatedChar;
    });

    if (!updated) {
      res.status(404).json({ error: 'Investigador não encontrado.' });
      return;
    }

    const formatted = formatCharacterResponse(updated);
    if (campaignId) {
      broadcastCampaignEvent(campaignId, 'character_updated', {
        characterId: id,
        character: formatted,
      });
    }

    res.json({
      ...formatted,
      ...(skillTreeWarnings.length > 0 ? { skillTreeWarnings } : {}),
    });
  } catch (error) {
    console.error('Erro ao atualizar personagem:', error);
    res.status(500).json({ error: 'Falha ao atualizar investigador.' });
  }
};

// PATCH (novo cliente) e PUT (compatibilidade) usam o mesmo handler.
app.put('/api/characters/:id', updateCharacterHandler);
app.patch('/api/characters/:id', updateCharacterHandler);

app.delete('/api/characters/:id', async (req, res) => {
  try {
    const id = req.params.id;
    const sessionId = getSessionId(req);
    const campaignId = getCampaignIdHeader(req);

    if (!isAdminRequest(req)) {
      const targetChar = await prisma.character.findUnique({
        where: { id },
        select: { ownerSessionId: true },
      });
      if (!targetChar) {
        res.status(404).json({ error: 'Investigador não encontrado.' });
        return;
      }
      if (targetChar.ownerSessionId !== sessionId) {
        res.status(403).json({
          error: 'Jogadores só podem excluir seus próprios personagens.',
        });
        return;
      }
    }

    if (!isAdminRequest(req) && campaignId && sessionId) {
      const member = await prisma.campaignMember.findUnique({
        where: { campaignId_sessionId: { campaignId, sessionId } },
      });
      if (!member) {
        res.status(403).json({ error: 'Você não pertence a esta campanha.' });
        return;
      }
      if (member.role === CampaignRole.PLAYER) {
        const targetChar = await prisma.character.findUnique({
          where: { id },
          select: { ownerSessionId: true },
        });
        if (
          member.characterId !== id &&
          targetChar?.ownerSessionId &&
          targetChar.ownerSessionId !== sessionId
        ) {
          res.status(403).json({
            error: 'Jogadores não podem excluir a ficha de outro participante.',
          });
          return;
        }
      }
    }

    await prisma.character.delete({ where: { id } });
    if (campaignId) {
      const refreshed = await prisma.campaign.findUnique({
        where: { id: campaignId },
        include: CAMPAIGN_INCLUDE,
      });
      if (refreshed) {
        broadcastCampaignEvent(
          campaignId,
          'lobby_updated',
          formatCampaignResponse(refreshed)
        );
      }
    }
    res.json({ ok: true });
  } catch (error) {
    console.error('Erro ao excluir personagem:', error);
    res.status(500).json({ error: 'Falha ao excluir investigador.' });
  }
});

// ============================================================================
// ROTAS DE CAMPANHAS, LOBBY (1 MASTER / 7 PLAYERS), NOTAS E MAPA TÁTICO
// ============================================================================

app.get('/api/campaigns', async (req, res) => {
  try {
    const sessionId = getSessionId(req);
    const campaigns = await prisma.campaign.findMany({
      where: isAdminRequest(req) ? undefined : { status: 'ACTIVE' },
      include: CAMPAIGN_INCLUDE,
      orderBy: { updatedAt: 'desc' },
    });
    res.json(campaigns.map((c) => formatCampaignResponse(c, sessionId)));
  } catch (error) {
    console.error('Erro ao listar campanhas:', error);
    res.status(500).json({ error: 'Falha ao listar campanhas.' });
  }
});

app.post('/api/campaigns', requireMaster, async (req, res) => {
  try {
    const sessionId = getSessionId(req);
    const name = String(req.body?.name || '').trim() || 'Nova Investigação Argus';
    const displayName =
      String(req.body?.displayName || '').trim() || 'Mestre';
    const gmPassInput =
      typeof req.body?.gmPass === 'string' && req.body.gmPass.trim()
        ? req.body.gmPass.trim()
        : DEFAULT_GM_PASS;
    const result = await prisma.$transaction(async (tx) => {
      let code = generateCampaignCode();
      for (let attempt = 0; attempt < 5; attempt++) {
        const exists = await tx.campaign.findUnique({ where: { code } });
        if (!exists) break;
        code = generateCampaignCode();
      }

      // O Mestre universal (cookie admin) não ocupa vaga em CampaignMember.
      const createMembership = false;
      void displayName;

      const campaign = await tx.campaign.create({
        data: {
          name,
          code,
          status: 'ACTIVE',
          gmPassHash: hashGmPass(gmPassInput),
          tacticalMap: {
            create: {
              stateJson: DEFAULT_TACTICAL_MAP_JSON,
              version: 1,
            },
          },
          ...(createMembership && sessionId
            ? {
                members: {
                  create: {
                    sessionId,
                    displayName: displayName,
                    role: CampaignRole.MASTER,
                    slotIndex: 0,
                    isReady: false,
                  },
                },
              }
            : {}),
        },
        include: CAMPAIGN_INCLUDE,
      });

      const firstScene = await tx.tacticalScene.create({
        data: {
          campaignId: campaign.id,
          title: 'Cena 01 — Principal',
          groupName: 'Ato I',
          sortOrder: 0,
        },
      });
      const linked = await tx.campaign.update({
        where: { id: campaign.id },
        data: { activeSceneId: firstScene.id },
        include: CAMPAIGN_INCLUDE,
      });

      return { campaign: linked } as const;
    });

    res.status(201).json(formatCampaignResponse(result.campaign, sessionId));
  } catch (error) {
    console.error('Erro ao criar campanha:', error);
    res.status(500).json({ error: 'Falha ao criar campanha.' });
  }
});

// Renomear campanha — exclusivo do Mestre
app.put('/api/campaigns/:id', requireMaster, async (req, res) => {
  try {
    const name = String(req.body?.name ?? '').trim();
    if (!name) {
      res.status(400).json({ error: 'Informe o nome da campanha.' });
      return;
    }
    const updated = await prisma.campaign.update({
      where: { id: String(req.params.id) },
      data: { name },
      include: CAMPAIGN_INCLUDE,
    });
    broadcastCampaignEvent(updated.id, 'lobby_updated', formatCampaignResponse(updated));
    res.json(formatCampaignResponse(updated, getSessionId(req)));
  } catch (error) {
    console.error('Erro ao atualizar campanha:', error);
    res.status(500).json({ error: 'Falha ao atualizar campanha.' });
  }
});

// Excluir campanha — exclusivo do Mestre
app.delete('/api/campaigns/:id', requireMaster, async (req, res) => {
  try {
    await prisma.campaign.delete({ where: { id: String(req.params.id) } });
    res.json({ ok: true });
  } catch (error) {
    console.error('Erro ao excluir campanha:', error);
    res.status(500).json({ error: 'Falha ao excluir campanha.' });
  }
});

// Vínculo silencioso: o jogador escolhe um investigador e entra na mesa.
app.post('/api/campaigns/:id/select-character', async (req, res) => {
  try {
    const campaignId = req.params.id;
    const sessionId = getSessionId(req);
    const clientId = getClientId(req) || sessionId;
    if (!sessionId || !clientId) {
      res.status(400).json({ error: 'Token de sessão é obrigatório.' });
      return;
    }
    const campaignCharacterId =
      typeof req.body?.campaignCharacterId === 'string'
        ? req.body.campaignCharacterId.trim()
        : '';
    if (!campaignCharacterId) {
      res.status(400).json({ error: 'Selecione um investigador.' });
      return;
    }

    const result = await prisma.$transaction(async (tx) => {
      const campaign = await tx.campaign.findUnique({
        where: { id: campaignId },
        include: { members: true },
      });
      if (!campaign) {
        return { errorStatus: 404, error: 'Campanha não encontrada.' } as const;
      }
      const instance = await tx.campaignCharacter.findFirst({
        where: { id: campaignCharacterId, campaignId },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          isNpc: true,
          sourceCharacterId: true,
        },
      });
      if (!instance) {
        return {
          errorStatus: 404,
          error: 'Investigador não encontrado nesta campanha.',
        } as const;
      }
      if (instance.isNpc) {
        return {
          errorStatus: 403,
          error: 'NPCs não podem ser usados como personagem de jogador.',
        } as const;
      }

      const players = campaign.members.filter(
        (m) => m.role === CampaignRole.PLAYER
      );

      const now = new Date();
      const activeLock = await tx.campaignSession.findUnique({
        where: {
          campaignId_campaignCharacterId: { campaignId, campaignCharacterId },
        },
      });
      // Trava vale só para presença online ativa (TTL) de outra aba/dispositivo.
      if (
        activeLock &&
        activeLock.expiresAt.getTime() > now.getTime() &&
        activeLock.clientId !== clientId
      ) {
        return {
          errorStatus: 409,
          error: 'Este investigador já está em uso por outro jogador nesta campanha.',
        } as const;
      }

      const mine = campaign.members.find((m) => m.sessionId === sessionId);
      if (!mine && players.length >= 7) {
        return {
          errorStatus: 409,
          error: 'A campanha já atingiu o limite máximo de 7 jogadores.',
        } as const;
      }

      const data = {
        campaignCharacterId,
        characterId: instance.sourceCharacterId ?? null,
        displayName: campaignCharacterFullName(instance),
        role: CampaignRole.PLAYER,
        lastSeenAt: now,
      };
      let memberId: string;
      if (mine) {
        const updatedMember = await tx.campaignMember.update({
          where: { id: mine.id },
          data,
        });
        memberId = updatedMember.id;
      } else {
        const occupied = new Set(players.map((p) => p.slotIndex));
        let slot = 0;
        for (let s = 1; s <= 7; s++) {
          if (!occupied.has(s)) {
            slot = s;
            break;
          }
        }
        if (!slot) {
          return {
            errorStatus: 409,
            error: 'Nenhuma vaga de jogador disponível.',
          } as const;
        }
        const createdMember = await tx.campaignMember.create({
          data: {
            campaignId,
            sessionId,
            slotIndex: slot,
            isReady: true,
            ...data,
          },
        });
        memberId = createdMember.id;
      }

      if (mine?.campaignCharacterId && mine.campaignCharacterId !== campaignCharacterId) {
        await tx.campaignSession.deleteMany({
          where: {
            campaignId,
            campaignCharacterId: mine.campaignCharacterId,
            clientId,
          },
        });
      }
      // O mesmo investigador fica vinculado a um único assento por vez.
      await tx.campaignMember.updateMany({
        where: {
          campaignId,
          role: CampaignRole.PLAYER,
          campaignCharacterId,
          sessionId: { not: sessionId },
        },
        data: { campaignCharacterId: null, characterId: null },
      });

      await tx.campaignSession.upsert({
        where: {
          campaignId_campaignCharacterId: { campaignId, campaignCharacterId },
        },
        create: {
          campaignId,
          campaignCharacterId,
          memberId,
          sessionToken: sessionId,
          clientId,
          lastHeartbeatAt: now,
          expiresAt: new Date(now.getTime() + SESSION_LOCK_TTL_MS),
        },
        update: {
          memberId,
          sessionToken: sessionId,
          clientId,
          lastHeartbeatAt: now,
          expiresAt: new Date(now.getTime() + SESSION_LOCK_TTL_MS),
        },
      });

      const refreshed = await tx.campaign.findUniqueOrThrow({
        where: { id: campaignId },
        include: CAMPAIGN_INCLUDE,
      });
      return { campaign: refreshed } as const;
    });

    if ('error' in result && result.error) {
      res.status(result.errorStatus ?? 400).json({ error: result.error });
      return;
    }

    broadcastCampaignEvent(
      campaignId,
      'lobby_updated',
      formatCampaignResponse(result.campaign!, sessionId)
    );
    res.json(formatCampaignResponse(result.campaign!, sessionId));
  } catch (error) {
    console.error('Erro ao vincular investigador:', error);
    res.status(500).json({ error: 'Falha ao vincular investigador à campanha.' });
  }
});

// Presença leve: heartbeat e lista de investigadores online na campanha.
app.post('/api/campaigns/:id/presence', async (req, res) => {
  try {
    const campaignId = req.params.id;
    const sessionId = getSessionId(req);
    if (sessionId) {
      await prisma.campaignMember.updateMany({
        where: { campaignId, sessionId },
        data: { lastSeenAt: new Date() },
      });
    }
    res.json({ ok: true });
  } catch {
    res.json({ ok: true });
  }
});

app.get('/api/campaigns/:id/presence', async (req, res) => {
  try {
    const campaignId = req.params.id;
    const sessionId = getSessionId(req);
    const clientId = getClientId(req) || sessionId;
    const now = new Date();
    const [members, locks] = await Promise.all([
      prisma.campaignMember.findMany({
        where: {
          campaignId,
          role: CampaignRole.PLAYER,
          campaignCharacterId: { not: null },
        },
        include: {
          campaignCharacter: {
            select: {
              id: true,
              campaignId: true,
              sourceCharacterId: true,
              isNpc: true,
              firstName: true,
              lastName: true,
              archetype: true,
              portraitUrl: true,
              portraitFilter: true,
              snapshotJson: true,
              updatedAt: true,
              source: {
                select: {
                  id: true,
                  firstName: true,
                  lastName: true,
                  archetype: true,
                  portraitUrl: true,
                  portraitFilter: true,
                },
              },
            },
          },
        },
        orderBy: { slotIndex: 'asc' },
      }),
      // Somente travas dentro do TTL contam como presença online agora.
      prisma.campaignSession.findMany({
        where: { campaignId, expiresAt: { gt: now } },
      }),
    ]);
    const lockByChar = new Map(locks.map((l) => [l.campaignCharacterId, l]));
    res.json(
      members
        .filter((m) => Boolean(m.campaignCharacter))
        .map((m) => {
          const cc = m.campaignCharacter!;
          const preview = cc.source ?? cc;
          const lock = m.campaignCharacterId
            ? lockByChar.get(m.campaignCharacterId)
            : undefined;
          return {
            memberId: m.id,
            campaignCharacterId: m.campaignCharacterId,
            sourceCharacterId: cc.sourceCharacterId ?? null,
            name: campaignCharacterFullName(preview),
            archetype: preview.archetype,
            portraitUrl: preview.portraitUrl,
            portraitFilter: preview.portraitFilter === 'bw' ? 'bw' : 'sepia',
            slotIndex: m.slotIndex,
            online: Boolean(lock),
            lastSeenAt: lock
              ? lock.lastHeartbeatAt.toISOString()
              : m.lastSeenAt
                ? m.lastSeenAt.toISOString()
                : null,
            isMe: lock ? lock.clientId === clientId : m.sessionId === sessionId,
          };
        })
    );
  } catch (error) {
    console.error('Erro ao carregar presença:', error);
    res.status(500).json({ error: 'Falha ao carregar presença da campanha.' });
  }
});

app.get('/api/campaigns/code/:code', async (req, res) => {
  try {
    const sessionId = getSessionId(req);
    const code = String(req.params.code || '').trim().toUpperCase();
    const campaign = await prisma.campaign.findUnique({
      where: { code },
      include: CAMPAIGN_INCLUDE,
    });
    if (!campaign) {
      res.status(404).json({ error: 'Campanha não encontrada para este código.' });
      return;
    }
    res.json(formatCampaignResponse(campaign, sessionId));
  } catch (error) {
    console.error('Erro ao buscar campanha por código:', error);
    res.status(500).json({ error: 'Falha ao buscar campanha pelo código.' });
  }
});

app.get('/api/campaigns/:id', async (req, res) => {
  try {
    const sessionId = getSessionId(req);
    const campaign = await prisma.campaign.findUnique({
      where: { id: req.params.id },
      include: CAMPAIGN_INCLUDE,
    });
    if (!campaign) {
      res.status(404).json({ error: 'Campanha não encontrada.' });
      return;
    }
    res.json(formatCampaignResponse(campaign, sessionId));
  } catch (error) {
    console.error('Erro ao carregar campanha:', error);
    res.status(500).json({ error: 'Falha ao carregar campanha.' });
  }
});

app.get('/api/campaigns/:id/events', async (req, res) => {
  const campaignId = req.params.id;
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  let set = campaignStreams.get(campaignId);
  if (!set) {
    set = new Set();
    campaignStreams.set(campaignId, set);
  }
  set.add(res);

  res.write(`event: connected\ndata: ${JSON.stringify({ campaignId })}\n\n`);

  const keepAlive = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(keepAlive);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(keepAlive);
    campaignStreams.get(campaignId)?.delete(res);
  });
});

app.post('/api/campaigns/:id/join', async (req, res) => {
  try {
    const campaignId = req.params.id;
    const sessionId = getSessionId(req);
    const clientId = getClientId(req) || sessionId;
    if (!sessionId || !clientId) {
      res.status(400).json({ error: 'Cabeçalho x-session-id é obrigatório.' });
      return;
    }

    const displayName = String(req.body?.displayName || '').trim();
    const requestedRole: CampaignRole =
      req.body?.role === 'MASTER' ? CampaignRole.MASTER : CampaignRole.PLAYER;
    const requestedSlot =
      typeof req.body?.slotIndex === 'number' ? req.body.slotIndex : undefined;
    // Instância de personagem da campanha (cópia por snapshot). O campo legado
    // `characterId` também é aceito como id da instância.
    const requestedCampaignCharacterId =
      (typeof req.body?.campaignCharacterId === 'string' &&
      req.body.campaignCharacterId.trim()
        ? req.body.campaignCharacterId.trim()
        : null) ??
      (typeof req.body?.characterId === 'string' && req.body.characterId.trim()
        ? req.body.characterId.trim()
        : null);

    const result = await prisma.$transaction(async (tx) => {
      const campaign = await tx.campaign.findUnique({
        where: { id: campaignId },
        include: { members: true },
      });
      if (!campaign) {
        return { errorStatus: 404, error: 'Campanha não encontrada.' } as const;
      }

      const existing = campaign.members.find((m) => m.sessionId === sessionId);

      // --- Já é membro: retoma o assento e revalida a trava do investigador ---
      if (existing) {
        if (existing.role === CampaignRole.PLAYER) {
          const instanceId =
            requestedCampaignCharacterId ?? existing.campaignCharacterId;
          if (!instanceId) {
            return {
              errorStatus: 400,
              error: 'Selecione um investigador antes de entrar no lobby.',
            } as const;
          }
          const instance = await tx.campaignCharacter.findFirst({
            where: { id: instanceId, campaignId },
            select: { id: true, firstName: true, lastName: true, isNpc: true },
          });
          if (!instance) {
            return {
              errorStatus: 404,
              error: 'Investigador não encontrado nesta campanha.',
            } as const;
          }
          if (instance.isNpc) {
            return {
              errorStatus: 403,
              error: 'NPCs não podem ser usados como personagem de jogador.',
            } as const;
          }

          const lock = await acquireAgentLock(tx, {
            campaignId,
            campaignCharacterId: instanceId,
            memberId: existing.id,
            sessionId,
            clientId,
          });
          if (!lock.ok) {
            return {
              errorStatus: 409,
              error: `O investigador "${campaignCharacterFullName(instance)}" já está em uso nesta campanha por outro dispositivo ou aba.`,
            } as const;
          }

          // O mesmo investigador fica vinculado a um único assento por vez.
          await tx.campaignMember.updateMany({
            where: {
              campaignId,
              role: CampaignRole.PLAYER,
              campaignCharacterId: instanceId,
              sessionId: { not: sessionId },
            },
            data: { campaignCharacterId: null, characterId: null },
          });

          if (existing.campaignCharacterId !== instanceId) {
            // Trocou de investigador: libera a trava do anterior desta aba
            await tx.campaignSession.deleteMany({
              where: {
                campaignId,
                sessionToken: sessionId,
                clientId,
                campaignCharacterId: { not: instanceId },
              },
            });
            await tx.campaignMember.update({
              where: { id: existing.id },
              data: {
                campaignCharacterId: instanceId,
                characterId: null,
                displayName: campaignCharacterFullName(instance),
              },
            });
          }
        }

        const refreshed = await tx.campaign.findUniqueOrThrow({
          where: { id: campaignId },
          include: CAMPAIGN_INCLUDE,
        });
        return { campaign: refreshed } as const;
      }

      // --- Novo membro ---
      if (requestedRole === CampaignRole.MASTER) {
        const hasMaster = campaign.members.some(
          (m) => m.role === CampaignRole.MASTER
        );
        if (hasMaster) {
          return {
            errorStatus: 409,
            error: 'Esta campanha já possui um Mestre. Use "Entrar como Mestre" com a chave para recuperar o cargo.',
          } as const;
        }
        await tx.campaignMember.create({
          data: {
            campaignId,
            sessionId,
            displayName: displayName || 'Mestre',
            role: CampaignRole.MASTER,
            slotIndex: 0,
            isReady: false,
          },
        });
      } else {
        if (!requestedCampaignCharacterId) {
          return {
            errorStatus: 400,
            error: 'Selecione um investigador antes de entrar no lobby.',
          } as const;
        }

        const players = campaign.members.filter(
          (m) => m.role === CampaignRole.PLAYER
        );

        const instance = await tx.campaignCharacter.findFirst({
          where: { id: requestedCampaignCharacterId, campaignId },
          select: { id: true, firstName: true, lastName: true, isNpc: true },
        });
        if (!instance) {
          return {
            errorStatus: 404,
            error: 'Investigador não encontrado nesta campanha.',
          } as const;
        }
        if (instance.isNpc) {
          return {
            errorStatus: 403,
            error: 'NPCs não podem ser usados como personagem de jogador.',
          } as const;
        }

        // O mesmo investigador ocupa no máximo um assento por campanha.
        // Se o assento é de outra sessão: bloqueia se a trava estiver ativa;
        // caso contrário (timeout/desconexão), assume o assento liberado.
        const occupiedByAgent = players.find(
          (p) =>
            p.campaignCharacterId === requestedCampaignCharacterId &&
            p.sessionId !== sessionId
        );
        let takeoverSlot: number | undefined;
        if (occupiedByAgent) {
          const activeLock = await tx.campaignSession.findUnique({
            where: {
              campaignId_campaignCharacterId: {
                campaignId,
                campaignCharacterId: requestedCampaignCharacterId,
              },
            },
          });
          if (
            activeLock &&
            activeLock.expiresAt.getTime() > Date.now() &&
            activeLock.clientId !== clientId
          ) {
            return {
              errorStatus: 409,
              error: `O investigador "${campaignCharacterFullName(instance)}" já está em uso nesta campanha por outro dispositivo ou aba.`,
            } as const;
          }
          takeoverSlot = occupiedByAgent.slotIndex;
          await tx.campaignMember.delete({ where: { id: occupiedByAgent.id } });
          await tx.campaignSession.deleteMany({
            where: { campaignId, campaignCharacterId: requestedCampaignCharacterId },
          });
        }

        if (players.length >= 7 && takeoverSlot === undefined) {
          return {
            errorStatus: 409,
            error: 'A campanha já atingiu o limite máximo de 7 jogadores.',
          } as const;
        }

        const occupiedSlots = new Set(
          players
            .filter((p) => p.id !== occupiedByAgent?.id)
            .map((p) => p.slotIndex)
        );
        let chosenSlot = takeoverSlot ?? requestedSlot;
        if (chosenSlot !== undefined) {
          if (
            chosenSlot < 1 ||
            chosenSlot > 7 ||
            (occupiedSlots.has(chosenSlot) && chosenSlot !== takeoverSlot)
          ) {
            return {
              errorStatus: 409,
              error: 'O slot de jogador escolhido já está ocupado ou é inválido.',
            } as const;
          }
        } else {
          for (let s = 1; s <= 7; s++) {
            if (!occupiedSlots.has(s)) {
              chosenSlot = s;
              break;
            }
          }
        }

        if (!chosenSlot) {
          return {
            errorStatus: 409,
            error: 'Nenhum slot de jogador disponível.',
          } as const;
        }

        const created = await tx.campaignMember.create({
          data: {
            campaignId,
            sessionId,
            displayName: campaignCharacterFullName(instance),
            role: CampaignRole.PLAYER,
            slotIndex: chosenSlot,
            isReady: false,
            campaignCharacterId: requestedCampaignCharacterId,
          },
        });

        const lock = await acquireAgentLock(tx, {
          campaignId,
          campaignCharacterId: requestedCampaignCharacterId,
          memberId: created.id,
          sessionId,
          clientId,
        });
        if (!lock.ok) {
          return {
            errorStatus: 409,
            error: `O investigador "${campaignCharacterFullName(instance)}" já está em uso nesta campanha por outro dispositivo ou aba.`,
          } as const;
        }
      }

      const refreshed = await tx.campaign.findUniqueOrThrow({
        where: { id: campaignId },
        include: CAMPAIGN_INCLUDE,
      });
      return { campaign: refreshed } as const;
    });

    if ('error' in result && result.error) {
      res.status(result.errorStatus ?? 400).json({ error: result.error });
      return;
    }

    const formatted = formatCampaignResponse(result.campaign!, sessionId);
    broadcastCampaignEvent(
      campaignId,
      'lobby_updated',
      formatCampaignResponse(result.campaign!)
    );
    res.json(formatted);
  } catch (error) {
    console.error('Erro ao entrar na campanha:', error);
    res.status(500).json({ error: 'Falha ao entrar na campanha.' });
  }
});

// ============================================================================
// PERSONAGENS DA CAMPANHA (CÓPIA POR SNAPSHOT — campaign_characters)
// ============================================================================

/**
 * Autorização de campanha: gm_token válido OU membro da campanha.
 * Com `allowNonMember` (pré-lobby), aceita qualquer cliente com sessão
 * identificada; nesse caso as rotas só expõem personagens jogáveis (isNpc=false).
 */
async function resolveCampaignAccess(
  campaignId: string,
  req: express.Request,
  options?: { allowNonMember?: boolean }
) {
  const sessionId = getSessionId(req);
  const campaign = await prisma.campaign.findUnique({
    where: { id: campaignId },
    select: { gmTokenHash: true },
  });
  if (!campaign) {
    return { ok: false as const, status: 404, error: 'Campanha não encontrada.' };
  }
  const gmOk = isAdminRequest(req) || hasValidGmToken(campaign, req);
  const member = sessionId
    ? await prisma.campaignMember.findUnique({
        where: { campaignId_sessionId: { campaignId, sessionId } },
      })
    : null;
  if (!gmOk && !member) {
    if (options?.allowNonMember && sessionId) {
      return { ok: true as const, gmOk, member: null, sessionId };
    }
    return {
      ok: false as const,
      status: sessionId ? 403 : 401,
      error: 'Acesso restrito aos membros da campanha.',
    };
  }
  return { ok: true as const, gmOk, member, sessionId };
}

// Lista as instâncias da campanha. O Mestre vê tudo (inclui NPCs); jogadores
// veem apenas os investigadores jogáveis (isNpc = false).
app.get('/api/campaigns/:id/characters', async (req, res) => {
  try {
    const campaignId = req.params.id;
    const access = await resolveCampaignAccess(campaignId, req, {
      allowNonMember: true,
    });
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    const isMaster =
      access.gmOk || access.member?.role === CampaignRole.MASTER;
    const includeNpcs = isMaster && req.query.includeNpcs !== '0';
    const rows = await prisma.campaignCharacter.findMany({
      where: { campaignId, ...(includeNpcs ? {} : { isNpc: false }) },
      orderBy: [{ isNpc: 'asc' }, { firstName: 'asc' }, { lastName: 'asc' }],
    });
    const sourceMap = await loadSourceCharacterMap(rows);
    res.json(rows.map((row) => formatCampaignSheet(row, sourceMap)));
  } catch (error) {
    console.error('Erro ao listar personagens da campanha:', error);
    res.status(500).json({ error: 'Falha ao listar personagens da campanha.' });
  }
});

// Lista leve de personagens da campanha para o seletor de tokens do Mestre.
app.get('/api/campaigns/:id/characters/light', async (req, res) => {
  try {
    const campaignId = String(req.params.id);
    const access = await resolveCampaignAccess(campaignId, req);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    const isMaster =
      access.gmOk || access.member?.role === CampaignRole.MASTER;
    if (!isMaster) {
      res.status(403).json({ error: 'Acesso restrito ao Mestre.' });
      return;
    }
    const rows = await prisma.campaignCharacter.findMany({
      where: { campaignId },
      orderBy: [{ isNpc: 'asc' }, { firstName: 'asc' }, { lastName: 'asc' }],
      include: {
        source: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            archetype: true,
            portraitUrl: true,
            maxHealth: true,
            currentHealth: true,
            currentStress: true,
          },
        },
      },
    });
    res.json(
      rows.map((cc) => {
        const summary = cc.source
          ? summaryFromCharacter(cc.source)
          : summaryFromCampaignCharacter(cc);
        const preview = cc.source ?? cc;
        return {
          id: cc.id,
          characterId: cc.sourceCharacterId,
          name: summary.name,
          isNpc: cc.isNpc,
          portraitUrl: preview.portraitUrl || '',
          hpCurrent: summary.hpCurrent,
          hpMax: summary.hpMax,
          stressCurrent: summary.stressCurrent,
          stressMax: summary.stressMax,
        };
      })
    );
  } catch (error) {
    console.error('Erro ao listar personagens leves:', error);
    res.status(500).json({ error: 'Falha ao listar personagens da campanha.' });
  }
});

app.get('/api/campaigns/:id/characters/:instanceId', async (req, res) => {
  try {
    const campaignId = req.params.id;
    const access = await resolveCampaignAccess(campaignId, req);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    const row = await prisma.campaignCharacter.findFirst({
      where: { id: String(req.params.instanceId), campaignId },
    });
    if (!row) {
      res.status(404).json({ error: 'Personagem não encontrado nesta campanha.' });
      return;
    }
    const isMaster =
      access.gmOk || access.member?.role === CampaignRole.MASTER;
    if (row.isNpc && !isMaster) {
      res.status(403).json({ error: 'NPCs são visíveis apenas para o Mestre.' });
      return;
    }
    const source = await maybeSourceCharacter(row);
    res.json(formatCampaignSheetWithSource(row, source));
  } catch (error) {
    console.error('Erro ao carregar personagem da campanha:', error);
    res.status(500).json({ error: 'Falha ao carregar personagem da campanha.' });
  }
});

// Cria uma instância própria da campanha, a partir de um snapshot novo ou de
// uma cópia do catálogo global (sourceCharacterId).
app.post('/api/campaigns/:id/characters', async (req, res) => {
  try {
    const campaignId = req.params.id;
    const access = await resolveCampaignAccess(campaignId, req, {
      allowNonMember: true,
    });
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    const isMaster =
      access.gmOk || access.member?.role === CampaignRole.MASTER;
    // Jogadores comuns não podem criar NPCs; forçamos isNpc: false no registro e no snapshot
    const wantNpc = isMaster ? Boolean(req.body?.isNpc) : false;

    let snapshot: Record<string, unknown>;
    let sourceCharacterId: string | null = null;
    const sourceId =
      typeof req.body?.sourceCharacterId === 'string' &&
      req.body.sourceCharacterId.trim()
        ? req.body.sourceCharacterId.trim()
        : null;
    if (sourceId) {
      const source = await prisma.character.findUnique({
        where: { id: sourceId },
        include: CHARACTER_INCLUDE,
      });
      if (!source) {
        res.status(404).json({ error: 'Personagem de origem não encontrado no catálogo.' });
        return;
      }
      // Jogador/investigador: referência direta à ficha do catálogo.
      if (!wantNpc) {
        const linked = await prisma.$transaction(async (tx) =>
          ensureCampaignReference(tx, campaignId, source)
        );
        broadcastCampaignEvent(campaignId, 'characters_updated', {
          type: 'created',
          campaignCharacterId: linked.id,
        });
        res.status(201).json(formatCampaignSheetWithSource(linked, source));
        return;
      }
      // NPC legado: snapshot da campanha a partir do catálogo.
      snapshot = buildInstanceSnapshot(formatCharacterResponse(source));
      sourceCharacterId = source.id;
    } else if (req.body?.snapshot && typeof req.body.snapshot === 'object') {
      snapshot = buildInstanceSnapshot(req.body.snapshot);
    } else {
      res.status(400).json({ error: 'Snapshot do personagem é obrigatório.' });
      return;
    }

    snapshot.isNpc = wantNpc;

    const caches = extractIdentityCaches(snapshot);
    const created = await prisma.campaignCharacter.create({
      data: {
        campaignId,
        sourceCharacterId,
        isNpc: wantNpc,
        ...caches,
        snapshotJson: snapshot as Prisma.InputJsonValue,
      },
    });

    broadcastCampaignEvent(campaignId, 'characters_updated', {
      type: 'created',
      campaignCharacterId: created.id,
    });
    res.status(201).json(formatCampaignCharacterResponse(created));
  } catch (error) {
    console.error('Erro ao criar personagem da campanha:', error);
    res.status(500).json({ error: 'Falha ao criar personagem na campanha.' });
  }
});

// Salva a ficha da instância (Mestre ou dono do assento). Não toca no catálogo.
app.put('/api/campaigns/:id/characters/:instanceId', async (req, res) => {
  try {
    const campaignId = req.params.id;
    const access = await resolveCampaignAccess(campaignId, req);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    const row = await prisma.campaignCharacter.findFirst({
      where: { id: String(req.params.instanceId), campaignId },
    });
    if (!row) {
      res.status(404).json({ error: 'Personagem não encontrado nesta campanha.' });
      return;
    }
    const isMaster =
      access.gmOk || access.member?.role === CampaignRole.MASTER;
    const isOwner = access.member?.campaignCharacterId === row.id;
    if (!isMaster && (!isOwner || row.isNpc)) {
      res.status(403).json({
        error: 'Você só pode editar o seu próprio personagem nesta campanha.',
      });
      return;
    }

    const snapshot = buildInstanceSnapshot(req.body?.snapshot ?? req.body);
    if (!snapshot || Object.keys(snapshot).length === 0) {
      res.status(400).json({ error: 'Snapshot do personagem é obrigatório.' });
      return;
    }
    const nextIsNpc = isMaster
      ? Boolean(req.body?.isNpc ?? snapshot.isNpc ?? row.isNpc)
      : row.isNpc;
    if (row.isNpc || nextIsNpc) {
      snapshot.isNpc = nextIsNpc;
    }

    const payload = snapshot as unknown as CharacterPayload;
    const validationError = validateSheetRules(payload);
    if (validationError) {
      res.status(400).json({ error: validationError });
      return;
    }
    const result = await persistCampaignSheetUpdate(row, payload);
    if (!result) {
      res.status(404).json({ error: 'Investigador do catálogo não encontrado.' });
      return;
    }
    const updated = result.updated as CampaignCharacterRecord;
    const source =
      'skills' in result.updated && 'items' in result.updated
        ? (result.updated as CharacterWithRelations)
        : null;
    const formatted = source
      ? formatCampaignSheetWithSource(row, source)
      : formatCampaignSheetWithSource(updated, null);
    broadcastCampaignEvent(campaignId, 'character_updated', {
      characterId: row.id,
      character: formatted,
    });
    broadcastCampaignEvent(campaignId, 'characters_updated', {
      type: 'updated',
      campaignCharacterId: row.id,
    });
    // Atualiza os tokens vinculados (barras de Vida e Estresse) sem F5.
    const vitalsSummary = source
      ? summaryFromCharacter(source)
      : summaryFromCampaignCharacter(updated);
    await emitVitalsForCampaignCharacter(
      campaignId,
      row.id,
      row.sourceCharacterId,
      {
        hpCurrent: vitalsSummary.hpCurrent,
        hpMax: vitalsSummary.hpMax,
        stressCurrent: vitalsSummary.stressCurrent,
        stressMax: vitalsSummary.stressMax,
      }
    );
    res.json({
      ...formatted,
      ...(result.warning ? { skillTreeWarnings: [result.warning] } : {}),
    });
  } catch (error) {
    console.error('Erro ao salvar personagem da campanha:', error);
    res.status(500).json({ error: 'Falha ao salvar personagem da campanha.' });
  }
});

// Adiciona um item encontrado/obtido na sessão direto na ficha real do personagem.
app.post('/api/campaigns/:id/characters/:instanceId/items', async (req, res) => {
  try {
    const campaignId = req.params.id;
    const access = await resolveCampaignAccess(campaignId, req);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    const row = await prisma.campaignCharacter.findFirst({
      where: { id: String(req.params.instanceId), campaignId },
    });
    if (!row) {
      res.status(404).json({ error: 'Personagem não encontrado nesta campanha.' });
      return;
    }
    const isMaster =
      access.gmOk || access.member?.role === CampaignRole.MASTER;
    const isOwner = access.member?.campaignCharacterId === row.id;
    if (!isMaster && (!isOwner || row.isNpc)) {
      res.status(403).json({
        error: 'Você só pode adicionar itens ao seu próprio personagem nesta campanha.',
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const name = String(body.name ?? '').trim().slice(0, 80);
    if (!name) {
      res.status(400).json({ error: 'Informe o nome do item.' });
      return;
    }
    const rawWeight = Number(body.weight);
    const weight = Number.isFinite(rawWeight)
      ? Math.max(0, Math.min(999, rawWeight))
      : 0;
    const rawQty = Number(body.quantity);
    const quantity = Number.isFinite(rawQty)
      ? Math.max(1, Math.min(99, Math.round(rawQty)))
      : 1;
    const description = String(body.description ?? '').trim().slice(0, 1000);
    const category =
      String(body.category ?? '').trim().slice(0, 40) || 'Equipamentos';
    const imageUrl =
      typeof body.imageUrl === 'string' && body.imageUrl.trim()
        ? body.imageUrl.trim().slice(0, 2000)
        : null;
    const itemId = `camp-item-${crypto.randomUUID().slice(0, 8)}`;

    let formatted: Record<string, unknown>;
    let isReference = false;
    const sourceId = !row.isNpc ? row.sourceCharacterId : null;
    if (sourceId) {
      const sourceExists = await prisma.character.findUnique({
        where: { id: sourceId },
        select: { id: true },
      });
      if (sourceExists) {
        isReference = true;
        await prisma.$transaction(async (tx) => {
          await tx.catalogItem.create({
            data: {
              id: itemId,
              name,
              category,
              price: 0,
              weight,
              description,
              summary: description || category,
              imageUrl,
              isCustom: true,
            },
          });
          await tx.characterItem.create({
            data: { characterId: sourceId, itemId, quantity },
          });
          await tx.character.update({
            where: { id: sourceId },
            data: { updatedAt: new Date() },
          });
        });
        const source = await prisma.character.findUniqueOrThrow({
          where: { id: sourceId },
          include: CHARACTER_INCLUDE,
        });
        formatted = formatCampaignSheetWithSource(row, source);
      } else {
        formatted = {};
      }
    } else {
      formatted = {};
    }

    if (!isReference) {
      // Fallback de compatibilidade para fichas antigas sem origem no catálogo.
      const snapshot = buildInstanceSnapshot(formatCampaignCharacterResponse(row));
      const customEquipment = Array.isArray(snapshot.customEquipment)
        ? [...(snapshot.customEquipment as Array<Record<string, unknown>>)]
        : [];
      customEquipment.push({
        id: itemId,
        name,
        category,
        price: 0,
        weight,
        description,
        summary: description || category,
        imageUrl: imageUrl ?? undefined,
        stats: {},
        isCustom: true,
      });
      snapshot.customEquipment = customEquipment;
      const inventory = Array.isArray(snapshot.inventory)
        ? [...(snapshot.inventory as Array<Record<string, unknown>>)]
        : [];
      inventory.push({ itemId, quantity, equipped: false });
      snapshot.inventory = inventory;
      const caches = extractIdentityCaches(snapshot);
      const updatedRow = await prisma.campaignCharacter.update({
        where: { id: row.id },
        data: {
          ...caches,
          snapshotJson: snapshot as Prisma.InputJsonValue,
        },
      });
      formatted = formatCampaignCharacterResponse(updatedRow);
    }

    broadcastCampaignEvent(campaignId, 'character_updated', {
      characterId: row.id,
      character: formatted,
    });
    broadcastCampaignEvent(campaignId, 'characters_updated', {
      type: 'updated',
      campaignCharacterId: row.id,
    });
    const vitalsSummary = isReference
      ? summaryFromCharacter({
          id: sourceId as string,
          firstName: (formatted.identity as { firstName?: string } | undefined)?.firstName ?? '',
          lastName: (formatted.identity as { lastName?: string } | undefined)?.lastName ?? '',
          maxHealth:
            Math.max(
              1,
              Math.ceil(
                (((formatted.attributes as Record<string, number> | undefined)?.FOR ?? 3) +
                  ((formatted.attributes as Record<string, number> | undefined)?.AGI ?? 3)) /
                  2
              ) + 1
            ),
          currentHealth:
            (formatted.current as { health?: number } | undefined)?.health ?? 1,
          currentStress:
            (formatted.current as { stress?: number } | undefined)?.stress ?? 0,
        })
      : summaryFromCampaignCharacter(row);
    await emitVitalsForCampaignCharacter(
      campaignId,
      row.id,
      row.sourceCharacterId,
      {
        hpCurrent: vitalsSummary.hpCurrent,
        hpMax: vitalsSummary.hpMax,
        stressCurrent: vitalsSummary.stressCurrent,
        stressMax: vitalsSummary.stressMax,
      }
    );
    res.status(201).json(formatted);
  } catch (error) {
    console.error('Erro ao adicionar item na campanha:', error);
    res.status(500).json({ error: 'Falha ao adicionar item ao inventário.' });
  }
});

app.delete('/api/campaigns/:id/characters/:instanceId', requireMaster, async (req, res) => {
  try {
    const campaignId = String(req.params.id);
    const row = await prisma.campaignCharacter.findFirst({
      where: { id: String(req.params.instanceId), campaignId },
    });
    if (!row) {
      res.status(404).json({ error: 'Personagem não encontrado nesta campanha.' });
      return;
    }
    await prisma.campaignCharacter.delete({ where: { id: row.id } });
    broadcastCampaignEvent(campaignId, 'characters_updated', {
      type: 'deleted',
      campaignCharacterId: row.id,
    });
    const refreshed = await prisma.campaign.findUnique({
      where: { id: campaignId },
      include: CAMPAIGN_INCLUDE,
    });
    if (refreshed) {
      broadcastCampaignEvent(campaignId, 'lobby_updated', formatCampaignResponse(refreshed));
    }
    res.json({ ok: true });
  } catch (error) {
    console.error('Erro ao excluir personagem da campanha:', error);
    res.status(500).json({ error: 'Falha ao excluir personagem da campanha.' });
  }
});

// ============================================================================
// PENDÊNCIAS / RECOMPENSAS DO MESTRE (pending_grants)
// ============================================================================

type GrantType = 'attribute' | 'skill' | 'item';

interface GrantPayload {
  key?: string;
  delta?: number;
  skillId?: string;
  itemId?: string;
  quantity?: number;
  customItem?: {
    name?: string;
    category?: string;
    weight?: number;
    description?: string;
    price?: number;
    imageUrl?: string | null;
    stats?: {
      bonus?: string;
      damage?: string;
      range?: string;
      armor?: string;
    };
  };
}

interface GrantRow {
  id: string;
  campaignId: string;
  campaignCharacterId: string;
  type: string;
  payloadJson: string;
  status: string;
  message: string;
  createdAt: Date;
  resolvedAt: Date | null;
}

function formatGrantResponse(grant: GrantRow) {
  let payload: GrantPayload = {};
  try {
    payload = JSON.parse(grant.payloadJson || '{}') as GrantPayload;
  } catch {
    payload = {};
  }
  return {
    id: grant.id,
    campaignId: grant.campaignId,
    campaignCharacterId: grant.campaignCharacterId,
    type: grant.type,
    payload,
    status: grant.status,
    message: grant.message,
    createdAt: grant.createdAt.toISOString(),
    resolvedAt: grant.resolvedAt ? grant.resolvedAt.toISOString() : null,
  };
}

function validateGrantPayload(
  type: string,
  raw: unknown
): { ok: true; type: GrantType; payload: GrantPayload } | { ok: false; error: string } {
  const p = (raw && typeof raw === 'object' ? raw : {}) as GrantPayload;
  if (type === 'attribute') {
    const key = String(p.key || '');
    const delta = Math.round(Number(p.delta));
    if (!['FOR', 'AGI', 'INT', 'PRE'].includes(key)) {
      return { ok: false, error: 'Atributo inválido (use FOR, AGI, INT ou PRE).' };
    }
    if (!Number.isFinite(delta) || delta === 0 || Math.abs(delta) > 9) {
      return { ok: false, error: 'Informe um ajuste de atributo diferente de zero (entre -9 e +9).' };
    }
    return { ok: true, type, payload: { key, delta } };
  }
  if (type === 'skill') {
    const skillId = String(p.skillId || '').trim();
    const delta = Math.round(Number(p.delta));
    if (!skillId) {
      return { ok: false, error: 'Escolha a perícia.' };
    }
    if (!Number.isFinite(delta) || delta === 0 || Math.abs(delta) > 10) {
      return { ok: false, error: 'Informe um ajuste de perícia diferente de zero (entre -10 e +10).' };
    }
    return { ok: true, type, payload: { skillId, delta } };
  }
  if (type === 'item') {
    const quantity = Math.max(1, Math.min(99, Math.round(Number(p.quantity) || 1)));
    const itemId = typeof p.itemId === 'string' ? p.itemId.trim() : '';
    const custom = p.customItem;
    const customName =
      custom && typeof custom.name === 'string' ? custom.name.trim() : '';
    if (!itemId && !customName) {
      return {
        ok: false,
        error: 'Escolha um item do catálogo ou informe o nome de um item novo.',
      };
    }
    const payload: GrantPayload = { quantity };
    if (itemId) {
      payload.itemId = itemId;
    } else {
      const c = custom ?? {};
      payload.customItem = {
        name: customName.slice(0, 80),
        category:
          typeof c.category === 'string' && c.category.trim()
            ? c.category.trim()
            : 'Equipamentos',
        weight: Number.isFinite(Number(c.weight))
          ? Math.max(0, Number(c.weight))
          : 0,
        description:
          typeof c.description === 'string' ? c.description.slice(0, 500) : '',
        price: Number.isFinite(Number(c.price))
          ? Math.max(0, Number(c.price))
          : 0,
        stats: c.stats && typeof c.stats === 'object' ? c.stats : {},
      };
    }
    return { ok: true, type, payload };
  }
  return { ok: false, error: 'Tipo de recompensa inválido (attribute, skill ou item).' };
}

/** Aplica a recompensa sobre o snapshot da instância (sem tocar no catálogo). */
function applyGrantToSnapshot(
  snapshot: Record<string, unknown>,
  type: string,
  payload: GrantPayload,
  grantId: string
): Record<string, unknown> {
  const next: Record<string, unknown> = { ...snapshot };

  if (type === 'attribute') {
    const key = String(payload.key || '');
    if (['FOR', 'AGI', 'INT', 'PRE'].includes(key)) {
      const attrs: Record<string, number> = {
        FOR: 2,
        AGI: 2,
        INT: 2,
        PRE: 2,
        ...((next.attributes as Record<string, number>) || {}),
      };
      attrs[key] = Math.min(
        9,
        Math.max(0, (Number(attrs[key]) || 0) + Math.round(Number(payload.delta) || 0))
      );
      next.attributes = attrs;
      const maxHealth = Math.max(1, Math.ceil((attrs.FOR + attrs.AGI) / 2) + 1);
      const maxSanity = Math.max(4, 10 + (attrs.INT - 4));
      const current = {
        health: maxHealth,
        stress: 0,
        sanity: maxSanity,
        ...((next.current as Record<string, number>) || {}),
      };
      current.health = Math.min(maxHealth, Math.max(0, Number(current.health)));
      current.sanity = Math.min(maxSanity, Math.max(0, Number(current.sanity)));
      current.stress = Math.min(6, Math.max(0, Number(current.stress) || 0));
      next.current = current;
    }
  } else if (type === 'skill') {
    const skillId = String(payload.skillId || '');
    if (skillId) {
      const skills = { ...((next.skills as Record<string, number>) || {}) };
      skills[skillId] = Math.max(
        0,
        (Number(skills[skillId]) || 0) + Math.round(Number(payload.delta) || 0)
      );
      next.skills = skills;
    }
  } else if (type === 'item') {
    const qty = Math.max(1, Math.round(Number(payload.quantity) || 1));
    const inventory = Array.isArray(next.inventory)
      ? [...(next.inventory as Array<Record<string, unknown>>)]
      : [];
    let itemId =
      typeof payload.itemId === 'string' && payload.itemId.trim()
        ? payload.itemId.trim()
        : '';
    const custom = payload.customItem;
    if (
      !itemId &&
      custom &&
      typeof custom.name === 'string' &&
      custom.name.trim()
    ) {
      itemId = `grant-item-${grantId.slice(0, 10)}`;
      const customEquipment = Array.isArray(next.customEquipment)
        ? [...(next.customEquipment as Array<Record<string, unknown>>)]
        : [];
      customEquipment.push({
        id: itemId,
        name: custom.name.trim(),
        category: custom.category || 'Equipamentos',
        price: Math.max(0, Math.round(Number(custom.price) || 0)),
        weight: Math.max(0, Number(custom.weight) || 0),
        description: custom.description || '',
        summary: custom.description || 'Item concedido pelo Mestre.',
        stats: custom.stats || {},
        isCustom: true,
      });
      next.customEquipment = customEquipment;
    }
    if (itemId) {
      const idx = inventory.findIndex((e) => e.itemId === itemId);
      if (idx >= 0) {
        inventory[idx] = {
          ...inventory[idx],
          quantity: (Number(inventory[idx].quantity) || 0) + qty,
        };
      } else {
        inventory.push({ itemId, quantity: qty, equipped: false });
      }
      next.inventory = inventory;
    }
  }

  next.lastSavedAt = new Date().toISOString();
  return next;
}

// Lista as pendências da campanha. Mestre vê tudo (para acompanhar); o jogador
// recebe apenas as pendências do investigador vinculado ao seu assento.
// Visitante ainda sem assento (pré-lobby) recebe 200 com lista vazia.
app.get('/api/campaigns/:id/grants', async (req, res) => {
  try {
    const campaignId = req.params.id;
    const access = await resolveCampaignAccess(campaignId, req, {
      allowNonMember: true,
    });
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    const isMaster =
      access.gmOk || access.member?.role === CampaignRole.MASTER;
    if (!isMaster && !access.member?.campaignCharacterId) {
      res.json([]);
      return;
    }
    const statusFilter =
      typeof req.query.status === 'string' && req.query.status
        ? req.query.status
        : undefined;
    const grants = await prisma.pendingGrant.findMany({
      where: {
        campaignId,
        ...(isMaster
          ? {}
          : { campaignCharacterId: access.member!.campaignCharacterId! }),
        ...(statusFilter ? { status: statusFilter } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    res.json(grants.map(formatGrantResponse));
  } catch (error) {
    console.error('Erro ao listar pendências:', error);
    res.status(500).json({ error: 'Falha ao listar pendências da campanha.' });
  }
});

// Mestre envia a mesma recompensa para um ou vários personagens (lote).
app.post('/api/campaigns/:id/grants', requireMaster, async (req, res) => {
  try {
    const campaignId = String(req.params.id);
    if (!(await isCampaignMaster(campaignId, req))) {
      res.status(403).json({ error: 'Apenas o Mestre pode enviar recompensas.' });
      return;
    }
    const body = req.body as {
      campaignCharacterIds?: unknown;
      campaignCharacterId?: unknown;
      type?: unknown;
      payload?: unknown;
      message?: unknown;
    };
    const rawTargets = Array.isArray(body?.campaignCharacterIds)
      ? body.campaignCharacterIds
      : body?.campaignCharacterId
        ? [body.campaignCharacterId]
        : [];
    const targetIds = Array.from(
      new Set(
        rawTargets.filter(
          (id): id is string => typeof id === 'string' && id.trim().length > 0
        )
      )
    );
    if (targetIds.length === 0) {
      res.status(400).json({ error: 'Selecione ao menos um personagem alvo.' });
      return;
    }

    const validated = validateGrantPayload(String(body?.type || ''), body?.payload);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const targets = await prisma.campaignCharacter.findMany({
      where: { campaignId, id: { in: targetIds } },
      select: { id: true },
    });
    if (targets.length === 0) {
      res.status(404).json({ error: 'Nenhum personagem alvo encontrado nesta campanha.' });
      return;
    }

    const message =
      typeof body?.message === 'string' ? body.message.trim().slice(0, 300) : '';
    const payloadJson = JSON.stringify(validated.payload);

    const created = await prisma.$transaction(
      targets.map((t) =>
        prisma.pendingGrant.create({
          data: {
            campaignId,
            campaignCharacterId: t.id,
            type: validated.type,
            payloadJson,
            message,
          },
        })
      )
    );

    broadcastCampaignEvent(campaignId, 'grants_updated', {
      type: 'created',
      campaignCharacterIds: targets.map((t) => t.id),
    });
    res.status(201).json(created.map(formatGrantResponse));
  } catch (error) {
    console.error('Erro ao enviar recompensa:', error);
    res.status(500).json({ error: 'Falha ao enviar recompensa.' });
  }
});

// Resolve a pendência para o dono do personagem (ou Mestre, se preciso).
async function resolveOwnedGrant(campaignId: string, grantId: string, req: express.Request) {
  const access = await resolveCampaignAccess(campaignId, req);
  if (!access.ok) {
    return { ok: false as const, status: access.status, error: access.error };
  }
  const grant = await prisma.pendingGrant.findFirst({
    where: { id: grantId, campaignId },
  });
  if (!grant) {
    return { ok: false as const, status: 404, error: 'Pendência não encontrada.' };
  }
  const isMaster =
    access.gmOk || access.member?.role === CampaignRole.MASTER;
  const isOwner =
    !isMaster && access.member?.campaignCharacterId === grant.campaignCharacterId;
  if (!isMaster && !isOwner) {
    return {
      ok: false as const,
      status: 403,
      error: 'Esta pendência pertence a outro investigador.',
    };
  }
  return { ok: true as const, grant, isMaster, member: access.member };
}

app.post('/api/campaigns/:id/grants/:grantId/accept', async (req, res) => {
  try {
    const campaignId = req.params.id;
    const resolved = await resolveOwnedGrant(campaignId, req.params.grantId, req);
    if (!resolved.ok) {
      res.status(resolved.status).json({ error: resolved.error });
      return;
    }
    const { grant } = resolved;
    if (grant.status !== 'pending') {
      res.status(409).json({ error: 'Esta pendência já foi resolvida.' });
      return;
    }

    const result = await prisma.$transaction(async (tx) => {
      const instance = await tx.campaignCharacter.findFirst({
        where: { id: grant.campaignCharacterId, campaignId },
      });
      if (!instance) return null;

      let payload: GrantPayload = {};
      try {
        payload = JSON.parse(grant.payloadJson || '{}') as GrantPayload;
      } catch {
        payload = {};
      }

      const sourceId =
        !instance.isNpc ? instance.sourceCharacterId : null;
      const sourceExists = sourceId
        ? await tx.character.findUnique({
            where: { id: sourceId },
            select: { id: true },
          })
        : null;

      if (sourceExists && sourceId) {
        // Recompensa aplicada direto na ficha real do catálogo.
        const current = await tx.character.findUniqueOrThrow({
          where: { id: sourceId },
        });
        if (grant.type === 'attribute' && payload.key) {
          const attrs = {
            FOR: current.attrFor,
            AGI: current.attrAgi,
            INT: current.attrInt,
            PRE: current.attrPre,
          };
          const key = payload.key as 'FOR' | 'AGI' | 'INT' | 'PRE';
          if (key in attrs) {
            attrs[key] = Math.min(
              9,
              Math.max(0, attrs[key] + Math.round(Number(payload.delta) || 0))
            );
            const maxHealth = Math.max(1, Math.ceil((attrs.FOR + attrs.AGI) / 2) + 1);
            const maxSanity = Math.max(4, 10 + (attrs.INT - 4));
            await tx.character.update({
              where: { id: sourceId },
              data: {
                attrFor: attrs.FOR,
                attrAgi: attrs.AGI,
                attrInt: attrs.INT,
                attrPre: attrs.PRE,
                maxHealth,
                maxSanity,
                currentHealth: Math.min(maxHealth, Math.max(0, current.currentHealth)),
                currentSanity: Math.min(maxSanity, Math.max(0, current.currentSanity)),
              },
            });
          }
        } else if (grant.type === 'skill' && payload.skillId) {
          const existingSkill = await tx.characterSkill.findUnique({
            where: {
              characterId_skillId: {
                characterId: sourceId,
                skillId: payload.skillId,
              },
            },
          });
          const nextLevel = Math.max(
            0,
            (existingSkill?.level ?? 0) + Math.round(Number(payload.delta) || 0)
          );
          await tx.characterSkill.upsert({
            where: {
              characterId_skillId: {
                characterId: sourceId,
                skillId: payload.skillId,
              },
            },
            create: { characterId: sourceId, skillId: payload.skillId, level: nextLevel },
            update: { level: nextLevel },
          });
        } else if (grant.type === 'item') {
          const qty = Math.max(1, Math.min(99, Math.round(Number(payload.quantity) || 1)));
          let itemId = payload.itemId?.trim() || '';
          const custom = payload.customItem;
          if (!itemId && custom?.name?.trim()) {
            itemId = `grant-item-${grant.id.slice(0, 10)}`;
            await tx.catalogItem.upsert({
              where: { id: itemId },
              create: {
                id: itemId,
                name: custom.name.trim(),
                category: custom.category || 'Equipamentos',
                price: Math.max(0, Math.round(Number(custom.price) || 0)),
                weight: Math.max(0, Number(custom.weight) || 0),
                description: custom.description || '',
                summary: custom.description || 'Item concedido pelo Mestre.',
                imageUrl: custom.imageUrl ?? null,
                isCustom: true,
              },
              update: {},
            });
          }
          if (itemId) {
            const exists = await tx.catalogItem.findUnique({
              where: { id: itemId },
              select: { id: true },
            });
            if (exists) {
              await tx.characterItem.upsert({
                where: {
                  characterId_itemId: { characterId: sourceId, itemId },
                },
                create: { characterId: sourceId, itemId, quantity: qty },
                update: { quantity: { increment: qty } },
              });
            }
          }
        }
        const updatedCharacter = await tx.character.findUniqueOrThrow({
          where: { id: sourceId },
          include: CHARACTER_INCLUDE,
        });
        const updatedInstance = await tx.campaignCharacter.update({
          where: { id: instance.id },
          data: {
            firstName: updatedCharacter.firstName,
            lastName: updatedCharacter.lastName,
            archetype: updatedCharacter.archetype,
            portraitUrl: updatedCharacter.portraitUrl,
            portraitFilter:
              updatedCharacter.portraitFilter === 'bw' ? 'bw' : 'sepia',
          },
        });
        const updatedGrant = await tx.pendingGrant.update({
          where: { id: grant.id },
          data: { status: 'accepted', resolvedAt: new Date() },
        });
        return {
          updatedInstance,
          updatedGrant,
          formatted: formatCampaignSheetWithSource(updatedInstance, updatedCharacter),
        };
      }

      const snapshot = applyGrantToSnapshot(
        buildInstanceSnapshot(instance.snapshotJson),
        grant.type,
        payload,
        grant.id
      );
      const caches = extractIdentityCaches(snapshot);
      const updatedInstance = await tx.campaignCharacter.update({
        where: { id: instance.id },
        data: {
          ...caches,
          snapshotJson: snapshot as Prisma.InputJsonValue,
        },
      });
      const updatedGrant = await tx.pendingGrant.update({
        where: { id: grant.id },
        data: { status: 'accepted', resolvedAt: new Date() },
      });
      return {
        updatedInstance,
        updatedGrant,
        formatted: formatCampaignCharacterResponse(updatedInstance),
      };
    });

    if (!result) {
      res.status(404).json({ error: 'Personagem da pendência não encontrado.' });
      return;
    }

    const formattedChar = result.formatted;
    broadcastCampaignEvent(campaignId, 'character_updated', {
      characterId: formattedChar.id,
      character: formattedChar,
    });
    broadcastCampaignEvent(campaignId, 'characters_updated', {
      type: 'updated',
      campaignCharacterId: formattedChar.id,
    });
    broadcastCampaignEvent(campaignId, 'grants_updated', {
      type: 'accepted',
      grantId: grant.id,
    });
    const vitalsSummary = result.updatedInstance.sourceCharacterId
      ? summaryFromCharacter({
          id: result.updatedInstance.sourceCharacterId,
          firstName: formattedChar.identity.firstName,
          lastName: formattedChar.identity.lastName,
          maxHealth:
            Math.max(1, Math.ceil((formattedChar.attributes.FOR + formattedChar.attributes.AGI) / 2) + 1),
          currentHealth: formattedChar.current.health,
          currentStress: formattedChar.current.stress,
        })
      : summaryFromCampaignCharacter(result.updatedInstance);
    await emitVitalsForCampaignCharacter(
      campaignId,
      result.updatedInstance.id,
      result.updatedInstance.sourceCharacterId,
      {
        hpCurrent: vitalsSummary.hpCurrent,
        hpMax: vitalsSummary.hpMax,
        stressCurrent: vitalsSummary.stressCurrent,
        stressMax: vitalsSummary.stressMax,
      }
    );
    res.json({
      grant: formatGrantResponse(result.updatedGrant),
      character: formattedChar,
    });
  } catch (error) {
    console.error('Erro ao aceitar pendência:', error);
    res.status(500).json({ error: 'Falha ao aceitar pendência.' });
  }
});

app.post('/api/campaigns/:id/grants/:grantId/dismiss', async (req, res) => {
  try {
    const campaignId = req.params.id;
    const resolved = await resolveOwnedGrant(campaignId, req.params.grantId, req);
    if (!resolved.ok) {
      res.status(resolved.status).json({ error: resolved.error });
      return;
    }
    const { grant } = resolved;
    if (grant.status !== 'pending') {
      res.status(409).json({ error: 'Esta pendência já foi resolvida.' });
      return;
    }
    const updated = await prisma.pendingGrant.update({
      where: { id: grant.id },
      data: { status: 'dismissed', resolvedAt: new Date() },
    });
    broadcastCampaignEvent(campaignId, 'grants_updated', {
      type: 'dismissed',
      grantId: grant.id,
    });
    res.json({ grant: formatGrantResponse(updated) });
  } catch (error) {
    console.error('Erro ao descartar pendência:', error);
    res.status(500).json({ error: 'Falha ao descartar pendência.' });
  }
});

// ============================================================================
// TRAVA DE SESSÃO ÚNICA POR INVESTIGADOR (HEARTBEAT / LIBERAÇÃO)
// ============================================================================

// Claim de presença online: a trava só vale enquanto outra aba/sessão estiver
// conectada agora (TTL de 45s). Travas vencidas são ignoradas e sobrescritas.
app.post('/api/campaigns/:id/session/claim', async (req, res) => {
  try {
    const campaignId = req.params.id;
    const sessionId = getSessionId(req);
    const clientId = getClientId(req) || sessionId;
    if (!sessionId || !clientId) {
      res.status(400).json({ error: 'Token de sessão é obrigatório.' });
      return;
    }
    const body = (req.body ?? {}) as {
      characterId?: unknown;
      campaignCharacterId?: unknown;
      displayName?: unknown;
    };
    let requestedRefId =
      typeof body.campaignCharacterId === 'string'
        ? body.campaignCharacterId.trim()
        : '';
    const requestedSourceId =
      typeof body.characterId === 'string' ? body.characterId.trim() : '';

    const result = await prisma.$transaction(async (tx) => {
      const campaign = await tx.campaign.findUnique({
        where: { id: campaignId },
        include: { members: true },
      });
      if (!campaign) {
        return { errorStatus: 404, error: 'Campanha não encontrada.' } as const;
      }

      if (!requestedRefId && requestedSourceId) {
        const source = await tx.character.findUnique({
          where: { id: requestedSourceId },
          include: CHARACTER_INCLUDE,
        });
        if (!source) {
          return {
            errorStatus: 404,
            error: 'Investigador não encontrado no catálogo.',
          } as const;
        }
        const ref = await ensureCampaignReference(tx, campaignId, source);
        requestedRefId = ref.id;
      }
      if (!requestedRefId) {
        return {
          errorStatus: 400,
          error: 'Selecione um investigador.',
        } as const;
      }

      const instance = await tx.campaignCharacter.findFirst({
        where: { id: requestedRefId, campaignId },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          isNpc: true,
          sourceCharacterId: true,
          source: {
            select: { id: true, firstName: true, lastName: true },
          },
        },
      });
      if (!instance) {
        return {
          errorStatus: 404,
          error: 'Investigador não encontrado nesta campanha.',
        } as const;
      }
      if (instance.isNpc) {
        return {
          errorStatus: 403,
          error: 'NPCs não podem ser usados como personagem de jogador.',
        } as const;
      }

      const now = new Date();
      const activeLock = await tx.campaignSession.findUnique({
        where: {
          campaignId_campaignCharacterId: {
            campaignId,
            campaignCharacterId: requestedRefId,
          },
        },
      });
      if (
        activeLock &&
        activeLock.expiresAt.getTime() > now.getTime() &&
        activeLock.clientId !== clientId
      ) {
        const holderName = activeLock.memberId
          ? campaignCharacterFullName(
              instance.source ?? instance
            )
          : campaignCharacterFullName(instance.source ?? instance);
        return {
          errorStatus: 409,
          error: `O investigador "${holderName}" está em uso por outra sessão online nesta campanha.`,
        } as const;
      }

      const players = campaign.members.filter(
        (m) => m.role === CampaignRole.PLAYER
      );
      const mine = campaign.members.find((m) => m.sessionId === sessionId);
      if (!mine && players.length >= 7) {
        return {
          errorStatus: 409,
          error: 'A campanha já atingiu o limite máximo de 7 jogadores.',
        } as const;
      }

      const displayName =
        campaignCharacterFullName(instance.source ?? instance) ||
        (typeof body.displayName === 'string' ? body.displayName.trim() : '') ||
        'Investigador';
      const data = {
        campaignCharacterId: requestedRefId,
        characterId: instance.sourceCharacterId ?? null,
        displayName,
        role: CampaignRole.PLAYER,
        lastSeenAt: now,
      };
      let memberId: string;
      if (mine) {
        const updatedMember = await tx.campaignMember.update({
          where: { id: mine.id },
          data,
        });
        memberId = updatedMember.id;
      } else {
        const occupied = new Set(players.map((p) => p.slotIndex));
        let slot = 0;
        for (let s = 1; s <= 7; s++) {
          if (!occupied.has(s)) {
            slot = s;
            break;
          }
        }
        if (!slot) {
          return {
            errorStatus: 409,
            error: 'Nenhuma vaga de jogador disponível.',
          } as const;
        }
        const createdMember = await tx.campaignMember.create({
          data: {
            campaignId,
            sessionId,
            slotIndex: slot,
            isReady: true,
            ...data,
          },
        });
        memberId = createdMember.id;
      }

      if (mine?.campaignCharacterId && mine.campaignCharacterId !== requestedRefId) {
        await tx.campaignSession.deleteMany({
          where: { campaignId, clientId, campaignCharacterId: mine.campaignCharacterId },
        });
      }
      await tx.campaignMember.updateMany({
        where: {
          campaignId,
          role: CampaignRole.PLAYER,
          campaignCharacterId: requestedRefId,
          sessionId: { not: sessionId },
        },
        data: { campaignCharacterId: null, characterId: null },
      });
      const expiresAt = new Date(now.getTime() + SESSION_LOCK_TTL_MS);
      await tx.campaignSession.upsert({
        where: {
          campaignId_campaignCharacterId: {
            campaignId,
            campaignCharacterId: requestedRefId,
          },
        },
        create: {
          campaignId,
          campaignCharacterId: requestedRefId,
          memberId,
          sessionToken: sessionId,
          clientId,
          lastHeartbeatAt: now,
          expiresAt,
        },
        update: {
          memberId,
          sessionToken: sessionId,
          clientId,
          lastHeartbeatAt: now,
          expiresAt,
        },
      });
      const refreshed = await tx.campaign.findUniqueOrThrow({
        where: { id: campaignId },
        include: CAMPAIGN_INCLUDE,
      });
      return {
        campaign: refreshed,
        campaignCharacterId: requestedRefId,
        expiresAt,
      } as const;
    });

    if ('error' in result && result.error) {
      res.status(result.errorStatus ?? 400).json({ error: result.error });
      return;
    }
    const fresh = result as {
      campaign: CampaignWithMembers;
      campaignCharacterId: string;
      expiresAt: Date;
    };
    broadcastCampaignEvent(
      campaignId,
      'lobby_updated',
      formatCampaignResponse(fresh.campaign)
    );
    res.json({
      ...formatCampaignResponse(fresh.campaign, sessionId),
      campaignCharacterId: fresh.campaignCharacterId,
      expiresAt: fresh.expiresAt.toISOString(),
    });
  } catch (error) {
    console.error('Erro ao reivindicar investigador:', error);
    res.status(500).json({ error: 'Falha ao assumir o investigador.' });
  }
});

app.post('/api/campaigns/:id/session/heartbeat', async (req, res) => {
  try {
    const campaignId = req.params.id;
    const sessionId = getSessionId(req);
    const clientId = getClientId(req) || sessionId;
    if (!sessionId || !clientId) {
      res.status(400).json({ error: 'Token de sessão é obrigatório.' });
      return;
    }

    const member = await prisma.campaignMember.findUnique({
      where: { campaignId_sessionId: { campaignId, sessionId } },
      include: { campaign: { select: { gmTokenHash: true } } },
    });
    if (!member) {
      res.status(403).json({ error: 'Sua sessão não está mais ativa nesta campanha.' });
      return;
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + SESSION_LOCK_TTL_MS);

    const instanceId = member.campaignCharacterId;
    if (member.role === CampaignRole.PLAYER && instanceId) {
      const existing = await prisma.campaignSession.findUnique({
        where: {
          campaignId_campaignCharacterId: {
            campaignId,
            campaignCharacterId: instanceId,
          },
        },
      });
      if (
        existing &&
        existing.expiresAt.getTime() > now.getTime() &&
        existing.clientId !== clientId
      ) {
        res.status(409).json({
          error: 'Seu investigador está em uso por outra sessão online nesta campanha.',
        });
        return;
      }
      await prisma.campaignSession.upsert({
        where: {
          campaignId_campaignCharacterId: {
            campaignId,
            campaignCharacterId: instanceId,
          },
        },
        create: {
          campaignId,
          campaignCharacterId: instanceId,
          memberId: member.id,
          sessionToken: sessionId,
          clientId,
          lastHeartbeatAt: now,
          expiresAt,
        },
        update: {
          memberId: member.id,
          sessionToken: sessionId,
          clientId,
          lastHeartbeatAt: now,
          expiresAt,
        },
      });
    } else {
      await prisma.campaignSession.updateMany({
        where: { campaignId, sessionToken: sessionId, clientId },
        data: { lastHeartbeatAt: now, expiresAt },
      });
    }

    res.json({ ok: true, expiresAt: expiresAt.toISOString() });
  } catch (error) {
    console.error('Erro no heartbeat de sessão:', error);
    res.status(500).json({ error: 'Falha ao renovar sessão.' });
  }
});

app.post('/api/campaigns/:id/session/release', async (req, res) => {
  try {
    const campaignId = req.params.id;
    const sessionId = getSessionId(req);
    const clientId = getClientId(req) || sessionId;
    if (!sessionId || !clientId) {
      res.json({ ok: true });
      return;
    }
    // clientId identifica a aba; liberar por ele funciona mesmo se o
    // localStorage (token) tiver sido limpo antes do pagehide/reload.
    await prisma.campaignSession.deleteMany({
      where: { campaignId, clientId },
    });
    res.json({ ok: true });
  } catch (error) {
    console.error('Erro ao liberar sessão:', error);
    res.status(500).json({ error: 'Falha ao liberar sessão.' });
  }
});

// Escape do Mestre/admin: libera uma trava de presença a qualquer momento.
app.post('/api/campaigns/:id/session/force-release', async (req, res) => {
  try {
    const campaignId = req.params.id;
    if (!(await isCampaignMaster(campaignId, req))) {
      res.status(403).json({ error: 'Apenas o Mestre pode liberar uma trava.' });
      return;
    }
    const body = (req.body ?? {}) as { campaignCharacterId?: unknown };
    const refId =
      typeof body.campaignCharacterId === 'string' && body.campaignCharacterId.trim()
        ? body.campaignCharacterId.trim()
        : null;
    const deleted = await prisma.campaignSession.deleteMany({
      where: { campaignId, ...(refId ? { campaignCharacterId: refId } : {}) },
    });
    broadcastCampaignEvent(campaignId, 'lobby_updated', {
      type: 'lock_released',
      campaignCharacterId: refId,
    });
    res.json({ ok: true, released: deleted.count });
  } catch (error) {
    console.error('Erro ao forçar liberação de trava:', error);
    res.status(500).json({ error: 'Falha ao liberar trava.' });
  }
});

app.patch('/api/campaigns/:id/members/me', async (req, res) => {
  try {
    const campaignId = req.params.id;
    const sessionId = getSessionId(req);
    if (!sessionId) {
      res.status(400).json({ error: 'Cabeçalho x-session-id é obrigatório.' });
      return;
    }

    const body = req.body as {
      displayName?: string;
      role?: 'MASTER' | 'PLAYER';
      slotIndex?: number;
      isReady?: boolean;
      characterId?: string | null;
    };

    const result = await prisma.$transaction(async (tx) => {
      const members = await tx.campaignMember.findMany({
        where: { campaignId },
      });
      const current = members.find((m) => m.sessionId === sessionId);
      if (!current) {
        return {
          errorStatus: 404,
          error: 'Você não está no lobby desta campanha.',
        } as const;
      }

      let nextRole = current.role;
      let nextSlotIndex = current.slotIndex;

      if (body.role !== undefined || body.slotIndex !== undefined) {
        const targetRole =
          body.role === 'MASTER'
            ? CampaignRole.MASTER
            : body.role === 'PLAYER'
              ? CampaignRole.PLAYER
              : current.role;

        if (targetRole === CampaignRole.MASTER && current.role !== CampaignRole.MASTER) {
          return {
            errorStatus: 403,
            error: 'Para assumir o cargo de Mestre use "Entrar como Mestre" com a chave da campanha.',
          } as const;
        }

        if (targetRole === CampaignRole.MASTER) {
          const masterTaken = members.some(
            (m) => m.id !== current.id && m.role === CampaignRole.MASTER
          );
          if (masterTaken) {
            return {
              errorStatus: 409,
              error: 'O slot de Mestre já está ocupado por outro participante.',
            } as const;
          }
          nextRole = CampaignRole.MASTER;
          nextSlotIndex = 0;
        } else {
          const otherPlayers = members.filter(
            (m) => m.id !== current.id && m.role === CampaignRole.PLAYER
          );
          if (otherPlayers.length >= 7) {
            return {
              errorStatus: 409,
              error: 'Todos os 7 slots de jogador já estão ocupados.',
            } as const;
          }

          const occupiedSlots = new Set(otherPlayers.map((p) => p.slotIndex));
          let targetSlot = body.slotIndex;
          if (targetSlot !== undefined) {
            if (
              targetSlot < 1 ||
              targetSlot > 7 ||
              occupiedSlots.has(targetSlot)
            ) {
              return {
                errorStatus: 409,
                error: 'Este slot de jogador já está ocupado.',
              } as const;
            }
          } else if (
            current.role === CampaignRole.PLAYER &&
            !occupiedSlots.has(current.slotIndex)
          ) {
            targetSlot = current.slotIndex;
          } else {
            for (let s = 1; s <= 7; s++) {
              if (!occupiedSlots.has(s)) {
                targetSlot = s;
                break;
              }
            }
          }

          if (!targetSlot) {
            return {
              errorStatus: 409,
              error: 'Nenhum slot de jogador disponível.',
            } as const;
          }
          nextRole = CampaignRole.PLAYER;
          nextSlotIndex = targetSlot;
        }
      }

      if (body.characterId) {
        const charExists = await tx.character.findUnique({
          where: { id: body.characterId },
          select: { id: true, ownerSessionId: true },
        });
        if (!charExists) {
          return {
            errorStatus: 404,
            error: 'Investigador selecionado não encontrado.',
          } as const;
        }
        if (
          charExists.ownerSessionId &&
          charExists.ownerSessionId !== sessionId &&
          nextRole === CampaignRole.PLAYER
        ) {
          return {
            errorStatus: 403,
            error: 'Este investigador pertence a outro jogador.',
          } as const;
        }
        if (!charExists.ownerSessionId) {
          await tx.character.update({
            where: { id: charExists.id },
            data: { ownerSessionId: sessionId },
          });
        }
      }

      await tx.campaignMember.update({
        where: { id: current.id },
        data: {
          displayName:
            body.displayName !== undefined
              ? String(body.displayName).trim() || current.displayName
              : current.displayName,
          role: nextRole,
          slotIndex: nextSlotIndex,
          isReady:
            body.isReady !== undefined ? Boolean(body.isReady) : current.isReady,
          characterId:
            body.characterId !== undefined
              ? body.characterId
              : nextRole === CampaignRole.MASTER
                ? null
                : current.characterId,
        },
      });

      const refreshed = await tx.campaign.findUniqueOrThrow({
        where: { id: campaignId },
        include: CAMPAIGN_INCLUDE,
      });
      return { campaign: refreshed } as const;
    });

    if ('error' in result && result.error) {
      res.status(result.errorStatus ?? 400).json({ error: result.error });
      return;
    }

    const formatted = formatCampaignResponse(result.campaign!, sessionId);
    broadcastCampaignEvent(
      campaignId,
      'lobby_updated',
      formatCampaignResponse(result.campaign!)
    );
    res.json(formatted);
  } catch (error) {
    console.error('Erro ao atualizar membro no lobby:', error);
    res.status(500).json({ error: 'Falha ao atualizar slot no lobby.' });
  }
});

app.post('/api/campaigns/:id/leave', async (req, res) => {
  try {
    const campaignId = req.params.id;
    const sessionId = getSessionId(req);
    if (!sessionId) {
      res.json({ ok: true });
      return;
    }

    const member = await prisma.campaignMember.findUnique({
      where: { campaignId_sessionId: { campaignId, sessionId } },
    });

    // Libera todas as travas de agente deste dispositivo/aba
    await prisma.campaignSession.deleteMany({
      where: { campaignId, sessionToken: sessionId },
    });
    await prisma.campaignMember.deleteMany({
      where: { campaignId, sessionId },
    });

    if (member?.role === CampaignRole.MASTER) {
      // Saída explícita do Mestre encerra a sessão GM e invalida o gm_token
      await prisma.campaign.update({
        where: { id: campaignId },
        data: { gmTokenHash: null, gmTokenIssuedAt: null },
      });
    }

    const refreshed = await prisma.campaign.findUnique({
      where: { id: campaignId },
      include: CAMPAIGN_INCLUDE,
    });
    if (refreshed) {
      broadcastCampaignEvent(
        campaignId,
        'lobby_updated',
        formatCampaignResponse(refreshed)
      );
    }

    res.json({ ok: true });
  } catch (error) {
    console.error('Erro ao sair da campanha:', error);
    res.status(500).json({ error: 'Falha ao sair da campanha.' });
  }
});

app.post('/api/campaigns/:id/start', async (req, res) => {
  try {
    const campaignId = req.params.id;

    if (!(await isCampaignMaster(campaignId, req))) {
      res.status(403).json({
        error: 'Apenas o Mestre (MASTER) pode iniciar a campanha.',
      });
      return;
    }

    const updated = await prisma.campaign.update({
      where: { id: campaignId },
      data: { status: 'ACTIVE' },
      include: CAMPAIGN_INCLUDE,
    });

    const publicPayload = formatCampaignResponse(updated);
    broadcastCampaignEvent(campaignId, 'campaign_started', publicPayload);
    broadcastCampaignEvent(campaignId, 'lobby_updated', publicPayload);
    res.json(formatCampaignResponse(updated, getSessionId(req)));
  } catch (error) {
    console.error('Erro ao iniciar campanha:', error);
    res.status(500).json({ error: 'Falha ao iniciar campanha.' });
  }
});

app.get('/api/campaigns/:id/map', async (req, res) => {
  try {
    const campaignId = req.params.id;
    const sessionId = getSessionId(req);
    const campaignAuth = await prisma.campaign.findUnique({
      where: { id: campaignId },
      select: { gmTokenHash: true },
    });
    if (!campaignAuth) {
      res.status(404).json({ error: 'Campanha não encontrada.' });
      return;
    }
    if (!isAdminRequest(req) && !hasValidGmToken(campaignAuth, req)) {
      if (!sessionId) {
        res.status(401).json({ error: 'Sessão não identificada.' });
        return;
      }
      const member = await prisma.campaignMember.findUnique({
        where: { campaignId_sessionId: { campaignId, sessionId } },
      });
      if (!member) {
        res.status(403).json({ error: 'Acesso restrito aos membros da campanha.' });
        return;
      }
    }

    let mapState = await prisma.tacticalMapState.findUnique({
      where: { campaignId },
    });

    if (!mapState) {
      mapState = await prisma.tacticalMapState.create({
        data: {
          campaignId,
          stateJson: DEFAULT_TACTICAL_MAP_JSON,
          version: 1,
        },
      });
    }

    res.json({
      campaignId: mapState.campaignId,
      stateJson: mapState.stateJson,
      version: mapState.version,
      updatedAt: mapState.updatedAt.toISOString(),
    });
  } catch (error) {
    console.error('Erro ao buscar mapa tático:', error);
    res.status(500).json({ error: 'Falha ao carregar mapa tático.' });
  }
});

app.put('/api/campaigns/:id/map', requireMaster, async (req, res) => {
  try {
    const campaignId = String(req.params.id);

    const incomingState = req.body?.stateJson ?? req.body;
    if (!incomingState || typeof incomingState !== 'object') {
      res.status(400).json({ error: 'Payload de mapa inválido.' });
      return;
    }

    const saved = await prisma.tacticalMapState.upsert({
      where: { campaignId },
      create: {
        campaignId,
        stateJson: incomingState as Prisma.InputJsonValue,
        version: 1,
      },
      update: {
        stateJson: incomingState as Prisma.InputJsonValue,
        version: { increment: 1 },
      },
    });

    const payload = {
      campaignId: saved.campaignId,
      stateJson: saved.stateJson,
      version: saved.version,
      updatedAt: saved.updatedAt.toISOString(),
    };

    broadcastCampaignEvent(campaignId, 'map_updated', payload);
    res.json(payload);
  } catch (error) {
    console.error('Erro ao salvar mapa tático:', error);
    res.status(500).json({ error: 'Falha ao salvar estado do mapa tático.' });
  }
});

// ============================================================================
// ACESSO DO MESTRE (CHAVE/PIN + GM TOKEN) E ANOTAÇÕES SECRETAS
// ============================================================================

// Entrar como Mestre: valida a chave/PIN, emite um novo gm_token (invalidando o
// anterior) e sobrescreve qualquer sessão de Mestre presa, promovendo o chamador.
app.post('/api/campaigns/:id/gm-access', async (req, res) => {
  try {
    const campaignId = req.params.id;
    const sessionId = getSessionId(req);
    if (!sessionId) {
      res.status(400).json({ error: 'Token de sessão é obrigatório.' });
      return;
    }

    const pass = typeof req.body?.pass === 'string' ? req.body.pass : '';
    const campaign = await prisma.campaign.findUnique({
      where: { id: campaignId },
      include: { members: true },
    });
    if (!campaign) {
      res.status(404).json({ error: 'Campanha não encontrada.' });
      return;
    }
    if (!verifyGmPass(pass, campaign.gmPassHash)) {
      res.status(401).json({ error: 'Chave do Mestre incorreta.' });
      return;
    }

    const displayName = String(req.body?.displayName || '').trim();
    const newToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashGmToken(newToken);

    const updated = await prisma.$transaction(async (tx) => {
      const members = await tx.campaignMember.findMany({ where: { campaignId } });
      const otherMasters = members.filter(
        (m) => m.role === CampaignRole.MASTER && m.sessionId !== sessionId
      );
      // Sobrescrita de sessão: remove o Mestre antigo (mesmo que preso)
      for (const old of otherMasters) {
        await tx.campaignMember.delete({ where: { id: old.id } });
      }

      // Libera travas de personagens detidas pelos Mestres antigos
      const oldMasterTokens = otherMasters.map((m) => m.sessionId);
      if (oldMasterTokens.length > 0) {
        await tx.campaignSession.deleteMany({
          where: { campaignId, sessionToken: { in: oldMasterTokens } },
        });
      }

      const mine = members.find((m) => m.sessionId === sessionId);
      if (mine) {
        // Se era jogador, deixa de segurar a trava do investigador
        await tx.campaignSession.deleteMany({
          where: { campaignId, sessionToken: sessionId },
        });
        await tx.campaignMember.update({
          where: { id: mine.id },
          data: {
            role: CampaignRole.MASTER,
            slotIndex: 0,
            characterId: null,
            campaignCharacterId: null,
            isReady: false,
            displayName: displayName || 'Mestre',
          },
        });
      } else {
        await tx.campaignMember.create({
          data: {
            campaignId,
            sessionId,
            displayName: displayName || 'Mestre',
            role: CampaignRole.MASTER,
            slotIndex: 0,
            isReady: false,
          },
        });
      }

      return tx.campaign.update({
        where: { id: campaignId },
        data: { gmTokenHash: tokenHash, gmTokenIssuedAt: new Date() },
        include: CAMPAIGN_INCLUDE,
      });
    });

    broadcastCampaignEvent(
      campaignId,
      'lobby_updated',
      formatCampaignResponse(updated)
    );

    res.json({
      campaign: formatCampaignResponse(updated, sessionId),
      gmToken: newToken,
    });
  } catch (error) {
    console.error('Erro no acesso do Mestre:', error);
    res.status(500).json({ error: 'Falha ao validar a chave do Mestre.' });
  }
});

app.put('/api/campaigns/:id/gm-pass', async (req, res) => {
  try {
    const campaignId = req.params.id;
    if (!(await isCampaignMaster(campaignId, req))) {
      res.status(403).json({ error: 'Apenas o Mestre pode alterar a chave da campanha.' });
      return;
    }
    const campaign = await prisma.campaign.findUnique({
      where: { id: campaignId },
      select: { gmPassHash: true },
    });
    if (!campaign) {
      res.status(404).json({ error: 'Campanha não encontrada.' });
      return;
    }

    const currentPass = typeof req.body?.currentPass === 'string' ? req.body.currentPass : '';
    const newPass = typeof req.body?.newPass === 'string' ? req.body.newPass.trim() : '';
    if (newPass.length < 3) {
      res.status(400).json({ error: 'A nova chave precisa ter ao menos 3 caracteres.' });
      return;
    }
    if (currentPass && !verifyGmPass(currentPass, campaign.gmPassHash)) {
      res.status(401).json({ error: 'Chave atual incorreta.' });
      return;
    }

    await prisma.campaign.update({
      where: { id: campaignId },
      data: { gmPassHash: hashGmPass(newPass) },
    });
    res.json({ ok: true });
  } catch (error) {
    console.error('Erro ao alterar chave do Mestre:', error);
    res.status(500).json({ error: 'Falha ao alterar a chave do Mestre.' });
  }
});

// Anotações secretas do Mestre (exclusivas do Mestre)
app.get('/api/campaigns/:id/notes/gm', requireMaster, async (req, res) => {
  try {
    const campaignId = String(req.params.id);
    const note = await prisma.gmSecretNote.findUnique({ where: { campaignId } });
    res.json({
      campaignId,
      content: note?.content ?? '',
      updatedAt: note?.updatedAt.toISOString() ?? null,
    });
  } catch (error) {
    console.error('Erro ao carregar anotações do Mestre:', error);
    res.status(500).json({ error: 'Falha ao carregar anotações secretas.' });
  }
});

app.put('/api/campaigns/:id/notes/gm', requireMaster, async (req, res) => {
  try {
    const campaignId = String(req.params.id);
    const content = String(req.body?.content ?? '');
    const saved = await prisma.gmSecretNote.upsert({
      where: { campaignId },
      create: { campaignId, content },
      update: { content },
    });
    broadcastCampaignEvent(campaignId, 'gm_updated', { type: 'gm_notes' });
    res.json({
      campaignId,
      content: saved.content,
      updatedAt: saved.updatedAt.toISOString(),
    });
  } catch (error) {
    console.error('Erro ao salvar anotações do Mestre:', error);
    res.status(500).json({ error: 'Falha ao salvar anotações secretas.' });
  }
});

app.get('/api/campaigns/:id/notes/me', async (req, res) => {
  try {
    const campaignId = req.params.id;
    const sessionId = getSessionId(req);
    if (!sessionId) {
      res.status(401).json({ error: 'Sessão não identificada.' });
      return;
    }

    const member = await prisma.campaignMember.findUnique({
      where: { campaignId_sessionId: { campaignId, sessionId } },
    });
    if (!member) {
      res.status(403).json({ error: 'Participante não encontrado na campanha.' });
      return;
    }

    const note = await prisma.campaignNote.findUnique({
      where: { campaignId_memberId: { campaignId, memberId: member.id } },
    });

    res.json({
      id: note?.id ?? null,
      campaignId,
      memberId: member.id,
      characterId: note?.characterId ?? member.characterId ?? null,
      content: note?.content ?? '',
      updatedAt: note?.updatedAt.toISOString() ?? null,
    });
  } catch (error) {
    console.error('Erro ao carregar anotações:', error);
    res.status(500).json({ error: 'Falha ao carregar anotações do jogador.' });
  }
});

app.put('/api/campaigns/:id/notes/me', async (req, res) => {
  try {
    const campaignId = req.params.id;
    const sessionId = getSessionId(req);
    if (!sessionId) {
      res.status(401).json({ error: 'Sessão não identificada.' });
      return;
    }

    const member = await prisma.campaignMember.findUnique({
      where: { campaignId_sessionId: { campaignId, sessionId } },
    });
    if (!member) {
      res.status(403).json({ error: 'Participante não encontrado na campanha.' });
      return;
    }

    const content = String(req.body?.content ?? '');
    const saved = await prisma.campaignNote.upsert({
      where: { campaignId_memberId: { campaignId, memberId: member.id } },
      create: {
        campaignId,
        memberId: member.id,
        characterId: member.characterId ?? null,
        content,
      },
      update: {
        characterId: member.characterId ?? null,
        content,
      },
    });

    res.json({
      id: saved.id,
      campaignId: saved.campaignId,
      memberId: saved.memberId,
      characterId: saved.characterId ?? null,
      content: saved.content,
      updatedAt: saved.updatedAt.toISOString(),
    });
  } catch (error) {
    console.error('Erro ao salvar anotações:', error);
    res.status(500).json({ error: 'Falha ao salvar anotações do jogador.' });
  }
});

// ============================================================================
// QUADRO DE EVIDÊNCIAS + ACERVO DE DOCUMENTOS (Mestre/Jogadores)
// ============================================================================
const DEFAULT_UPLOADS_ROOT =
  path.basename(process.cwd()) === 'server'
    ? path.resolve(process.cwd(), '..', 'uploads')
    : path.resolve(process.cwd(), 'uploads');
const UPLOADS_ROOT = process.env.UPLOADS_DIR
  ? path.resolve(process.env.UPLOADS_DIR)
  : DEFAULT_UPLOADS_ROOT;
const EVIDENCE_DIR = path.join(UPLOADS_ROOT, 'evidence');
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

const EVIDENCE_MAX_BYTES = 15 * 1024 * 1024;
const EVIDENCE_MIME_EXT: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
};
const EVIDENCE_COLORS = new Set(['parchment', 'amber', 'sage', 'crimson']);

const evidenceUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, EVIDENCE_DIR),
    filename: (_req, file, cb) => {
      const ext = EVIDENCE_MIME_EXT[file.mimetype] || '';
      cb(null, `${crypto.randomUUID()}${ext}`);
    },
  }),
  limits: { fileSize: EVIDENCE_MAX_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (!EVIDENCE_MIME_EXT[file.mimetype]) {
      cb(new Error('Tipo de arquivo não permitido. Use PNG, JPG, WebP ou PDF.'));
      return;
    }
    cb(null, true);
  },
});

function evidenceSingleUpload(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  evidenceUpload.single('file')(req, res, (err: unknown) => {
    if (err) {
      const isSize =
        err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE';
      res.status(isSize ? 413 : 400).json({
        error: isSize
          ? 'Arquivo excede o limite de 15MB.'
          : err instanceof Error
            ? err.message
            : 'Falha no upload do arquivo.',
      });
      return;
    }
    next();
  });
}

function formatEvidenceDocument(
  campaignId: string,
  doc: {
    id: string;
    title: string;
    description: string | null;
    kind: EvidenceDocKind;
    storagePath: string | null;
    originalName: string | null;
    mimeType: string | null;
    sizeBytes: number | null;
    textContent: string | null;
    isRevealed: boolean;
    createdAt: Date;
    updatedAt: Date;
  },
  fileUrlOverride?: string | null
) {
  return {
    id: doc.id,
    campaignId,
    title: doc.title,
    description: doc.description,
    kind: doc.kind,
    originalName: doc.originalName,
    mimeType: doc.mimeType,
    sizeBytes: doc.sizeBytes,
    textContent: doc.textContent,
    isRevealed: doc.isRevealed,
    hasFile: Boolean(doc.storagePath),
    fileUrl:
      fileUrlOverride !== undefined
        ? fileUrlOverride
        : doc.storagePath && doc.kind !== 'TEXT'
          ? `/api/campaigns/${campaignId}/evidence/files/${doc.id}`
          : null,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

/**
 * URL de leitura do arquivo privado. Em R2 gera uma presigned GET nova (nunca
 * gravada no banco, nunca enviada antes de isRevealed === true). Em modo
 * local devolve a rota proxy autenticada.
 */
async function signedEvidenceFileUrl(
  campaignId: string,
  doc: {
    id: string;
    kind: EvidenceDocKind;
    storagePath: string | null;
    isRevealed: boolean;
  },
  sessionId?: string | null
): Promise<string | null> {
  if (!doc.storagePath || doc.kind === EvidenceDocKind.TEXT) return null;
  if (STORAGE_DRIVER === 'r2') {
    try {
      const signed = await getPrivateSignedUrl('evidence', doc.storagePath, 900);
      if (signed) return signed;
    } catch {
      // cai no proxy local
    }
  }
  const suffix = sessionId
    ? `?sessionToken=${encodeURIComponent(sessionId)}`
    : '';
  return `/api/campaigns/${campaignId}/evidence/files/${doc.id}${suffix}`;
}

/** Formata o documento com uma URL assinada/proxy recém-gerada. */
async function formatEvidenceDocumentWithUrl(
  campaignId: string,
  doc: {
    id: string;
    title: string;
    description: string | null;
    kind: EvidenceDocKind;
    storagePath: string | null;
    originalName: string | null;
    mimeType: string | null;
    sizeBytes: number | null;
    textContent: string | null;
    isRevealed: boolean;
    createdAt: Date;
    updatedAt: Date;
  },
  sessionId?: string | null
) {
  const fileUrl = await signedEvidenceFileUrl(campaignId, doc, sessionId);
  return formatEvidenceDocument(campaignId, doc, fileUrl);
}

function formatEvidenceNode(node: {
  id: string;
  campaignId: string;
  documentId: string | null;
  kind: EvidenceNodeKind;
  title: string;
  content: string | null;
  x: number;
  y: number;
  rotation: number;
  color: string;
  isLocked: boolean;
  isMasterOnly: boolean;
  zIndex: number;
  createdByRole: EvidenceCreatorRole;
  createdBySessionId: string | null;
  createdByName: string | null;
  createdByCharacterId: string | null;
  isGmDocument: boolean;
  updatedByName: string | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  const apiRole = node.createdByRole === EvidenceCreatorRole.MASTER ? 'gm' : 'player';
  return {
    id: node.id,
    campaignId: node.campaignId,
    documentId: node.documentId,
    kind: node.kind,
    title: node.title,
    content: node.content,
    x: node.x,
    y: node.y,
    rotation: node.rotation,
    color: node.color,
    isLocked: node.isLocked,
    isMasterOnly: node.isMasterOnly,
    zIndex: node.zIndex,
    createdByRole: apiRole,
    createdBySessionId: node.createdBySessionId,
    createdByName: node.createdByName,
    createdByCharacterId: node.createdByCharacterId,
    isGmDocument: node.isGmDocument,
    updatedByName: node.updatedByName,
    createdAt: node.createdAt.toISOString(),
    updatedAt: node.updatedAt.toISOString(),
  };
}

function formatEvidenceEdge(edge: {
  id: string;
  campaignId: string;
  sourceNodeId: string;
  targetNodeId: string;
  label: string | null;
  color: string;
  isMasterOnly: boolean;
  createdByRole: EvidenceCreatorRole;
  createdBySessionId: string | null;
  createdByName: string | null;
  createdAt: Date;
}) {
  return {
    id: edge.id,
    campaignId: edge.campaignId,
    sourceNodeId: edge.sourceNodeId,
    targetNodeId: edge.targetNodeId,
    label: edge.label,
    color: edge.color,
    isMasterOnly: edge.isMasterOnly,
    createdByRole:
      edge.createdByRole === EvidenceCreatorRole.MASTER ? 'gm' : 'player',
    createdBySessionId: edge.createdBySessionId,
    createdByName: edge.createdByName,
    createdAt: edge.createdAt.toISOString(),
  };
}

/** Identidade do autor para etiqueta discreta de notas/fios. */
async function resolveEvidenceIdentity(
  campaignId: string,
  access: {
    gmOk: boolean;
    member: { role: CampaignRole; displayName: string; campaignCharacterId: string | null } | null;
  }
): Promise<{ role: EvidenceCreatorRole; name: string; characterId: string | null }> {
  if (isEvidenceMaster(access)) {
    return { role: EvidenceCreatorRole.MASTER, name: 'Mestre', characterId: null };
  }
  const member = access.member;
  let name = member?.displayName?.trim() || 'Investigador';
  if (member?.campaignCharacterId) {
    const cc = await prisma.campaignCharacter.findFirst({
      where: { id: member.campaignCharacterId, campaignId },
      select: { firstName: true, lastName: true },
    });
    if (cc) {
      const full = campaignCharacterFullName(cc);
      if (full) name = full;
    }
  }
  return {
    role: EvidenceCreatorRole.PLAYER,
    name,
    characterId: member?.campaignCharacterId ?? null,
  };
}

async function playersCanEditEvidenceBoard(campaignId: string): Promise<boolean> {
  const campaign = await prisma.campaign.findUnique({
    where: { id: campaignId },
    select: { playersCanEditEvidenceBoard: true },
  });
  return campaign?.playersCanEditEvidenceBoard ?? true;
}

/** Filtro Prisma: nó visível para jogadores (não exclusivo do Mestre e documento revelado). */
const VISIBLE_NODE_WHERE: Prisma.EvidenceNodeWhereInput = {
  isMasterOnly: false,
  OR: [
    { kind: { not: EvidenceNodeKind.DOCUMENT } },
    { document: { isRevealed: true } },
  ],
};

function nodeVisibleToPlayers(
  node: { isMasterOnly: boolean; kind: EvidenceNodeKind; documentId: string | null },
  docRevealed: boolean
): boolean {
  if (node.isMasterOnly) return false;
  if (node.kind === EvidenceNodeKind.DOCUMENT) {
    return node.documentId !== null && docRevealed;
  }
  return true;
}

async function nodeCanBeSeenByPlayers(node: {
  campaignId: string;
  isMasterOnly: boolean;
  kind: EvidenceNodeKind;
  documentId: string | null;
}): Promise<boolean> {
  if (node.isMasterOnly) return false;
  if (node.kind !== EvidenceNodeKind.DOCUMENT) return true;
  if (!node.documentId) return false;
  const doc = await prisma.evidenceDocument.findFirst({
    where: { id: node.documentId, campaignId: node.campaignId },
    select: { isRevealed: true },
  });
  return Boolean(doc?.isRevealed);
}

function isEvidenceMaster(access: {
  gmOk: boolean;
  member: { role: CampaignRole } | null;
}): boolean {
  return access.gmOk || access.member?.role === CampaignRole.MASTER;
}

function clampRotation(value: unknown, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(-4, Math.min(4, n));
}

function safeEvidenceColor(value: unknown, fallback: string): string {
  return typeof value === 'string' && EVIDENCE_COLORS.has(value)
    ? value
    : fallback;
}

function safeEdgeColor(value: unknown, fallback = '#b83232'): string {
  if (typeof value !== 'string') return fallback;
  const v = value.trim();
  return /^#[0-9a-fA-F]{3,8}$/.test(v) ? v : fallback;
}

// Lista o quadro (documentos visíveis, cartões e fios).
// Jogadores recebem o filtro já no where do Prisma: nunca documentos ocultos,
// nós exclusivos do Mestre ou fios ligados a itens invisíveis.
app.get('/api/campaigns/:id/evidence/board', async (req, res) => {
  try {
    const rawId = String(req.params.id);
    const access = await resolveCampaignAccess(rawId, req);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    const master = isEvidenceMaster(access);
    const [documents, nodes, edges, canEdit] = await Promise.all([
      prisma.evidenceDocument.findMany({
        where: master
          ? { campaignId: rawId }
          : { campaignId: rawId, isRevealed: true },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.evidenceNode.findMany({
        where: master
          ? { campaignId: rawId }
          : { campaignId: rawId, ...VISIBLE_NODE_WHERE },
        orderBy: [{ zIndex: 'asc' }, { updatedAt: 'asc' }],
      }),
      prisma.evidenceEdge.findMany({
        where: master
          ? { campaignId: rawId }
          : {
              campaignId: rawId,
              isMasterOnly: false,
              AND: [
                { sourceNode: VISIBLE_NODE_WHERE },
                { targetNode: VISIBLE_NODE_WHERE },
              ],
            },
        orderBy: { createdAt: 'asc' },
      }),
      playersCanEditEvidenceBoard(rawId),
    ]);

    const formattedDocs = await Promise.all(
      documents.map((d) =>
        formatEvidenceDocumentWithUrl(rawId, d, access.sessionId)
      )
    );

    res.json({
      isMaster: master,
      playersCanEditEvidenceBoard: master ? true : canEdit,
      documents: formattedDocs,
      nodes: nodes.map(formatEvidenceNode),
      edges: edges.map(formatEvidenceEdge),
    });
  } catch (error) {
    console.error('Erro ao carregar quadro de evidências:', error);
    res.status(500).json({ error: 'Falha ao carregar o quadro de evidências.' });
  }
});

// Sala SSE dedicada do quadro: presença leve + eventos filtrados por papel.
app.get('/api/campaigns/:id/evidence/events', async (req, res) => {
  const campaignId = String(req.params.id);
  const access = await resolveCampaignAccess(campaignId, req);
  if (!access.ok) {
    res.status(access.status).json({ error: access.error });
    return;
  }
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const master = isEvidenceMaster(access);
  const identity = await resolveEvidenceIdentity(campaignId, access);
  const clientId =
    (typeof req.query.clientId === 'string' && req.query.clientId.trim()) ||
    getClientId(req) ||
    access.sessionId ||
    crypto.randomUUID();
  const client: EvidenceRoomClient = {
    clientId,
    sessionId: access.sessionId ?? null,
    master,
    name: identity.name,
    res,
  };
  const room = getEvidenceRoom(campaignId);
  room.add(client);

  res.write(
    `event: connected\ndata: ${JSON.stringify({ campaignId, role: identity.role })}\n\n`
  );
  broadcastEvidencePresence(campaignId);

  const keepAlive = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(keepAlive);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(keepAlive);
    const current = evidenceRooms.get(campaignId);
    current?.delete(client);
    if (current && current.size === 0) evidenceRooms.delete(campaignId);
    broadcastEvidencePresence(campaignId);
  });
});

// Arraste ao vivo (efêmero, sem gravar no banco): repassa só para quem pode ver o nó.
app.post('/api/campaigns/:id/evidence/dragging', async (req, res) => {
  try {
    const campaignId = String(req.params.id);
    const access = await resolveCampaignAccess(campaignId, req);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    const master = isEvidenceMaster(access);
    const nodeId = typeof req.body?.nodeId === 'string' ? req.body.nodeId : '';
    const x = Number(req.body?.x);
    const y = Number(req.body?.y);
    if (!nodeId || !Number.isFinite(x) || !Number.isFinite(y)) {
      res.status(400).json({ error: 'Posição inválida.' });
      return;
    }
    const node = await prisma.evidenceNode.findFirst({
      where: { id: nodeId, campaignId },
      include: { document: { select: { isRevealed: true } } },
    });
    if (!node) {
      res.status(404).json({ error: 'Cartão não encontrado no quadro.' });
      return;
    }
    const visibleToPlayers = nodeVisibleToPlayers(
      node,
      Boolean(node.document?.isRevealed)
    );
    if (!master) {
      if (!visibleToPlayers) {
        res.status(404).json({ error: 'Cartão não encontrado no quadro.' });
        return;
      }
      if (!(await playersCanEditEvidenceBoard(campaignId))) {
        res.status(403).json({ error: 'O Mestre pausou as edições do quadro.' });
        return;
      }
      if (node.isLocked) {
        res.status(403).json({ error: 'Cartão travado pelo Mestre.' });
        return;
      }
    }
    const identity = await resolveEvidenceIdentity(campaignId, access);
    const payload = {
      nodeId,
      x,
      y,
      actorName: identity.name,
      actorRole: identity.role,
    };
    broadcastEvidenceEvent(campaignId, 'evidence:node-dragging', {
      ...(visibleToPlayers ? { toPlayers: payload } : {}),
      toMasters: payload,
      excludeClientId: getClientId(req),
    });
    res.json({ ok: true });
  } catch (error) {
    console.error('Erro ao transmitir arraste de evidência:', error);
    res.status(500).json({ error: 'Falha ao transmitir o arraste.' });
  }
});

// Alternar se jogadores podem editar o quadro (pausa durante narração).
app.patch('/api/campaigns/:id/evidence/settings', async (req, res) => {
  try {
    const campaignId = String(req.params.id);
    const access = await resolveCampaignAccess(campaignId, req);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    if (!isEvidenceMaster(access)) {
      res.status(403).json({ error: 'Apenas o Mestre pode alterar as configurações do quadro.' });
      return;
    }
    if (typeof req.body?.playersCanEditEvidenceBoard !== 'boolean') {
      res.status(400).json({ error: 'Informe playersCanEditEvidenceBoard (true ou false).' });
      return;
    }
    const canEdit = req.body.playersCanEditEvidenceBoard as boolean;
    const updated = await prisma.campaign.update({
      where: { id: campaignId },
      data: { playersCanEditEvidenceBoard: canEdit },
      select: { playersCanEditEvidenceBoard: true },
    });
    broadcastEvidenceEvent(campaignId, 'evidence:board-settings-updated', {
      toMasters: updated,
      toPlayers: updated,
    });
    res.json(updated);
  } catch (error) {
    console.error('Erro ao atualizar configurações do quadro:', error);
    res.status(500).json({ error: 'Falha ao atualizar as configurações do quadro.' });
  }
});

// Upload de documento (imagem/PDF) ou criação de carta em texto — só Mestre.
app.post(
  '/api/campaigns/:id/evidence/documents',
  requireMaster,
  evidenceSingleUpload,
  async (req, res) => {
    const campaignId = String(req.params.id);
    try {
      const campaign = await prisma.campaign.findUnique({
        where: { id: campaignId },
        select: { id: true },
      });
      if (!campaign) {
        if (req.file) fs.unlinkSync(req.file.path);
        res.status(404).json({ error: 'Campanha não encontrada.' });
        return;
      }

      const file = req.file;
      const storedEvidencePath = file
        ? await persistPrivateUpload('evidence', file)
        : null;
      let kind: EvidenceDocKind = EvidenceDocKind.TEXT;
      if (file) {
        kind =
          file.mimetype === 'application/pdf'
            ? EvidenceDocKind.PDF
            : EvidenceDocKind.IMAGE;
      }
      const textContent =
        typeof req.body?.textContent === 'string'
          ? req.body.textContent.trim()
          : '';
      const title =
        String(req.body?.title ?? '').trim() ||
        (file
          ? path.parse(file.originalname || 'Documento').name
          : 'Documento sem título');
      const description =
        typeof req.body?.description === 'string' && req.body.description.trim()
          ? req.body.description.trim()
          : null;

      if (kind === EvidenceDocKind.TEXT && !textContent) {
        res
          .status(400)
          .json({ error: 'Escreva o texto da carta/recorte ou envie um arquivo.' });
        return;
      }

      const isRevealed = req.body?.isRevealed === true || req.body?.isRevealed === 'true' || req.body?.isRevealed === '1';
      const addToBoard = !(
        req.body?.addToBoard === false ||
        req.body?.addToBoard === 'false' ||
        req.body?.addToBoard === '0'
      );

      const doc = await prisma.evidenceDocument.create({
        data: {
          campaignId,
          title,
          description,
          kind,
          storagePath: storedEvidencePath,
          originalName: file ? file.originalname : null,
          mimeType: file ? file.mimetype : null,
          sizeBytes: file ? file.size : null,
          textContent: kind === EvidenceDocKind.TEXT ? textContent : null,
          isRevealed,
        },
      });

      let node = null;
      if (addToBoard) {
        const count = await prisma.evidenceNode.count({ where: { campaignId } });
        const x = Number.isFinite(Number(req.body?.x))
          ? Number(req.body.x)
          : 160 + (count % 5) * 60;
        const y = Number.isFinite(Number(req.body?.y))
          ? Number(req.body.y)
          : 120 + Math.floor(count / 5) * 70;
        node = await prisma.evidenceNode.create({
          data: {
            campaignId,
            documentId: doc.id,
            kind: EvidenceNodeKind.DOCUMENT,
            title,
            content: description,
            x,
            y,
            rotation:
              Math.round((Math.random() * 4 - 2) * 10) / 10,
            color: 'parchment',
            zIndex: count + 1,
            createdByRole: EvidenceCreatorRole.MASTER,
            createdByName: 'Mestre',
            createdByCharacterId: null,
            isGmDocument: true,
          },
        });
      }

      const formattedDoc = await formatEvidenceDocumentWithUrl(
        campaignId,
        doc,
        getSessionId(req)
      );
      const formattedNode = node ? formatEvidenceNode(node) : null;
      const payload = { document: formattedDoc, node: formattedNode };
      // Pistas ocultas nunca são transmitidas para jogadores.
      broadcastEvidenceEvent(campaignId, 'evidence:document-created', {
        toMasters: payload,
        ...(isRevealed ? { toPlayers: payload } : {}),
      });
      res.status(201).json(payload);
    } catch (error) {
      console.error('Erro ao criar documento de evidência:', error);
      if (req.file) {
        try {
          fs.unlinkSync(req.file.path);
        } catch {
          // ignore
        }
      }
      res.status(500).json({ error: 'Falha ao salvar o documento.' });
    }
  }
);

// Editar título/legenda/texto ou revelar/ocultar — só Mestre.
app.patch('/api/campaigns/:id/evidence/documents/:docId', requireMaster, async (req, res) => {
  try {
    const campaignId = String(req.params.id);
    const docId = String(req.params.docId);
    const existing = await prisma.evidenceDocument.findFirst({
      where: { id: docId, campaignId },
    });
    if (!existing) {
      res.status(404).json({ error: 'Documento não encontrado.' });
      return;
    }
    const data: Prisma.EvidenceDocumentUpdateInput = {};
    if (typeof req.body?.title === 'string' && req.body.title.trim()) {
      data.title = req.body.title.trim();
    }
    if (typeof req.body?.description === 'string') {
      data.description = req.body.description.trim() || null;
    }
    if (typeof req.body?.textContent === 'string') {
      data.textContent = req.body.textContent;
    }
    if (typeof req.body?.isRevealed === 'boolean') {
      data.isRevealed = req.body.isRevealed;
    } else if (
      req.body?.isRevealed === 'true' ||
      req.body?.isRevealed === 'false'
    ) {
      data.isRevealed = req.body.isRevealed === 'true';
    }
    const updated = await prisma.evidenceDocument.update({
      where: { id: docId },
      data,
    });
    // Mantém o cartão do documento sincronizado com título/legenda oficiais.
    await prisma.evidenceNode.updateMany({
      where: { campaignId, documentId: docId },
      data: { title: updated.title, content: updated.description },
    });
    const nodes = await prisma.evidenceNode.findMany({
      where: { campaignId, documentId: docId },
      orderBy: [{ zIndex: 'asc' }, { updatedAt: 'asc' }],
    });
    const formattedNodes = nodes.map(formatEvidenceNode);
    const formatted = await formatEvidenceDocumentWithUrl(
      campaignId,
      updated,
      getSessionId(req)
    );
    const wasRevealed = existing.isRevealed;
    const nowRevealed = updated.isRevealed;

    if (!wasRevealed && nowRevealed) {
      // Gera a URL assinada nova somente neste momento e transmite à sala.
      const playerNode =
        nodes[0] && !nodes[0].isMasterOnly ? formattedNodes[0] : null;
      broadcastEvidenceEvent(campaignId, 'evidence:document-revealed', {
        toMasters: { document: formatted, node: formattedNodes[0] ?? null },
        toPlayers: { document: formatted, node: playerNode },
      });
    } else if (wasRevealed && !nowRevealed) {
      broadcastEvidenceEvent(campaignId, 'evidence:document-updated', {
        toMasters: { document: formatted },
      });
      broadcastEvidenceEvent(campaignId, 'evidence:document-hidden', {
        toPlayers: { documentId: docId },
      });
    } else if (nowRevealed) {
      broadcastEvidenceEvent(campaignId, 'evidence:document-updated', {
        toMasters: { document: formatted },
        toPlayers: { document: formatted },
      });
    } else {
      broadcastEvidenceEvent(campaignId, 'evidence:document-updated', {
        toMasters: { document: formatted },
      });
    }
    res.json({ document: formatted });
  } catch (error) {
    console.error('Erro ao atualizar documento:', error);
    res.status(500).json({ error: 'Falha ao atualizar o documento.' });
  }
});

// Excluir documento (banco + arquivo em disco) — só Mestre.
app.delete('/api/campaigns/:id/evidence/documents/:docId', requireMaster, async (req, res) => {
  try {
    const campaignId = String(req.params.id);
    const docId = String(req.params.docId);
    const existing = await prisma.evidenceDocument.findFirst({
      where: { id: docId, campaignId },
    });
    if (!existing) {
      res.status(404).json({ error: 'Documento não encontrado.' });
      return;
    }
    await prisma.evidenceDocument.delete({ where: { id: docId } });
    await removeStoredFile('evidence', existing.storagePath, EVIDENCE_DIR);
    broadcastEvidenceEvent(campaignId, 'evidence:document-deleted', {
      toMasters: { documentId: docId },
      toPlayers: { documentId: docId },
    });
    res.json({ ok: true });
  } catch (error) {
    console.error('Erro ao excluir documento:', error);
    res.status(500).json({ error: 'Falha ao excluir o documento.' });
  }
});

// Download/visualização inline do arquivo. Documento oculto exige cookie de Mestre.
app.get('/api/campaigns/:id/evidence/files/:docId', async (req, res) => {
  try {
    const campaignId = String(req.params.id);
    const docId = String(req.params.docId);
    const access = await resolveCampaignAccess(campaignId, req);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    const doc = await prisma.evidenceDocument.findFirst({
      where: { id: docId, campaignId },
    });
    if (!doc) {
      res.status(404).json({ error: 'Documento não encontrado.' });
      return;
    }
    if (!doc.isRevealed && !isEvidenceMaster(access)) {
      res.status(403).json({ error: 'Documento ainda não revelado aos jogadores.' });
      return;
    }
    if (!doc.storagePath) {
      res.status(404).json({ error: 'Este documento não tem arquivo.' });
      return;
    }
    // R2 privado: só emite presigned GET após a verificação de permissão acima.
    const signedUrl = await getPrivateSignedUrl('evidence', doc.storagePath, 900);
    if (signedUrl) {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.redirect(302, signedUrl);
      return;
    }
    const filePath = path.join(EVIDENCE_DIR, path.basename(doc.storagePath));
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Arquivo não encontrado em disco.' });
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Disposition',
      `inline; filename*=UTF-8''${encodeURIComponent(doc.originalName || doc.title || 'documento')}`
    );
    res.setHeader('Content-Type', doc.mimeType || 'application/octet-stream');
    res.sendFile(filePath);
  } catch (error) {
    console.error('Erro ao servir arquivo de evidência:', error);
    res.status(500).json({ error: 'Falha ao abrir o arquivo.' });
  }
});

// Criar cartão no quadro (nota/suspeito/local ou documento revelado).
app.post('/api/campaigns/:id/evidence/nodes', async (req, res) => {
  try {
    const campaignId = String(req.params.id);
    const access = await resolveCampaignAccess(campaignId, req);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    const master = isEvidenceMaster(access);
    const rawKind = String(req.body?.kind || 'NOTE').toUpperCase();
    const kindValues = Object.values(EvidenceNodeKind) as string[];
    if (!kindValues.includes(rawKind)) {
      res.status(400).json({ error: 'Tipo de cartão inválido.' });
      return;
    }
    const kind = rawKind as EvidenceNodeKind;

    if (!master) {
      if (kind !== EvidenceNodeKind.NOTE) {
        res.status(403).json({
          error: 'Jogadores podem criar apenas notas de hipótese.',
        });
        return;
      }
      if (!(await playersCanEditEvidenceBoard(campaignId))) {
        res.status(403).json({ error: 'O Mestre pausou as edições do quadro.' });
        return;
      }
    }

    const identity = await resolveEvidenceIdentity(campaignId, access);
    let documentId: string | null = null;
    let title = String(req.body?.title ?? '').trim();
    let docRevealed = true;
    if (kind === EvidenceNodeKind.DOCUMENT) {
      documentId = typeof req.body?.documentId === 'string' ? req.body.documentId : null;
      if (!documentId) {
        res.status(400).json({ error: 'Informe o documento a fixar no quadro.' });
        return;
      }
      const doc = await prisma.evidenceDocument.findFirst({
        where: { id: documentId, campaignId },
      });
      if (!doc) {
        res.status(404).json({ error: 'Documento não encontrado na campanha.' });
        return;
      }
      if (!doc.isRevealed && !master) {
        res.status(403).json({ error: 'Documento ainda não revelado aos jogadores.' });
        return;
      }
      docRevealed = doc.isRevealed;
      title = title || doc.title;
    }
    if (!title) title = kind === EvidenceNodeKind.NOTE ? 'Nota' : String(kind);

    const x = Number.isFinite(Number(req.body?.x)) ? Number(req.body.x) : 80;
    const y = Number.isFinite(Number(req.body?.y)) ? Number(req.body.y) : 80;
    const rotation = clampRotation(req.body?.rotation, 0);
    const maxZ = await prisma.evidenceNode.aggregate({
      where: { campaignId },
      _max: { zIndex: true },
    });
    const node = await prisma.evidenceNode.create({
      data: {
        campaignId,
        documentId,
        kind,
        title,
        content:
          kind === EvidenceNodeKind.DOCUMENT
            ? null
            : typeof req.body?.content === 'string'
              ? req.body.content
              : null,
        x,
        y,
        rotation,
        color: safeEvidenceColor(
          req.body?.color,
          kind === EvidenceNodeKind.NOTE && !master ? 'amber' : 'parchment'
        ),
        zIndex: (maxZ._max.zIndex ?? 0) + 1,
        isMasterOnly: master ? Boolean(req.body?.isMasterOnly) : false,
        createdByRole: identity.role,
        createdBySessionId: access.sessionId ?? null,
        createdByName: identity.name,
        createdByCharacterId: identity.characterId,
        isGmDocument: master && kind === EvidenceNodeKind.DOCUMENT,
      },
    });
    const formatted = formatEvidenceNode(node);
    const visibleToPlayers = nodeVisibleToPlayers(node, docRevealed);
    broadcastEvidenceEvent(campaignId, 'evidence:node-created', {
      toMasters: { node: formatted },
      ...(visibleToPlayers ? { toPlayers: { node: formatted } } : {}),
      excludeClientId: getClientId(req),
    });
    res.status(201).json({ node: formatted });
  } catch (error) {
    console.error('Erro ao criar cartão de evidência:', error);
    res.status(500).json({ error: 'Falha ao criar o cartão.' });
  }
});

// Mover/editar cartão; travar/destravar é exclusivo do Mestre.
app.patch('/api/campaigns/:id/evidence/nodes/:nodeId', async (req, res) => {
  try {
    const campaignId = String(req.params.id);
    const nodeId = String(req.params.nodeId);
    const access = await resolveCampaignAccess(campaignId, req);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    const master = isEvidenceMaster(access);
    const node = await prisma.evidenceNode.findFirst({
      where: { id: nodeId, campaignId },
    });
    if (!node) {
      res.status(404).json({ error: 'Cartão não encontrado no quadro.' });
      return;
    }
    const body = req.body ?? {};
    const keys = Object.keys(body);
    const positionOnly =
      keys.length > 0 &&
      keys.every((k) =>
        ['x', 'y', 'rotation', 'zIndex'].includes(k)
      );
    const touchesLock = 'isLocked' in body;
    const touchesMasterOnly = 'isMasterOnly' in body;
    const touchesContent =
      'title' in body || 'content' in body || 'color' in body;

    const docRevealed = await nodeCanBeSeenByPlayers(node);
    const visibleBefore = nodeVisibleToPlayers(node, docRevealed);

    if (!master) {
      if (!visibleBefore) {
        res.status(404).json({ error: 'Cartão não encontrado no quadro.' });
        return;
      }
      if (!(await playersCanEditEvidenceBoard(campaignId))) {
        res.status(403).json({ error: 'O Mestre pausou as edições do quadro.' });
        return;
      }
      if (touchesLock || touchesMasterOnly) {
        res.status(403).json({
          error: 'Apenas o Mestre pode alterar trava ou visibilidade de cartões.',
        });
        return;
      }
      if (node.isLocked) {
        res.status(403).json({ error: 'Cartão travado pelo Mestre.' });
        return;
      }
      // Jogador move qualquer nó visível destravado, mas só edita notas de jogador.
      const canEditNote =
        node.kind === EvidenceNodeKind.NOTE &&
        node.createdByRole === EvidenceCreatorRole.PLAYER;
      if (touchesContent && !canEditNote) {
        res.status(403).json({
          error: 'Pistas oficiais só podem ser editadas pelo Mestre.',
        });
        return;
      }
    }

    const data: Prisma.EvidenceNodeUpdateInput = {};
    if (Number.isFinite(Number(body.x))) data.x = Number(body.x);
    if (Number.isFinite(Number(body.y))) data.y = Number(body.y);
    if ('rotation' in body) data.rotation = clampRotation(body.rotation, node.rotation);
    if (Number.isFinite(Number(body.zIndex))) {
      data.zIndex = Math.max(1, Math.trunc(Number(body.zIndex)));
    }
    if (master && touchesLock) data.isLocked = Boolean(body.isLocked);
    if (master && touchesMasterOnly) data.isMasterOnly = Boolean(body.isMasterOnly);
    if (master || node.kind !== EvidenceNodeKind.DOCUMENT) {
      if (typeof body.color === 'string') {
        data.color = safeEvidenceColor(body.color, node.color);
      }
      if (node.kind !== EvidenceNodeKind.DOCUMENT) {
        if (typeof body.title === 'string' && body.title.trim()) {
          data.title = body.title.trim();
        }
        if (typeof body.content === 'string') data.content = body.content;
      }
    }
    // Autoria original (createdBy*) nunca é sobrescrita ao mover/editar.
    if (!positionOnly) {
      const editor = await resolveEvidenceIdentity(campaignId, access);
      data.updatedByName = editor.name;
    }
    const updated = await prisma.evidenceNode.update({
      where: { id: nodeId },
      data,
    });
    const formatted = formatEvidenceNode(updated);
    const visibleAfter = nodeVisibleToPlayers(updated, docRevealed);
    const excludeClientId = getClientId(req);
    const eventName = positionOnly
      ? 'evidence:node-moved'
      : 'evidence:node-updated';

    if (visibleAfter) {
      broadcastEvidenceEvent(campaignId, eventName, {
        toMasters: { node: formatted },
        toPlayers: { node: formatted },
        excludeClientId,
      });
    } else {
      broadcastEvidenceEvent(campaignId, eventName, {
        toMasters: { node: formatted },
        excludeClientId,
      });
      if (visibleBefore) {
        broadcastEvidenceEvent(campaignId, 'evidence:node-hidden', {
          toPlayers: { nodeId },
          excludeClientId,
        });
      }
    }
    res.json({ node: formatted });
  } catch (error) {
    console.error('Erro ao atualizar cartão de evidência:', error);
    res.status(500).json({ error: 'Falha ao atualizar o cartão.' });
  }
});

// Remover cartão: Mestre remove qualquer um; qualquer jogador remove cards
// criados por jogadores, mas nunca documentos/pistas oficiais do Mestre.
app.delete('/api/campaigns/:id/evidence/nodes/:nodeId', async (req, res) => {
  try {
    const campaignId = String(req.params.id);
    const nodeId = String(req.params.nodeId);
    const access = await resolveCampaignAccess(campaignId, req);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    const master = isEvidenceMaster(access);
    const node = await prisma.evidenceNode.findFirst({
      where: { id: nodeId, campaignId },
    });
    if (!node) {
      res.status(404).json({ error: 'Cartão não encontrado no quadro.' });
      return;
    }
    if (!master) {
      if (!(await nodeCanBeSeenByPlayers(node))) {
        res.status(404).json({ error: 'Cartão não encontrado no quadro.' });
        return;
      }
      if (!(await playersCanEditEvidenceBoard(campaignId))) {
        res.status(403).json({ error: 'O Mestre pausou as edições do quadro.' });
        return;
      }
      // Sem createdByRole definido (legado) ou com anexo/documento oficial:
      // protegido por segurança. Documentos só podem ser removidos pelo Mestre.
      const gmProtected =
        node.isGmDocument ||
        node.kind === EvidenceNodeKind.DOCUMENT ||
        Boolean(node.documentId) ||
        node.createdByRole !== EvidenceCreatorRole.PLAYER;
      if (gmProtected) {
        res.status(403).json({
          error:
            'Documento ou pista do Mestre não pode ser excluído por jogadores.',
        });
        return;
      }
      if (node.isLocked) {
        res.status(403).json({ error: 'Cartão travado pelo Mestre.' });
        return;
      }
    }
    await prisma.$transaction([
      prisma.evidenceEdge.deleteMany({
        where: {
          campaignId,
          OR: [{ sourceNodeId: nodeId }, { targetNodeId: nodeId }],
        },
      }),
      prisma.evidenceNode.delete({ where: { id: nodeId } }),
    ]);
    broadcastEvidenceEvent(campaignId, 'evidence:node-deleted', {
      toMasters: { nodeId },
      toPlayers: { nodeId },
      excludeClientId: getClientId(req),
    });
    res.json({ ok: true });
  } catch (error) {
    console.error('Erro ao remover cartão de evidência:', error);
    res.status(500).json({ error: 'Falha ao remover o cartão.' });
  }
});

// Criar fio entre cartões.
app.post('/api/campaigns/:id/evidence/edges', async (req, res) => {
  try {
    const campaignId = String(req.params.id);
    const access = await resolveCampaignAccess(campaignId, req);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    const master = isEvidenceMaster(access);
    const sourceNodeId =
      typeof req.body?.sourceNodeId === 'string' ? req.body.sourceNodeId : '';
    const targetNodeId =
      typeof req.body?.targetNodeId === 'string' ? req.body.targetNodeId : '';
    if (!sourceNodeId || !targetNodeId || sourceNodeId === targetNodeId) {
      res.status(400).json({ error: 'Ligue dois cartões diferentes.' });
      return;
    }
    if (!master && !(await playersCanEditEvidenceBoard(campaignId))) {
      res.status(403).json({ error: 'O Mestre pausou as edições do quadro.' });
      return;
    }
    const nodes = await prisma.evidenceNode.findMany({
      where: { id: { in: [sourceNodeId, targetNodeId] }, campaignId },
      include: { document: { select: { isRevealed: true } } },
    });
    if (nodes.length !== 2) {
      res.status(404).json({ error: 'Cartão de origem ou destino não encontrado.' });
      return;
    }
    const nodesVisible = nodes.every((n) =>
      nodeVisibleToPlayers(n, Boolean(n.document?.isRevealed))
    );
    if (!master && !nodesVisible) {
      res.status(403).json({ error: 'Cartão indisponível para jogadores.' });
      return;
    }
    const identity = await resolveEvidenceIdentity(campaignId, access);
    const edge = await prisma.evidenceEdge.create({
      data: {
        campaignId,
        sourceNodeId,
        targetNodeId,
        label:
          typeof req.body?.label === 'string' && req.body.label.trim()
            ? req.body.label.trim().slice(0, 120)
            : null,
        color: safeEdgeColor(req.body?.color),
        isMasterOnly: false,
        createdByRole: identity.role,
        createdBySessionId: access.sessionId ?? null,
        createdByName: identity.name,
      },
    });
    const formatted = formatEvidenceEdge(edge);
    broadcastEvidenceEvent(campaignId, 'evidence:edge-created', {
      toMasters: { edge: formatted },
      ...(nodesVisible ? { toPlayers: { edge: formatted } } : {}),
      excludeClientId: getClientId(req),
    });
    res.status(201).json({ edge: formatted });
  } catch (error) {
    console.error('Erro ao criar fio de evidência:', error);
    res.status(500).json({ error: 'Falha ao criar o fio.' });
  }
});

app.patch('/api/campaigns/:id/evidence/edges/:edgeId', async (req, res) => {
  try {
    const campaignId = String(req.params.id);
    const edgeId = String(req.params.edgeId);
    const access = await resolveCampaignAccess(campaignId, req);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    const master = isEvidenceMaster(access);
    const edge = await prisma.evidenceEdge.findFirst({
      where: { id: edgeId, campaignId },
    });
    if (!edge) {
      res.status(404).json({ error: 'Fio não encontrado.' });
      return;
    }
    const edgeNodes = await prisma.evidenceNode.findMany({
      where: { id: { in: [edge.sourceNodeId, edge.targetNodeId] }, campaignId },
      include: { document: { select: { isRevealed: true } } },
    });
    const edgeVisible =
      !edge.isMasterOnly &&
      edgeNodes.length === 2 &&
      edgeNodes.every((n) =>
        nodeVisibleToPlayers(n, Boolean(n.document?.isRevealed))
      );
    if (!master) {
      if (!edgeVisible) {
        res.status(404).json({ error: 'Fio não encontrado.' });
        return;
      }
      if (!(await playersCanEditEvidenceBoard(campaignId))) {
        res.status(403).json({ error: 'O Mestre pausou as edições do quadro.' });
        return;
      }
    }
    const data: Prisma.EvidenceEdgeUpdateInput = {};
    if (typeof req.body?.label === 'string') {
      data.label = req.body.label.trim().slice(0, 120) || null;
    }
    if (typeof req.body?.color === 'string') {
      data.color = safeEdgeColor(req.body.color, edge.color);
    }
    const updated = await prisma.evidenceEdge.update({
      where: { id: edgeId },
      data,
    });
    const formatted = formatEvidenceEdge(updated);
    broadcastEvidenceEvent(campaignId, 'evidence:edge-updated', {
      toMasters: { edge: formatted },
      ...(edgeVisible ? { toPlayers: { edge: formatted } } : {}),
      excludeClientId: getClientId(req),
    });
    res.json({ edge: formatted });
  } catch (error) {
    console.error('Erro ao atualizar fio de evidência:', error);
    res.status(500).json({ error: 'Falha ao atualizar o fio.' });
  }
});

app.delete('/api/campaigns/:id/evidence/edges/:edgeId', async (req, res) => {
  try {
    const campaignId = String(req.params.id);
    const edgeId = String(req.params.edgeId);
    const access = await resolveCampaignAccess(campaignId, req);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    const master = isEvidenceMaster(access);
    const edge = await prisma.evidenceEdge.findFirst({
      where: { id: edgeId, campaignId },
    });
    if (!edge) {
      res.status(404).json({ error: 'Fio não encontrado.' });
      return;
    }
    const edgeNodes = await prisma.evidenceNode.findMany({
      where: { id: { in: [edge.sourceNodeId, edge.targetNodeId] }, campaignId },
      include: { document: { select: { isRevealed: true } } },
    });
    const edgeVisible =
      !edge.isMasterOnly && edgeNodes.length === 2 &&
      edgeNodes.every((n) =>
        nodeVisibleToPlayers(n, Boolean(n.document?.isRevealed))
      );
    if (!master) {
      if (!edgeVisible) {
        res.status(404).json({ error: 'Fio não encontrado.' });
        return;
      }
      if (!(await playersCanEditEvidenceBoard(campaignId))) {
        res.status(403).json({ error: 'O Mestre pausou as edições do quadro.' });
        return;
      }
    }
    await prisma.evidenceEdge.delete({ where: { id: edgeId } });
    broadcastEvidenceEvent(campaignId, 'evidence:edge-deleted', {
      toMasters: { edgeId },
      ...(edgeVisible ? { toPlayers: { edgeId } } : {}),
      excludeClientId: getClientId(req),
    });
    res.json({ ok: true });
  } catch (error) {
    console.error('Erro ao remover fio de evidência:', error);
    res.status(500).json({ error: 'Falha ao remover o fio.' });
  }
});

// ============================================================================
// SISTEMA DE ÁUDIO — MÚSICAS DO MESTRE + ESTADO GLOBAL DA MESA
// ============================================================================
const MUSIC_DIR = path.join(UPLOADS_ROOT, 'music');
fs.mkdirSync(MUSIC_DIR, { recursive: true });
const MUSIC_MAX_BYTES = 30 * 1024 * 1024;
const MUSIC_MIME_EXT: Record<string, string> = {
  'audio/mpeg': '.mp3',
  'audio/mp3': '.mp3',
  'audio/ogg': '.ogg',
  'audio/wav': '.wav',
  'audio/x-wav': '.wav',
  'audio/wave': '.wav',
  'audio/mp4': '.m4a',
  'audio/x-m4a': '.m4a',
  'audio/m4a': '.m4a',
};
const MUSIC_EXT_MIME: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
};
const MUSIC_CATEGORIES = new Set<string>([
  'THEME',
  'INVESTIGATION',
  'TENSION',
  'COMBAT',
  'OTHER',
]);
const MUSIC_MODES = new Set<string>(['DEFAULT', 'TRACK', 'NONE']);

const musicUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, MUSIC_DIR),
    filename: (_req, file, cb) => {
      const originalExt = path.extname(file.originalname || '').toLowerCase();
      const ext = MUSIC_MIME_EXT[file.mimetype] || originalExt;
      cb(
        null,
        `${crypto.randomUUID()}${MUSIC_EXT_MIME[ext] ? ext : '.mp3'}`
      );
    },
  }),
  limits: { fileSize: MUSIC_MAX_BYTES, files: 24 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!MUSIC_MIME_EXT[file.mimetype] && !MUSIC_EXT_MIME[ext]) {
      cb(new Error('Formato não permitido. Use MP3, OGG, WAV ou M4A.'));
      return;
    }
    cb(null, true);
  },
});

function runMusicUpload(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  musicUpload.fields([
    { name: 'files', maxCount: 24 },
    { name: 'file', maxCount: 24 },
  ])(req, res, (err: unknown) => {
    if (err) {
      const isSize =
        err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE';
      res.status(isSize ? 413 : 400).json({
        error: isSize
          ? 'Arquivo excede o limite de 30MB.'
          : err instanceof Error
            ? err.message
            : 'Falha no upload da música.',
      });
      return;
    }
    next();
  });
}

interface MusicTrackRow {
  id: string;
  title: string;
  category: MusicCategory;
  durationSec: number | null;
  storagePath: string;
  originalName: string | null;
  mimeType: string;
  sizeBytes: number;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

function formatMusicTrack(track: MusicTrackRow) {
  return {
    id: track.id,
    title: track.title,
    category: track.category,
    durationSec: track.durationSec,
    originalName: track.originalName,
    mimeType: track.mimeType,
    sizeBytes: track.sizeBytes,
    sortOrder: track.sortOrder,
    createdAt: track.createdAt.toISOString(),
    updatedAt: track.updatedAt.toISOString(),
    streamUrl: `/api/audio/tracks/${track.id}/stream`,
  };
}

async function ensureAudioState() {
  let state = await prisma.systemAudioState.findUnique({
    where: { id: 'global' },
  });
  if (!state) {
    state = await prisma.systemAudioState.create({ data: { id: 'global' } });
  }
  if (state.activeMode === 'TRACK') {
    const track = state.activeTrackId
      ? await prisma.musicTrack.findUnique({
          where: { id: state.activeTrackId },
          select: { id: true },
        })
      : null;
    if (!track) {
      state = await prisma.systemAudioState.update({
        where: { id: 'global' },
        data: { activeMode: ActiveMusicMode.DEFAULT, activeTrackId: null },
      });
    }
  }
  return state;
}

async function buildAudioStatePayload() {
  const state = await ensureAudioState();
  const track =
    state.activeMode === 'TRACK' && state.activeTrackId
      ? await prisma.musicTrack.findUnique({
          where: { id: state.activeTrackId },
        })
      : null;
  return {
    activeMode: state.activeMode,
    activeTrackId: track ? track.id : null,
    activeTrack: track ? formatMusicTrack(track) : null,
    tableVolume: state.tableVolume,
  };
}

// Estado público da música do sistema (todos os clientes sincronizam).
app.get('/api/audio/state', async (_req, res) => {
  try {
    res.json(await buildAudioStatePayload());
  } catch (error) {
    console.error('Erro ao carregar estado de áudio:', error);
    res.status(500).json({ error: 'Falha ao carregar estado de áudio.' });
  }
});

// Lista de músicas enviadas pelo Mestre.
app.get('/api/audio/tracks', requireMaster, async (_req, res) => {
  try {
    const tracks = await prisma.musicTrack.findMany({
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
    res.json({ tracks: tracks.map(formatMusicTrack) });
  } catch (error) {
    console.error('Erro ao listar músicas:', error);
    res.status(500).json({ error: 'Falha ao listar músicas.' });
  }
});

// Upload de uma ou várias músicas.
app.post(
  '/api/audio/tracks',
  requireMaster,
  runMusicUpload,
  async (req, res) => {
    const filesObj = (req.files ?? {}) as Record<string, Express.Multer.File[]>;
    const uploaded = [
      ...(Array.isArray(filesObj.files) ? filesObj.files : []),
      ...(Array.isArray(filesObj.file) ? filesObj.file : []),
    ];
    if (uploaded.length === 0) {
      res.status(400).json({ error: 'Envie ao menos um arquivo de áudio.' });
      return;
    }
    try {
      let metaList: Array<{
        title?: string;
        category?: string;
        durationSec?: number | null;
      }> = [];
      if (typeof req.body?.meta === 'string' && req.body.meta.trim()) {
        try {
          const parsed = JSON.parse(req.body.meta);
          if (Array.isArray(parsed)) metaList = parsed;
        } catch {
          metaList = [];
        }
      }
      const bodyCategory =
        typeof req.body?.category === 'string' &&
        MUSIC_CATEGORIES.has(req.body.category)
          ? (req.body.category as MusicCategory)
          : MusicCategory.THEME;
      const bodyTitle =
        typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const bodyDuration =
        Number.isFinite(Number(req.body?.durationSec)) &&
        Number(req.body?.durationSec) > 0
          ? Math.round(Number(req.body.durationSec))
          : null;

      const aggregate = await prisma.musicTrack.aggregate({
        _max: { sortOrder: true },
      });
      let nextOrder = (aggregate._max.sortOrder ?? -1) + 1;

      const createdIds: string[] = [];
      for (let i = 0; i < uploaded.length; i += 1) {
        const file = uploaded[i];
        const meta = metaList[i] ?? {};
        const metaCategory =
          typeof meta.category === 'string' &&
          MUSIC_CATEGORIES.has(meta.category)
            ? (meta.category as MusicCategory)
            : bodyCategory;
        const metaDuration =
          typeof meta.durationSec === 'number' &&
          Number.isFinite(meta.durationSec) &&
          meta.durationSec > 0
            ? Math.round(meta.durationSec)
            : null;
        const baseName = path
          .basename(file.originalname || 'Faixa', path.extname(file.originalname || ''))
          .trim();
        const title =
          (typeof meta.title === 'string' && meta.title.trim()) ||
          baseName ||
          (bodyTitle && uploaded.length === 1 ? bodyTitle : '') ||
          'Faixa sem título';
        const ext = path.extname(file.filename).toLowerCase();
        const storedMusicPath = await persistPrivateUpload('music', file);
        const track = await prisma.musicTrack.create({
          data: {
            title,
            category: metaCategory,
            durationSec: metaDuration ?? bodyDuration,
            storagePath: storedMusicPath,
            originalName: file.originalname || null,
            mimeType:
              file.mimetype && file.mimetype.startsWith('audio/')
                ? file.mimetype
                : MUSIC_EXT_MIME[ext] || 'audio/mpeg',
            sizeBytes: file.size,
            sortOrder: nextOrder,
          },
        });
        nextOrder += 1;
        createdIds.push(track.id);
      }

      const tracks = await prisma.musicTrack.findMany({
        where: { id: { in: createdIds } },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      });
      res.status(201).json({ tracks: tracks.map(formatMusicTrack) });
    } catch (error) {
      for (const file of uploaded) {
        try {
          fs.unlinkSync(file.path);
        } catch {
          // ignore
        }
      }
      console.error('Erro no upload de música:', error);
      res.status(500).json({ error: 'Falha ao salvar as músicas.' });
    }
  }
);

// Reordenar músicas (deve vir antes de /:trackId).
app.patch('/api/audio/tracks/reorder', requireMaster, async (req, res) => {
  try {
    const orderedIds = Array.isArray(req.body?.orderedIds)
      ? (req.body.orderedIds as unknown[]).filter(
          (id): id is string => typeof id === 'string' && id.length > 0
        )
      : [];
    if (orderedIds.length === 0) {
      res.status(400).json({ error: 'orderedIds é obrigatório.' });
      return;
    }
    await prisma.$transaction(
      orderedIds.map((id, index) =>
        prisma.musicTrack.update({
          where: { id },
          data: { sortOrder: index },
        })
      )
    );
    const tracks = await prisma.musicTrack.findMany({
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
    res.json({ tracks: tracks.map(formatMusicTrack) });
  } catch (error) {
    console.error('Erro ao reordenar músicas:', error);
    res.status(500).json({ error: 'Falha ao reordenar músicas.' });
  }
});

// Renomear / mudar categoria.
app.patch('/api/audio/tracks/:trackId', requireMaster, async (req, res) => {
  try {
    const trackId = String(req.params.trackId);
    const existing = await prisma.musicTrack.findUnique({ where: { id: trackId } });
    if (!existing) {
      res.status(404).json({ error: 'Música não encontrada.' });
      return;
    }
    const data: { title?: string; category?: MusicCategory } = {};
    if (typeof req.body?.title === 'string' && req.body.title.trim()) {
      data.title = req.body.title.trim();
    }
    if (
      typeof req.body?.category === 'string' &&
      MUSIC_CATEGORIES.has(req.body.category)
    ) {
      data.category = req.body.category as MusicCategory;
    }
    const track = await prisma.musicTrack.update({
      where: { id: trackId },
      data,
    });
    res.json({ track: formatMusicTrack(track) });
  } catch (error) {
    console.error('Erro ao atualizar música:', error);
    res.status(500).json({ error: 'Falha ao atualizar música.' });
  }
});

// Excluir música (registro + arquivo). Se era a ativa, volta ao padrão.
app.delete('/api/audio/tracks/:trackId', requireMaster, async (req, res) => {
  try {
    const trackId = String(req.params.trackId);
    const track = await prisma.musicTrack.findUnique({ where: { id: trackId } });
    if (!track) {
      res.status(404).json({ error: 'Música não encontrada.' });
      return;
    }
    await prisma.musicTrack.delete({ where: { id: trackId } });
    await removeStoredFile('music', track.storagePath, MUSIC_DIR);
    const state = await prisma.systemAudioState.findUnique({
      where: { id: 'global' },
    });
    if (state && state.activeTrackId === trackId) {
      await prisma.systemAudioState.update({
        where: { id: 'global' },
        data: { activeMode: ActiveMusicMode.DEFAULT, activeTrackId: null },
      });
    }
    res.json({ ok: true, state: await buildAudioStatePayload() });
  } catch (error) {
    console.error('Erro ao excluir música:', error);
    res.status(500).json({ error: 'Falha ao excluir música.' });
  }
});

// Alterar o estado global de áudio da mesa.
app.patch('/api/audio/state', requireMaster, async (req, res) => {
  try {
    await ensureAudioState();
    const data: {
      activeMode?: ActiveMusicMode;
      activeTrackId?: string | null;
      tableVolume?: number;
    } = {};

    const requestedMode =
      typeof req.body?.activeMode === 'string' &&
      MUSIC_MODES.has(req.body.activeMode)
        ? (req.body.activeMode as ActiveMusicMode)
        : undefined;

    if (requestedMode) data.activeMode = requestedMode;

    if (typeof req.body?.tableVolume !== 'undefined') {
      const vol = Number(req.body.tableVolume);
      if (!Number.isFinite(vol)) {
        res.status(400).json({ error: 'tableVolume inválido.' });
        return;
      }
      data.tableVolume = Math.max(0, Math.min(1, vol));
    }

    let nextMode = requestedMode;
    const hasTrackId = Object.prototype.hasOwnProperty.call(
      req.body ?? {},
      'activeTrackId'
    );
    if (hasTrackId) {
      const rawTrackId = req.body.activeTrackId;
      const nextTrackId =
        typeof rawTrackId === 'string' && rawTrackId.trim()
          ? rawTrackId.trim()
          : null;
      if (nextTrackId) {
        const track = await prisma.musicTrack.findUnique({
          where: { id: nextTrackId },
          select: { id: true },
        });
        if (!track) {
          res.status(404).json({ error: 'Música não encontrada.' });
          return;
        }
        data.activeTrackId = nextTrackId;
        if (!nextMode) nextMode = ActiveMusicMode.TRACK;
        data.activeMode = nextMode;
      } else {
        data.activeTrackId = null;
        if (nextMode === ActiveMusicMode.TRACK) {
          res.status(400).json({
            error: 'activeTrackId é obrigatório no modo TRACK.',
          });
          return;
        }
      }
    }

    if (nextMode === ActiveMusicMode.TRACK) {
      const current = await ensureAudioState();
      const trackId = hasTrackId ? data.activeTrackId : current.activeTrackId;
      if (!trackId) {
        res.status(400).json({ error: 'activeTrackId é obrigatório no modo TRACK.' });
        return;
      }
      data.activeMode = ActiveMusicMode.TRACK;
      data.activeTrackId = trackId;
    } else if (
      nextMode === ActiveMusicMode.DEFAULT ||
      nextMode === ActiveMusicMode.NONE
    ) {
      data.activeMode = nextMode;
      if (!hasTrackId) data.activeTrackId = null;
      else data.activeTrackId = null;
    }

    await prisma.systemAudioState.update({
      where: { id: 'global' },
      data,
    });
    res.json(await buildAudioStatePayload());
  } catch (error) {
    console.error('Erro ao atualizar estado de áudio:', error);
    res.status(500).json({ error: 'Falha ao atualizar estado de áudio.' });
  }
});

// Streaming público da faixa (sendFile suporta Range / 206).
app.get('/api/audio/tracks/:trackId/stream', async (req, res) => {
  try {
    const track = await prisma.musicTrack.findUnique({
      where: { id: String(req.params.trackId) },
    });
    if (!track) {
      res.status(404).json({ error: 'Música não encontrada.' });
      return;
    }
    // R2 privado: redireciona para presigned GET (suporta Range/206 nativo).
    const signedUrl = await getPrivateSignedUrl('music', track.storagePath, 3600);
    if (signedUrl) {
      res.redirect(302, signedUrl);
      return;
    }
    const absPath = path.join(MUSIC_DIR, path.basename(track.storagePath));
    if (!fs.existsSync(absPath)) {
      res.status(404).json({ error: 'Arquivo de áudio ausente.' });
      return;
    }
    const ext = path.extname(absPath).toLowerCase();
    const mime = MUSIC_EXT_MIME[ext] || track.mimeType || 'audio/mpeg';
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Type', mime);
    res.setHeader('Accept-Ranges', 'bytes');
    res.sendFile(absPath, (err) => {
      if (err && !res.headersSent) res.status(404).end();
    });
  } catch (error) {
    console.error('Erro ao transmitir música:', error);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Falha ao transmitir a música.' });
    }
  }
});

// ============================================================================
// SISTEMA DE CENAS DO MAPA TÁTICO (TacticalScene + SceneToken)
// ============================================================================
const SCENES_DIR = path.join(UPLOADS_ROOT, 'scenes');
fs.mkdirSync(SCENES_DIR, { recursive: true });
const SCENE_IMAGE_MIME_EXT: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
};
const SCENE_IMAGE_EXT_MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};
const sceneUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, SCENES_DIR),
    filename: (_req, file, cb) => {
      const ext = SCENE_IMAGE_MIME_EXT[file.mimetype] || '.png';
      cb(null, `${crypto.randomUUID()}${ext}`);
    },
  }),
  limits: { fileSize: 15 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (!SCENE_IMAGE_MIME_EXT[file.mimetype]) {
      cb(new Error('Tipo de imagem não permitido. Use PNG, JPG ou WebP.'));
      return;
    }
    cb(null, true);
  },
});

function sceneSingleUpload(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  sceneUpload.single('background')(req, res, (err: unknown) => {
    if (err) {
      const isSize =
        err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE';
      res.status(isSize ? 413 : 400).json({
        error: isSize
          ? 'Imagem muito grande (máximo 15 MB).'
          : err instanceof Error
            ? err.message
            : 'Falha no upload da imagem.',
      });
      return;
    }
    next();
  });
}

type SceneWithTokens = Prisma.TacticalSceneGetPayload<{
  include: { tokens: true };
}>;
type SceneTokenRow = SceneWithTokens['tokens'][number];

const TABLE_MAX_STRESS = 6;

interface LinkedCharacterSummary {
  id: string;
  name: string;
  isNpc: boolean;
  hpCurrent: number;
  hpMax: number;
  stressCurrent: number;
  stressMax: number;
}

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  const base = Number.isFinite(n) ? Math.round(n) : fallback;
  return Math.min(max, Math.max(min, base));
}

/** Resumo seguro de vitais a partir do snapshot de CampaignCharacter. */
function summaryFromCampaignCharacter(cc: {
  id: string;
  firstName: string;
  lastName: string;
  isNpc: boolean;
  portraitUrl?: string;
  snapshotJson: Prisma.JsonValue;
}): LinkedCharacterSummary {
  const snap =
    cc.snapshotJson && typeof cc.snapshotJson === 'object'
      ? (cc.snapshotJson as Record<string, unknown>)
      : {};
  const identity =
    snap.identity && typeof snap.identity === 'object'
      ? (snap.identity as Record<string, unknown>)
      : {};
  const attributes =
    snap.attributes && typeof snap.attributes === 'object'
      ? (snap.attributes as Record<string, unknown>)
      : {};
  const current =
    snap.current && typeof snap.current === 'object'
      ? (snap.current as Record<string, unknown>)
      : {};
  const FOR = Number.isFinite(Number(attributes.FOR)) ? Number(attributes.FOR) : 3;
  const AGI = Number.isFinite(Number(attributes.AGI)) ? Number(attributes.AGI) : 3;
  const hpMax = Math.max(1, Math.ceil((FOR + AGI) / 2) + 1);
  const stressMax = TABLE_MAX_STRESS;
  const fullName = [identity.firstName, identity.lastName]
    .filter((part) => typeof part === 'string' && part.trim())
    .join(' ')
    .trim();
  return {
    id: cc.id,
    name: fullName || campaignCharacterFullName(cc),
    isNpc: cc.isNpc,
    hpCurrent: clampInt(current.health, hpMax, 0, hpMax),
    hpMax,
    stressCurrent: clampInt(current.stress, 0, 0, stressMax),
    stressMax,
  };
}

/** Resumo seguro para tokens ligados apenas ao Character do catalogo. */
function summaryFromCharacter(ch: {
  id: string;
  firstName: string;
  lastName: string;
  maxHealth: number;
  currentHealth: number;
  currentStress: number;
}): LinkedCharacterSummary {
  const hpMax = Math.max(1, ch.maxHealth);
  const stressMax = TABLE_MAX_STRESS;
  return {
    id: ch.id,
    name: [ch.firstName, ch.lastName].filter(Boolean).join(' ').trim() || 'Investigador',
    isNpc: false,
    hpCurrent: clampInt(ch.currentHealth, hpMax, 0, hpMax),
    hpMax,
    stressCurrent: clampInt(ch.currentStress, 0, 0, stressMax),
    stressMax,
  };
}

async function loadLinkedCharacterMap(
  tokens: Array<{ campaignCharacterId: string | null; characterId: string | null }>
): Promise<Map<string, LinkedCharacterSummary>> {
  const ccIds = Array.from(
    new Set(tokens.map((t) => t.campaignCharacterId).filter((v): v is string => Boolean(v)))
  );
  const charIds = Array.from(
    new Set(tokens.map((t) => t.characterId).filter((v): v is string => Boolean(v)))
  );
  const [ccs, chars] = await Promise.all([
    ccIds.length
      ? prisma.campaignCharacter.findMany({
          where: { id: { in: ccIds } },
          select: {
            id: true,
            sourceCharacterId: true,
            firstName: true,
            lastName: true,
            isNpc: true,
            portraitUrl: true,
            snapshotJson: true,
          },
        })
      : Promise.resolve([]),
    charIds.length
      ? prisma.character.findMany({
          where: { id: { in: charIds } },
          select: {
            id: true,
            firstName: true,
            lastName: true,
            maxHealth: true,
            currentHealth: true,
            currentStress: true,
          },
        })
      : Promise.resolve([]),
  ]);
  const linkedSourceIds = Array.from(
    new Set(
      ccs
        .filter((cc) => !cc.isNpc && cc.sourceCharacterId)
        .map((cc) => cc.sourceCharacterId as string)
    )
  );
  const linkedSources = linkedSourceIds.length
    ? await prisma.character.findMany({
        where: { id: { in: linkedSourceIds } },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          maxHealth: true,
          currentHealth: true,
          currentStress: true,
        },
      })
    : [];
  const linkedSourceMap = new Map(linkedSources.map((ch) => [ch.id, ch]));
  const map = new Map<string, LinkedCharacterSummary>();
  for (const cc of ccs) {
    const source =
      !cc.isNpc && cc.sourceCharacterId
        ? linkedSourceMap.get(cc.sourceCharacterId)
        : undefined;
    map.set(cc.id, source ? summaryFromCharacter(source) : summaryFromCampaignCharacter(cc));
  }
  for (const ch of chars) {
    if (!map.has(ch.id)) map.set(ch.id, summaryFromCharacter(ch));
  }
  return map;
}

function linkedForToken(
  token: { campaignCharacterId: string | null; characterId: string | null },
  map: Map<string, LinkedCharacterSummary>
): LinkedCharacterSummary | null {
  if (token.campaignCharacterId) {
    const found = map.get(token.campaignCharacterId);
    if (found) return found;
  }
  if (token.characterId) return map.get(token.characterId) ?? null;
  return null;
}

function formatSceneToken(
  t: SceneTokenRow,
  linkedCharacter?: LinkedCharacterSummary | null
) {
  return {
    id: t.id,
    sceneId: t.sceneId,
    characterId: t.characterId,
    campaignCharacterId: t.campaignCharacterId,
    kind: t.kind,
    label: t.label,
    imageUrl: t.imageUrl,
    x: t.x,
    y: t.y,
    rotation: t.rotation,
    size: t.size,
    isHidden: t.isHidden,
    isLocked: t.isLocked,
    showVitalsToPlayers: t.showVitalsToPlayers,
    linkedCharacter: linkedCharacter ?? null,
    sortOrder: t.sortOrder,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  };
}

async function formatScene(
  scene: SceneWithTokens,
  options?: {
    activeSceneId?: string | null;
    hideHiddenTokens?: boolean;
    isMaster?: boolean;
    tokenCount?: number;
  }
) {
  const isMaster = options?.isMaster ?? !options?.hideHiddenTokens;
  const tokens = options?.hideHiddenTokens
    ? scene.tokens.filter((t) => !t.isHidden)
    : scene.tokens;
  const linkedMap = await loadLinkedCharacterMap(tokens);
  const sortedTokens = tokens
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.getTime() - b.createdAt.getTime());
  return {
    id: scene.id,
    campaignId: scene.campaignId,
    title: scene.title,
    groupName: scene.groupName,
    sortOrder: scene.sortOrder,
    backgroundUrl: scene.backgroundUrl,
    backgroundWidth: scene.backgroundWidth,
    backgroundHeight: scene.backgroundHeight,
    backgroundName: scene.backgroundName,
    thumbnailUrl: scene.thumbnailUrl || scene.backgroundUrl,
    gridSize: scene.gridSize,
    gridColor: scene.gridColor,
    gridOpacity: scene.gridOpacity,
    gridSnap: scene.gridSnap,
    gridVisible: scene.gridVisible,
    gridMetersPerCell: scene.gridMetersPerCell,
    fogData: scene.fogData,
    startsWithFullFog: scene.startsWithFullFog,
    drawingsData: scene.drawingsData,
    textsData: scene.textsData,
    defaultMusicMode: scene.defaultMusicMode,
    defaultTrackId: scene.defaultTrackId,
    isActive:
      options?.activeSceneId !== undefined
        ? options.activeSceneId === scene.id
        : undefined,
    tokenCount: options?.tokenCount ?? scene.tokens.length,
    tokens: sortedTokens.map((t) => {
      const linked = linkedForToken(t, linkedMap);
      // Jogadores nunca recebem numeros exatos quando o Mestre ocultou os vitais.
      const hideVitals = !isMaster && !t.showVitalsToPlayers;
      return formatSceneToken(t, hideVitals ? null : linked);
    }),
    createdAt: scene.createdAt.toISOString(),
    updatedAt: scene.updatedAt.toISOString(),
  };
}

/** Emite vitais atualizados e avisa a cena ativa se houver token vinculado. */
async function emitVitalsForCampaignCharacter(
  campaignId: string,
  characterId: string,
  sourceCharacterId: string | null,
  vitals: { hpCurrent: number; hpMax: number; stressCurrent: number; stressMax: number }
) {
  const payload = { characterId, ...vitals };
  broadcastCampaignEvent(campaignId, 'tokens:vitals-updated', payload);
  if (sourceCharacterId && sourceCharacterId !== characterId) {
    broadcastCampaignEvent(campaignId, 'tokens:vitals-updated', {
      characterId: sourceCharacterId,
      ...vitals,
    });
  }
  const campaign = await prisma.campaign.findUnique({
    where: { id: campaignId },
    select: { activeSceneId: true },
  });
  if (!campaign?.activeSceneId) return;
  const linkedCount = await prisma.sceneToken.count({
    where: {
      sceneId: campaign.activeSceneId,
      OR: [
        { campaignCharacterId: characterId },
        ...(sourceCharacterId ? [{ characterId: sourceCharacterId }] : []),
      ],
    },
  });
  if (linkedCount > 0) {
    broadcastCampaignEvent(campaignId, 'scene_updated', {
      sceneId: campaign.activeSceneId,
    });
  }
}

function sceneFogFromLegacy(state: Record<string, unknown>, startsWithFullFog: boolean) {
  const fog = state.fog;
  if (fog && typeof fog === 'object') return fog as Prisma.InputJsonValue;
  return {
    baseState: startsWithFullFog ? 'covered' : 'clear',
    brushMode: 'hide',
    brushRadius: 72,
    strokes: [],
  } as Prisma.InputJsonValue;
}

/**
 * Garante que a campanha tenha ao menos uma cena e uma cena ativa.
 * Se ainda não houver cenas, converte o mapa legado (TacticalMapState) em
 * "Cena 01 — Principal" sem perder fundo, grid, fog, desenhos, textos e tokens.
 */
async function ensureCampaignScenes(campaignId: string): Promise<string | null> {
  const campaign = await prisma.campaign.findUnique({
    where: { id: campaignId },
    select: {
      id: true,
      activeSceneId: true,
      tacticalMap: true,
      scenes: {
        select: { id: true },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      },
    },
  });
  if (!campaign) return null;

  if (campaign.scenes.length === 0) {
    const raw = (campaign.tacticalMap?.stateJson ?? DEFAULT_TACTICAL_MAP_JSON) as Record<
      string,
      unknown
    >;
    const state: Record<string, unknown> = raw && typeof raw === 'object' ? raw : {};
    const bg = (state.background ?? null) as
      | { imageUrl?: string; fileName?: string; width?: number; height?: number }
      | null;
    const grid = (state.grid ?? {}) as Record<string, unknown>;
    const fog = sceneFogFromLegacy(state, false);
    const rawTokens = Array.isArray(state.tokens) ? state.tokens : [];
    const created = await prisma.tacticalScene.create({
      data: {
        campaignId,
        title: 'Cena 01 — Principal',
        groupName: 'Ato I',
        sortOrder: 0,
        backgroundUrl: bg?.imageUrl ?? null,
        backgroundWidth: typeof bg?.width === 'number' ? Math.round(bg.width) : null,
        backgroundHeight: typeof bg?.height === 'number' ? Math.round(bg.height) : null,
        backgroundName: bg?.fileName ?? null,
        gridSize: typeof grid.cellSize === 'number' ? grid.cellSize : 64,
        gridColor: typeof grid.color === 'string' ? grid.color : 'light',
        gridOpacity: typeof grid.opacity === 'number' ? grid.opacity : 0.35,
        gridSnap: typeof grid.snapToGrid === 'boolean' ? grid.snapToGrid : true,
        gridVisible: typeof grid.visible === 'boolean' ? grid.visible : true,
        gridMetersPerCell:
          typeof grid.metersPerCell === 'number' ? grid.metersPerCell : 1.5,
        fogData: fog,
        startsWithFullFog: false,
        drawingsData: {
          strokes: Array.isArray(state.freehandStrokes) ? state.freehandStrokes : [],
          config: state.drawConfig ?? null,
        } as Prisma.InputJsonValue,
        textsData: {
          annotations: Array.isArray(state.textAnnotations) ? state.textAnnotations : [],
          config: state.textToolConfig ?? null,
        } as Prisma.InputJsonValue,
        tokens: {
          create: rawTokens
            .filter((t): t is Record<string, unknown> => Boolean(t) && typeof t === 'object')
            .map((t, index) => ({
              kind: 'NPC' as SceneTokenKind,
              label: String(t.name ?? t.label ?? `Token ${index + 1}`),
              imageUrl: typeof t.imageUrl === 'string' && t.imageUrl ? t.imageUrl : null,
              x: typeof t.x === 'number' ? t.x : 0,
              y: typeof t.y === 'number' ? t.y : 0,
              rotation: typeof t.rotation === 'number' ? t.rotation : 0,
              size: typeof t.sizeInCells === 'number' ? t.sizeInCells : 1,
              isHidden: Boolean(t.isHidden),
              isLocked: Boolean(t.isLocked),
              sortOrder: index,
            })),
        },
      },
      include: { tokens: true },
    });
    await prisma.campaign.update({
      where: { id: campaignId },
      data: { activeSceneId: created.id },
    });
    return created.id;
  }

  const activeOk = campaign.scenes.some((s) => s.id === campaign.activeSceneId);
  if (!activeOk) {
    const fallback = campaign.scenes[0].id;
    await prisma.campaign.update({
      where: { id: campaignId },
      data: { activeSceneId: fallback },
    });
    return fallback;
  }
  return campaign.activeSceneId;
}

const SCENE_MUSIC_MODES = new Set<string>(['KEEP', 'DEFAULT', 'TRACK', 'NONE']);
const SCENE_TOKEN_KINDS = new Set<string>(['PLAYER', 'NPC', 'OBJECT']);

async function applySceneMusicToTable(scene: {
  defaultMusicMode: SceneMusicMode;
  defaultTrackId: string | null;
}) {
  if (scene.defaultMusicMode === SceneMusicMode.KEEP) return;
  let activeMode: ActiveMusicMode = ActiveMusicMode.DEFAULT;
  let activeTrackId: string | null = null;
  if (scene.defaultMusicMode === SceneMusicMode.NONE) {
    activeMode = ActiveMusicMode.NONE;
  } else if (
    scene.defaultMusicMode === SceneMusicMode.TRACK &&
    scene.defaultTrackId
  ) {
    const track = await prisma.musicTrack.findUnique({
      where: { id: scene.defaultTrackId },
    });
    if (track) {
      activeMode = ActiveMusicMode.TRACK;
      activeTrackId = track.id;
    }
  }
  await prisma.systemAudioState.upsert({
    where: { id: 'global' },
    create: { id: 'global', activeMode, activeTrackId },
    update: { activeMode, activeTrackId },
  });
}

async function touchSceneUpdatedAt(sceneId: string) {
  await prisma.tacticalScene
    .update({ where: { id: sceneId }, data: { updatedAt: new Date() } })
    .catch(() => undefined);
}

async function broadcastSceneUpdated(sceneId: string) {
  const scene = await prisma.tacticalScene.findUnique({
    where: { id: sceneId },
    select: { id: true, campaignId: true },
  });
  if (!scene) return;
  const campaign = await prisma.campaign.findUnique({
    where: { id: scene.campaignId },
    select: { activeSceneId: true },
  });
  if (campaign?.activeSceneId === scene.id) {
    broadcastCampaignEvent(scene.campaignId, 'scene_updated', {
      sceneId: scene.id,
    });
  }
}

// Serve imagens de cena (bucket privado em R2: exige Mestre ou cena ativa).
app.get('/api/scene-assets/:fileName', async (req, res) => {
  const fileName = path.basename(String(req.params.fileName || ''));
  if (!fileName) {
    res.status(404).json({ error: 'Imagem não encontrada.' });
    return;
  }
  if (STORAGE_DRIVER === 'r2') {
    try {
      const scene = await prisma.tacticalScene.findFirst({
        where: { backgroundUrl: { contains: fileName } },
        select: {
          id: true,
          campaign: { select: { activeSceneId: true } },
        },
      });
      if (!scene) {
        res.status(404).json({ error: 'Imagem não encontrada.' });
        return;
      }
      const isActiveScene = scene.campaign.activeSceneId === scene.id;
      if (!isAdminRequest(req) && !isActiveScene) {
        res.status(403).json({ error: 'Mapa não disponível para jogadores.' });
        return;
      }
      const signedUrl = await getPrivateSignedUrl('scene', fileName, 900);
      if (!signedUrl) {
        res.status(404).json({ error: 'Imagem não encontrada.' });
        return;
      }
      res.redirect(302, signedUrl);
      return;
    } catch (error) {
      console.error('Erro ao servir imagem de cena:', error);
      res.status(500).json({ error: 'Falha ao abrir a imagem.' });
      return;
    }
  }
  const absPath = path.join(SCENES_DIR, fileName);
  if (!fs.existsSync(absPath)) {
    res.status(404).json({ error: 'Imagem não encontrada.' });
    return;
  }
  const mime = SCENE_IMAGE_EXT_MIME[path.extname(absPath).toLowerCase()];
  if (!mime) {
    res.status(404).json({ error: 'Imagem não encontrada.' });
    return;
  }
  res.setHeader('Content-Type', mime);
  res.sendFile(absPath, (err) => {
    if (err && !res.headersSent) res.status(404).end();
  });
});

// Lista todas as cenas da campanha (Mestre).
app.get('/api/campaigns/:id/scenes', requireMaster, async (req, res) => {
  try {
    const campaignId = String(req.params.id);
    const exists = await prisma.campaign.findUnique({
      where: { id: campaignId },
      select: { id: true },
    });
    if (!exists) {
      res.status(404).json({ error: 'Campanha não encontrada.' });
      return;
    }
    const activeSceneId = await ensureCampaignScenes(campaignId);
    const scenes = await prisma.tacticalScene.findMany({
      where: { campaignId },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      include: { tokens: true },
    });
    const formattedScenes = await Promise.all(
      scenes.map(async (s) => {
        const formatted = await formatScene(s, { activeSceneId });
        return { ...formatted, tokens: undefined, tokenCount: s.tokens.length };
      })
    );
    res.json({ activeSceneId, scenes: formattedScenes });
  } catch (error) {
    console.error('Erro ao listar cenas:', error);
    res.status(500).json({ error: 'Falha ao listar cenas.' });
  }
});

// Cria uma cena (aceita upload opcional de imagem no campo `background`).
app.post(
  '/api/campaigns/:id/scenes',
  requireMaster,
  sceneSingleUpload,
  async (req, res) => {
    try {
      const campaignId = String(req.params.id);
      const campaign = await prisma.campaign.findUnique({
        where: { id: campaignId },
        select: { id: true, activeSceneId: true, _count: { select: { scenes: true } } },
      });
      if (!campaign) {
        res.status(404).json({ error: 'Campanha não encontrada.' });
        return;
      }
      const body = req.body ?? {};
      const file = req.file;
      const maxSort = await prisma.tacticalScene.aggregate({
        where: { campaignId },
        _max: { sortOrder: true },
      });
      const sortOrder =
        typeof body.sortOrder === 'number' && Number.isFinite(body.sortOrder)
          ? Math.round(body.sortOrder)
          : (maxSort._max.sortOrder ?? -1) + 1;
      const title =
        String(body.title ?? '').trim() ||
        `Cena ${String(campaign._count.scenes + 1).padStart(2, '0')}`;
      const startsWithFullFog =
        body.startsWithFullFog === true || body.startsWithFullFog === 'true';
      const parseNumber = (value: unknown, fallback: number) => {
        const n = typeof value === 'number' ? value : Number(value);
        return Number.isFinite(n) ? n : fallback;
      };
      const parseBool = (value: unknown, fallback: boolean) => {
        if (typeof value === 'boolean') return value;
        if (value === 'true') return true;
        if (value === 'false') return false;
        return fallback;
      };
      const musicMode = SCENE_MUSIC_MODES.has(String(body.defaultMusicMode))
        ? (String(body.defaultMusicMode) as SceneMusicMode)
        : SceneMusicMode.KEEP;
      const defaultTrackId =
        musicMode === SceneMusicMode.TRACK && body.defaultTrackId
          ? String(body.defaultTrackId)
          : null;
      const grid = (body.grid && typeof body.grid === 'object' ? body.grid : {}) as Record<
        string,
        unknown
      >;
      const bgFromBridge = body.backgroundUrl ? String(body.backgroundUrl) : null;
      const storedBgPath = file
        ? await persistPrivateUpload('scene', file)
        : null;
      const backgroundUrl = storedBgPath
        ? `/api/scene-assets/${path.basename(storedBgPath)}`
        : bgFromBridge;

      const created = await prisma.tacticalScene.create({
        data: {
          campaignId,
          title,
          groupName: body.groupName ? String(body.groupName).trim() || null : null,
          sortOrder,
          backgroundUrl,
          backgroundWidth: body.backgroundWidth != null ? Math.round(parseNumber(body.backgroundWidth, 0)) || null : null,
          backgroundHeight: body.backgroundHeight != null ? Math.round(parseNumber(body.backgroundHeight, 0)) || null : null,
          backgroundName: body.backgroundName ? String(body.backgroundName) : null,
          thumbnailUrl: body.thumbnailUrl ? String(body.thumbnailUrl) : null,
          gridSize: Math.max(16, Math.round(parseNumber(body.gridSize ?? grid.cellSize, 64))),
          gridColor: String(body.gridColor ?? grid.color ?? 'light') === 'dark' ? 'dark' : 'light',
          gridOpacity: Math.min(1, Math.max(0, parseNumber(body.gridOpacity ?? grid.opacity, 0.35))),
          gridSnap: parseBool(body.gridSnap ?? grid.snapToGrid, true),
          gridVisible: parseBool(body.gridVisible ?? grid.visible, true),
          gridMetersPerCell: Math.max(0.1, parseNumber(body.gridMetersPerCell ?? grid.metersPerCell, 1.5)),
          startsWithFullFog,
          fogData: (body.fogData ?? {
            baseState: startsWithFullFog ? 'covered' : 'clear',
            brushMode: 'hide',
            brushRadius: 72,
            strokes: [],
          }) as Prisma.InputJsonValue,
          drawingsData: (body.drawingsData ?? { strokes: [], config: null }) as Prisma.InputJsonValue,
          textsData: (body.textsData ?? { annotations: [], config: null }) as Prisma.InputJsonValue,
          defaultMusicMode: musicMode,
          defaultTrackId,
        },
        include: { tokens: true },
      });

      let activeSceneId = campaign.activeSceneId;
      if (!activeSceneId) {
        activeSceneId = created.id;
        await prisma.campaign.update({
          where: { id: campaignId },
          data: { activeSceneId },
        });
      }

      res.status(201).json(await formatScene(created, { activeSceneId }));
    } catch (error) {
      console.error('Erro ao criar cena:', error);
      res.status(500).json({ error: 'Falha ao criar cena.' });
    }
  }
);

// Cena ativa (Jogador e Mestre). Tokens ocultos só saem com cookie de Mestre.
app.get('/api/campaigns/:id/scenes/active', async (req, res) => {
  try {
    const campaignId = String(req.params.id);
    const access = await resolveCampaignAccess(campaignId, req);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    const activeSceneId = await ensureCampaignScenes(campaignId);
    if (!activeSceneId) {
      res.status(404).json({ error: 'Nenhuma cena disponível.' });
      return;
    }
    const scene = await prisma.tacticalScene.findUnique({
      where: { id: activeSceneId },
    });
    if (!scene) {
      res.status(404).json({ error: 'Cena ativa não encontrada.' });
      return;
    }
    const isMaster =
      access.gmOk || access.member?.role === CampaignRole.MASTER;
    // Filtro de tokens ocultos no where do Prisma para jogadores.
    const tokens = await prisma.sceneToken.findMany({
      where: { sceneId: activeSceneId, ...(isMaster ? {} : { isHidden: false }) },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
    res.json(
      await formatScene(
        { ...scene, tokens },
        {
          activeSceneId,
          hideHiddenTokens: !isMaster,
          isMaster,
        }
      )
    );
  } catch (error) {
    console.error('Erro ao carregar cena ativa:', error);
    res.status(500).json({ error: 'Falha ao carregar cena ativa.' });
  }
});

// Cena completa para edição em bastidores (Mestre).
app.get('/api/scenes/:sceneId', requireMaster, async (req, res) => {
  try {
    const scene = await prisma.tacticalScene.findUnique({
      where: { id: String(req.params.sceneId) },
      include: { tokens: true },
    });
    if (!scene) {
      res.status(404).json({ error: 'Cena não encontrada.' });
      return;
    }
    const campaign = await prisma.campaign.findUnique({
      where: { id: scene.campaignId },
      select: { activeSceneId: true },
    });
    res.json(await formatScene(scene, { activeSceneId: campaign?.activeSceneId ?? null }));
  } catch (error) {
    console.error('Erro ao carregar cena:', error);
    res.status(500).json({ error: 'Falha ao carregar cena.' });
  }
});

// Edita metadados/mapa/fog/desenhos/textos/grid/música da cena (Mestre).
app.patch('/api/scenes/:sceneId', requireMaster, async (req, res) => {
  try {
    const sceneId = String(req.params.sceneId);
    const existing = await prisma.tacticalScene.findUnique({ where: { id: sceneId } });
    if (!existing) {
      res.status(404).json({ error: 'Cena não encontrada.' });
      return;
    }
    const body = req.body ?? {};
    const data: Prisma.TacticalSceneUpdateInput = {};
    if (typeof body.title === 'string') {
      const title = body.title.trim();
      if (title) data.title = title;
    }
    if (body.groupName !== undefined) {
      data.groupName = body.groupName ? String(body.groupName).trim() || null : null;
    }
    if (body.sortOrder !== undefined && Number.isFinite(Number(body.sortOrder))) {
      data.sortOrder = Math.round(Number(body.sortOrder));
    }
    if (body.backgroundUrl !== undefined) {
      data.backgroundUrl = body.backgroundUrl ? String(body.backgroundUrl) : null;
    }
    if (body.backgroundWidth !== undefined) {
      const n = Number(body.backgroundWidth);
      data.backgroundWidth = Number.isFinite(n) && n > 0 ? Math.round(n) : null;
    }
    if (body.backgroundHeight !== undefined) {
      const n = Number(body.backgroundHeight);
      data.backgroundHeight = Number.isFinite(n) && n > 0 ? Math.round(n) : null;
    }
    if (body.backgroundName !== undefined) {
      data.backgroundName = body.backgroundName ? String(body.backgroundName) : null;
    }
    if (body.thumbnailUrl !== undefined) {
      data.thumbnailUrl = body.thumbnailUrl ? String(body.thumbnailUrl) : null;
    }
    if (body.gridSize !== undefined && Number.isFinite(Number(body.gridSize))) {
      data.gridSize = Math.max(16, Math.round(Number(body.gridSize)));
    }
    if (body.gridColor !== undefined) {
      data.gridColor = String(body.gridColor) === 'dark' ? 'dark' : 'light';
    }
    if (body.gridOpacity !== undefined && Number.isFinite(Number(body.gridOpacity))) {
      data.gridOpacity = Math.min(1, Math.max(0, Number(body.gridOpacity)));
    }
    if (body.gridSnap !== undefined) data.gridSnap = Boolean(body.gridSnap);
    if (body.gridVisible !== undefined) data.gridVisible = Boolean(body.gridVisible);
    if (body.gridMetersPerCell !== undefined && Number.isFinite(Number(body.gridMetersPerCell))) {
      data.gridMetersPerCell = Math.max(0.1, Number(body.gridMetersPerCell));
    }
    if (body.fogData !== undefined) {
      data.fogData = body.fogData as Prisma.InputJsonValue;
    }
    if (body.startsWithFullFog !== undefined) {
      data.startsWithFullFog = Boolean(body.startsWithFullFog);
    }
    if (body.drawingsData !== undefined) {
      data.drawingsData = body.drawingsData as Prisma.InputJsonValue;
    }
    if (body.textsData !== undefined) {
      data.textsData = body.textsData as Prisma.InputJsonValue;
    }
    if (body.defaultMusicMode !== undefined) {
      const mode = String(body.defaultMusicMode);
      if (!SCENE_MUSIC_MODES.has(mode)) {
        res.status(400).json({ error: 'Modo de música inválido.' });
        return;
      }
      data.defaultMusicMode = mode as SceneMusicMode;
    }
    if (body.defaultTrackId !== undefined) {
      if (body.defaultTrackId) {
        const track = await prisma.musicTrack.findUnique({
          where: { id: String(body.defaultTrackId) },
          select: { id: true },
        });
        data.defaultTrack = track ? { connect: { id: track.id } } : { disconnect: true };
      } else {
        data.defaultTrack = { disconnect: true };
      }
    }
    const updated = await prisma.tacticalScene.update({
      where: { id: sceneId },
      data,
      include: { tokens: true },
    });
    const campaign = await prisma.campaign.findUnique({
      where: { id: existing.campaignId },
      select: { activeSceneId: true },
    });
    if (campaign?.activeSceneId === updated.id) {
      broadcastCampaignEvent(existing.campaignId, 'scene_updated', {
        sceneId: updated.id,
      });
    }
    res.json(await formatScene(updated, { activeSceneId: campaign?.activeSceneId ?? null }));
  } catch (error) {
    console.error('Erro ao editar cena:', error);
    res.status(500).json({ error: 'Falha ao editar cena.' });
  }
});

// Duplica a cena inteira (mapa, grid, fog, desenhos, textos, música e tokens).
app.post('/api/scenes/:sceneId/duplicate', requireMaster, async (req, res) => {
  try {
    const sceneId = String(req.params.sceneId);
    const source = await prisma.tacticalScene.findUnique({
      where: { id: sceneId },
      include: { tokens: true },
    });
    if (!source) {
      res.status(404).json({ error: 'Cena não encontrada.' });
      return;
    }
    const maxSort = await prisma.tacticalScene.aggregate({
      where: { campaignId: source.campaignId },
      _max: { sortOrder: true },
    });
    const copy = await prisma.tacticalScene.create({
      data: {
        campaignId: source.campaignId,
        title: `${source.title} (Cópia)`,
        groupName: source.groupName,
        sortOrder: (maxSort._max.sortOrder ?? source.sortOrder) + 1,
        backgroundUrl: source.backgroundUrl,
        backgroundWidth: source.backgroundWidth,
        backgroundHeight: source.backgroundHeight,
        backgroundName: source.backgroundName,
        thumbnailUrl: source.thumbnailUrl,
        gridSize: source.gridSize,
        gridColor: source.gridColor,
        gridOpacity: source.gridOpacity,
        gridSnap: source.gridSnap,
        gridVisible: source.gridVisible,
        gridMetersPerCell: source.gridMetersPerCell,
        fogData: source.fogData ? (source.fogData as Prisma.InputJsonValue) : undefined,
        startsWithFullFog: source.startsWithFullFog,
        drawingsData: source.drawingsData ? (source.drawingsData as Prisma.InputJsonValue) : undefined,
        textsData: source.textsData ? (source.textsData as Prisma.InputJsonValue) : undefined,
        defaultMusicMode: source.defaultMusicMode,
        defaultTrackId: source.defaultTrackId,
        tokens: {
          create: source.tokens.map((t, index) => ({
            characterId: t.characterId,
            campaignCharacterId: t.campaignCharacterId,
            kind: t.kind,
            label: t.label,
            imageUrl: t.imageUrl,
            x: t.x,
            y: t.y,
            rotation: t.rotation,
            size: t.size,
            isHidden: t.isHidden,
            isLocked: t.isLocked,
            showVitalsToPlayers: t.showVitalsToPlayers,
            sortOrder: index,
          })),
        },
      },
      include: { tokens: true },
    });
    const campaign = await prisma.campaign.findUnique({
      where: { id: source.campaignId },
      select: { activeSceneId: true },
    });
    res.status(201).json(await formatScene(copy, { activeSceneId: campaign?.activeSceneId ?? null }));
  } catch (error) {
    console.error('Erro ao duplicar cena:', error);
    res.status(500).json({ error: 'Falha ao duplicar cena.' });
  }
});

// Reseta o Fog of War apenas desta cena (cover = cobrir tudo, reveal = revelar tudo).
app.post('/api/scenes/:sceneId/reset-fog', requireMaster, async (req, res) => {
  try {
    const sceneId = String(req.params.sceneId);
    const existing = await prisma.tacticalScene.findUnique({ where: { id: sceneId } });
    if (!existing) {
      res.status(404).json({ error: 'Cena não encontrada.' });
      return;
    }
    const mode = String(req.body?.mode ?? req.body?.fogMode ?? 'cover');
    const cover = mode === 'cover' || mode === 'hide' || mode === 'covered';
    const fogData = {
      baseState: cover ? 'covered' : 'clear',
      brushMode: 'hide',
      brushRadius: 72,
      strokes: [],
    };
    const updated = await prisma.tacticalScene.update({
      where: { id: sceneId },
      data: { fogData: fogData as Prisma.InputJsonValue },
      include: { tokens: true },
    });
    const campaign = await prisma.campaign.findUnique({
      where: { id: existing.campaignId },
      select: { activeSceneId: true },
    });
    if (campaign?.activeSceneId === updated.id) {
      broadcastCampaignEvent(existing.campaignId, 'scene_updated', {
        sceneId: updated.id,
      });
    }
    res.json(await formatScene(updated, { activeSceneId: campaign?.activeSceneId ?? null }));
  } catch (error) {
    console.error('Erro ao resetar fog:', error);
    res.status(500).json({ error: 'Falha ao resetar Fog of War.' });
  }
});

// Exclui a cena (nunca deixa a campanha sem cena; fallback para a primeira restante).
app.delete('/api/scenes/:sceneId', requireMaster, async (req, res) => {
  try {
    const sceneId = String(req.params.sceneId);
    const scene = await prisma.tacticalScene.findUnique({ where: { id: sceneId } });
    if (!scene) {
      res.status(404).json({ error: 'Cena não encontrada.' });
      return;
    }
    const count = await prisma.tacticalScene.count({
      where: { campaignId: scene.campaignId },
    });
    if (count <= 1) {
      res.status(400).json({
        error: 'Não é possível excluir a última cena da campanha.',
      });
      return;
    }
    await prisma.tacticalScene.delete({ where: { id: sceneId } });
    const remaining = await prisma.tacticalScene.findMany({
      where: { campaignId: scene.campaignId },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      include: { tokens: true },
    });
    let activeSceneId: string;
    const campaign = await prisma.campaign.findUnique({
      where: { id: scene.campaignId },
      select: { activeSceneId: true },
    });
    const stillActive = remaining.some((s) => s.id === campaign?.activeSceneId);
    activeSceneId = stillActive ? campaign!.activeSceneId! : remaining[0].id;
    if (activeSceneId !== campaign?.activeSceneId) {
      await prisma.campaign.update({
        where: { id: scene.campaignId },
        data: { activeSceneId },
      });
      broadcastCampaignEvent(scene.campaignId, 'scene:changed', {
        campaignId: scene.campaignId,
        sceneId: activeSceneId,
        activeSceneId,
      });
    }
    res.json({ deletedId: sceneId, activeSceneId });
  } catch (error) {
    console.error('Erro ao excluir cena:', error);
    res.status(500).json({ error: 'Falha ao excluir cena.' });
  }
});

// Ativa a cena para a mesa inteira (aplica música e emite scene:changed).
app.post('/api/campaigns/:id/scenes/:sceneId/activate', requireMaster, async (req, res) => {
  try {
    const campaignId = String(req.params.id);
    const sceneId = String(req.params.sceneId);
    const scene = await prisma.tacticalScene.findFirst({
      where: { id: sceneId, campaignId },
      include: { tokens: true },
    });
    if (!scene) {
      res.status(404).json({ error: 'Cena não encontrada nesta campanha.' });
      return;
    }
    await prisma.campaign.update({
      where: { id: campaignId },
      data: { activeSceneId: sceneId },
    });
    await applySceneMusicToTable(scene);
    broadcastCampaignEvent(campaignId, 'scene:changed', {
      campaignId,
      sceneId,
      activeSceneId: sceneId,
      updatedAt: new Date().toISOString(),
    });
    res.json({
      campaignId,
      activeSceneId: sceneId,
      scene: await formatScene(scene, { activeSceneId: sceneId }),
    });
  } catch (error) {
    console.error('Erro ao ativar cena:', error);
    res.status(500).json({ error: 'Falha ao ativar cena.' });
  }
});

// Cria token na cena. NPCs recebem numeração automática (ex.: Cultista 1, 2...).
app.post('/api/scenes/:sceneId/tokens', requireMaster, async (req, res) => {
  try {
    const sceneId = String(req.params.sceneId);
    const scene = await prisma.tacticalScene.findUnique({
      where: { id: sceneId },
      include: { tokens: true },
    });
    if (!scene) {
      res.status(404).json({ error: 'Cena não encontrada.' });
      return;
    }
    const body = req.body ?? {};
    const kindRaw = String(body.kind ?? 'NPC');
    const kind = (SCENE_TOKEN_KINDS.has(kindRaw) ? kindRaw : 'NPC') as SceneTokenKind;
    let characterId: string | null = null;
    let campaignCharacterId: string | null = null;
    if (
      body.characterId !== undefined &&
      body.characterId !== null &&
      body.characterId !== ''
    ) {
      const ch = await prisma.character.findUnique({
        where: { id: String(body.characterId) },
        select: { id: true },
      });
      if (!ch) {
        res.status(400).json({ error: 'Personagem informado não existe.' });
        return;
      }
      characterId = ch.id;
    }
    if (
      body.campaignCharacterId !== undefined &&
      body.campaignCharacterId !== null &&
      body.campaignCharacterId !== ''
    ) {
      const cc = await prisma.campaignCharacter.findFirst({
        where: { id: String(body.campaignCharacterId), campaignId: scene.campaignId },
        select: { id: true, sourceCharacterId: true },
      });
      if (!cc) {
        res.status(400).json({ error: 'Personagem da campanha não encontrado.' });
        return;
      }
      campaignCharacterId = cc.id;
      if (cc.sourceCharacterId) characterId = cc.sourceCharacterId;
    }
    let label = String(body.label ?? '').trim();
    if (!label) {
      if (campaignCharacterId) {
        const cc = await prisma.campaignCharacter.findUnique({
          where: { id: campaignCharacterId },
          select: { firstName: true, lastName: true },
        });
        label = [cc?.firstName, cc?.lastName].filter(Boolean).join(' ').trim();
      }
      if (!label) label = kind === 'PLAYER' ? 'Investigador' : kind === 'OBJECT' ? 'Objeto' : 'NPC';
    }
    if (kind === SceneTokenKind.NPC) {
      const base = label.replace(/\s+\d+$/, '');
      const sameBase = scene.tokens.filter(
        (t) => t.kind === SceneTokenKind.NPC && t.label.replace(/\s+\d+$/, '') === base
      );
      label = `${base} ${sameBase.length + 1}`;
    }
    const num = (v: unknown, fallback: number) => {
      const n = typeof v === 'number' ? v : Number(v);
      return Number.isFinite(n) ? n : fallback;
    };
    const maxSort = scene.tokens.reduce((m, t) => Math.max(m, t.sortOrder), -1);
    const token = await prisma.sceneToken.create({
      data: {
        sceneId,
        characterId,
        campaignCharacterId,
        kind,
        label,
        imageUrl: body.imageUrl ? String(body.imageUrl) : null,
        x: num(body.x, 0),
        y: num(body.y, 0),
        rotation: num(body.rotation, 0),
        size: Math.max(0.25, num(body.size ?? body.sizeInCells, 1)),
        isHidden: Boolean(body.isHidden),
        isLocked: Boolean(body.isLocked),
        showVitalsToPlayers:
          body.showVitalsToPlayers === undefined
            ? true
            : Boolean(body.showVitalsToPlayers),
        sortOrder: maxSort + 1,
      },
    });
    await touchSceneUpdatedAt(sceneId);
    await broadcastSceneUpdated(sceneId);
    const linkedMap = await loadLinkedCharacterMap([token]);
    res
      .status(201)
      .json(formatSceneToken(token, linkedForToken(token, linkedMap)));
  } catch (error) {
    console.error('Erro ao criar token:', error);
    res.status(500).json({ error: 'Falha ao criar token.' });
  }
});

// "Trazer Grupo": posiciona investigadores jogáveis ausentes no centro (x, y).
app.post('/api/scenes/:sceneId/tokens/summon-party', requireMaster, async (req, res) => {
  try {
    const sceneId = String(req.params.sceneId);
    const scene = await prisma.tacticalScene.findUnique({
      where: { id: sceneId },
      include: { tokens: true },
    });
    if (!scene) {
      res.status(404).json({ error: 'Cena não encontrada.' });
      return;
    }
    const body = req.body ?? {};
    const centerX = Number.isFinite(Number(body.x)) ? Number(body.x) : 400;
    const centerY = Number.isFinite(Number(body.y)) ? Number(body.y) : 300;
    const members = await prisma.campaignMember.findMany({
      where: {
        campaignId: scene.campaignId,
        role: CampaignRole.PLAYER,
        campaignCharacterId: { not: null },
      },
      include: { campaignCharacter: true },
    });
    const existingIds = new Set(
      scene.tokens
        .map((t) => t.campaignCharacterId)
        .filter((v): v is string => Boolean(v))
    );
    const pending: Array<{
      campaignCharacterId: string;
      characterId: string | null;
      label: string;
      imageUrl: string | null;
    }> = [];
    const seen = new Set<string>();
    for (const member of members) {
      const cc = member.campaignCharacter;
      if (!cc || cc.isNpc) continue;
      if (existingIds.has(cc.id) || seen.has(cc.id)) continue;
      seen.add(cc.id);
      pending.push({
        campaignCharacterId: cc.id,
        characterId: cc.sourceCharacterId,
        label: [cc.firstName, cc.lastName].filter(Boolean).join(' ').trim() || cc.archetype,
        imageUrl: cc.portraitUrl || null,
      });
    }
    const cell = scene.gridSize || 64;
    const spacing = cell * 1.35;
    const cols = 3;
    const startX = centerX - ((Math.min(cols, Math.max(1, pending.length)) - 1) * spacing) / 2;
    let sortOrder = scene.tokens.reduce((m, t) => Math.max(m, t.sortOrder), -1);
    for (let i = 0; i < pending.length; i++) {
      const item = pending[i];
      const col = i % cols;
      const row = Math.floor(i / cols);
      await prisma.sceneToken.create({
        data: {
          sceneId,
          characterId: item.characterId,
          campaignCharacterId: item.campaignCharacterId,
          kind: SceneTokenKind.PLAYER,
          label: item.label,
          imageUrl: item.imageUrl,
          x: startX + col * spacing,
          y: centerY + row * spacing,
          rotation: 0,
          size: 1,
          sortOrder: ++sortOrder,
        },
      });
    }
    await touchSceneUpdatedAt(sceneId);
    const tokens = await prisma.sceneToken.findMany({
      where: { sceneId },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
    await broadcastSceneUpdated(sceneId);
    const linkedMap = await loadLinkedCharacterMap(tokens);
    res.json({
      added: pending.length,
      tokens: tokens.map((t) => formatSceneToken(t, linkedForToken(t, linkedMap))),
    });
  } catch (error) {
    console.error('Erro ao trazer grupo:', error);
    res.status(500).json({ error: 'Falha ao trazer o grupo para a cena.' });
  }
});

// Atualiza token (posição, rotação, tamanho, rótulo, oculto, travado).
app.patch('/api/scenes/:sceneId/tokens/:tokenId', requireMaster, async (req, res) => {
  try {
    const sceneId = String(req.params.sceneId);
    const tokenId = String(req.params.tokenId);
    const existing = await prisma.sceneToken.findFirst({
      where: { id: tokenId, sceneId },
    });
    if (!existing) {
      res.status(404).json({ error: 'Token não encontrado.' });
      return;
    }
    const body = req.body ?? {};
    const num = (v: unknown, fallback: number) => {
      const n = typeof v === 'number' ? v : Number(v);
      return Number.isFinite(n) ? n : fallback;
    };
    const scene = await prisma.tacticalScene.findUnique({
      where: { id: sceneId },
      select: { campaignId: true },
    });
    const data: Prisma.SceneTokenUncheckedUpdateInput = {};
    if (body.x !== undefined) data.x = num(body.x, existing.x);
    if (body.y !== undefined) data.y = num(body.y, existing.y);
    if (body.rotation !== undefined) data.rotation = num(body.rotation, existing.rotation);
    if (body.size !== undefined || body.sizeInCells !== undefined) {
      data.size = Math.max(0.25, num(body.size ?? body.sizeInCells, existing.size));
    }
    if (body.label !== undefined) {
      const label = String(body.label).trim();
      if (label) data.label = label;
    }
    if (body.imageUrl !== undefined) data.imageUrl = body.imageUrl ? String(body.imageUrl) : null;
    if (body.kind !== undefined && SCENE_TOKEN_KINDS.has(String(body.kind))) {
      data.kind = String(body.kind) as SceneTokenKind;
    }
    if (body.isHidden !== undefined) data.isHidden = Boolean(body.isHidden);
    if (body.isLocked !== undefined) data.isLocked = Boolean(body.isLocked);
    if (body.showVitalsToPlayers !== undefined) {
      data.showVitalsToPlayers = Boolean(body.showVitalsToPlayers);
    }
    if (body.characterId !== undefined) {
      if (body.characterId === null || body.characterId === '') {
        data.characterId = null;
      } else {
        const ch = await prisma.character.findUnique({
          where: { id: String(body.characterId) },
          select: { id: true },
        });
        if (!ch) {
          res.status(400).json({ error: 'Personagem informado não existe.' });
          return;
        }
        data.characterId = ch.id;
      }
    }
    if (body.campaignCharacterId !== undefined) {
      if (body.campaignCharacterId === null || body.campaignCharacterId === '') {
        data.campaignCharacterId = null;
      } else {
        const cc = await prisma.campaignCharacter.findFirst({
          where: {
            id: String(body.campaignCharacterId),
            campaignId: scene?.campaignId ?? '__none__',
          },
          select: { id: true, sourceCharacterId: true },
        });
        if (!cc) {
          res.status(400).json({ error: 'Personagem da campanha não encontrado.' });
          return;
        }
        data.campaignCharacterId = cc.id;
        if (body.characterId === undefined) {
          data.characterId = cc.sourceCharacterId;
        }
      }
    }
    if (body.sortOrder !== undefined) data.sortOrder = Math.round(num(body.sortOrder, existing.sortOrder));
    const token = await prisma.sceneToken.update({ where: { id: tokenId }, data });
    await touchSceneUpdatedAt(sceneId);
    await broadcastSceneUpdated(sceneId);
    const linkedMap = await loadLinkedCharacterMap([token]);
    res.json(formatSceneToken(token, linkedForToken(token, linkedMap)));
  } catch (error) {
    console.error('Erro ao atualizar token:', error);
    res.status(500).json({ error: 'Falha ao atualizar token.' });
  }
});

// Aviso leve vindo da Ficha de Mesa (Cloudflare Worker 24/7): reemite os vitais
// dos tokens vinculados sem precisar de F5. Aceita id de CampaignCharacter ou
// id do Character do catalogo.
app.post(
  '/api/campaigns/:id/tokens/sync-character/:characterId',
  async (req, res) => {
    try {
      const campaignId = String(req.params.id);
      const characterId = String(req.params.characterId);
      const access = await resolveCampaignAccess(campaignId, req);
      if (!access.ok) {
        res.status(access.status).json({ error: access.error });
        return;
      }
      const isMaster =
        access.gmOk || access.member?.role === CampaignRole.MASTER;
      if (!isMaster) {
        res.status(403).json({ error: 'Acesso restrito ao Mestre.' });
        return;
      }
      const ccs = await prisma.campaignCharacter.findMany({
        where: {
          campaignId,
          OR: [{ id: characterId }, { sourceCharacterId: characterId }],
        },
      });
      let synced = 0;
      for (const cc of ccs) {
        let summary = summaryFromCampaignCharacter(cc);
        if (!cc.isNpc && cc.sourceCharacterId) {
          const source = await prisma.character.findUnique({
            where: { id: cc.sourceCharacterId },
            select: {
              id: true,
              firstName: true,
              lastName: true,
              maxHealth: true,
              currentHealth: true,
              currentStress: true,
            },
          });
          if (source) summary = summaryFromCharacter(source);
        }
        await emitVitalsForCampaignCharacter(
          campaignId,
          cc.id,
          cc.sourceCharacterId,
          {
            hpCurrent: summary.hpCurrent,
            hpMax: summary.hpMax,
            stressCurrent: summary.stressCurrent,
            stressMax: summary.stressMax,
          }
        );
        synced += 1;
      }
      const ch = await prisma.character.findUnique({
        where: { id: characterId },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          maxHealth: true,
          currentHealth: true,
          currentStress: true,
        },
      });
      if (ch) {
        const summary = summaryFromCharacter(ch);
        broadcastCampaignEvent(campaignId, 'tokens:vitals-updated', {
          characterId: ch.id,
          hpCurrent: summary.hpCurrent,
          hpMax: summary.hpMax,
          stressCurrent: summary.stressCurrent,
          stressMax: summary.stressMax,
        });
        const campaign = await prisma.campaign.findUnique({
          where: { id: campaignId },
          select: { activeSceneId: true },
        });
        if (campaign?.activeSceneId) {
          const linkedCount = await prisma.sceneToken.count({
            where: { sceneId: campaign.activeSceneId, characterId: ch.id },
          });
          if (linkedCount > 0) {
            broadcastCampaignEvent(campaignId, 'scene_updated', {
              sceneId: campaign.activeSceneId,
            });
          }
        }
        synced += 1;
      }
      if (synced === 0) {
        res.status(404).json({ error: 'Personagem não encontrado nesta campanha.' });
        return;
      }
      res.json({ ok: true, synced });
    } catch (error) {
      console.error('Erro ao sincronizar vitais do personagem:', error);
      res.status(500).json({ error: 'Falha ao sincronizar vitais dos tokens.' });
    }
  }
);

// Remove apenas o token da cena (nunca apaga a ficha do Character).
app.delete('/api/scenes/:sceneId/tokens/:tokenId', requireMaster, async (req, res) => {
  try {
    const sceneId = String(req.params.sceneId);
    const tokenId = String(req.params.tokenId);
    const existing = await prisma.sceneToken.findFirst({
      where: { id: tokenId, sceneId },
    });
    if (!existing) {
      res.status(404).json({ error: 'Token não encontrado.' });
      return;
    }
    await prisma.sceneToken.delete({ where: { id: tokenId } });
    await touchSceneUpdatedAt(sceneId);
    await broadcastSceneUpdated(sceneId);
    res.json({ deletedId: tokenId });
  } catch (error) {
    console.error('Erro ao remover token:', error);
    res.status(500).json({ error: 'Falha ao remover token.' });
  }
});

// ============================================================================
// ARVORE DE HABILIDADES (narrativa, estilo Dying Light 2)
// Leitura/desbloqueio do jogador tambem existe aqui para espelhar o Worker no
// modo local (dev). Em producao o Worker 24/7 atende o jogador sem tunnel.
// ============================================================================

interface SkillRankDescription {
  rank: number;
  title?: string;
  description: string;
  cost?: number;
}

function parseSkillRankDescriptions(
  raw: Prisma.JsonValue | null | undefined
): SkillRankDescription[] {
  if (!Array.isArray(raw)) return [];
  const out: SkillRankDescription[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    const rank = Number(obj.rank);
    if (!Number.isInteger(rank) || rank < 1) continue;
    const description = typeof obj.description === 'string' ? obj.description : '';
    const title =
      typeof obj.title === 'string' && obj.title.trim()
        ? obj.title.trim()
        : undefined;
    const costRaw = obj.cost;
    const cost =
      typeof costRaw === 'number' && Number.isInteger(costRaw) && costRaw >= 1
        ? costRaw
        : undefined;
    out.push({ rank, ...(title ? { title } : {}), description, ...(cost ? { cost } : {}) });
  }
  out.sort((a, b) => a.rank - b.rank);
  return out;
}

function validateSkillRankDescriptionsInput(
  raw: unknown,
  maxRank: number
): { value: SkillRankDescription[]; error?: string } {
  if (raw === undefined || raw === null) return { value: [] };
  if (!Array.isArray(raw)) return { value: [], error: 'rankDescriptions deve ser uma lista.' };
  const byRank = new Map<number, SkillRankDescription>();
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return { value: [], error: 'Item de evolucao invalido.' };
    }
    const obj = item as Record<string, unknown>;
    const rank = Number(obj.rank);
    if (!Number.isInteger(rank) || rank < 1 || rank > maxRank) {
      return { value: [], error: `Nivel de evolucao invalido (use 1 a ${maxRank}).` };
    }
    const description =
      typeof obj.description === 'string' ? obj.description.trim().slice(0, 2000) : '';
    const title =
      typeof obj.title === 'string' && obj.title.trim()
        ? obj.title.trim().slice(0, 120)
        : undefined;
    let cost: number | undefined;
    if (obj.cost !== undefined && obj.cost !== null && obj.cost !== '') {
      const parsed = Number(obj.cost);
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 99) {
        return { value: [], error: 'Custo de nivel invalido (use 1 a 99).' };
      }
      cost = parsed;
    }
    if (!description && !title) continue;
    byRank.set(rank, {
      rank,
      ...(title ? { title } : {}),
      description,
      ...(cost ? { cost } : {}),
    });
  }
  return { value: Array.from(byRank.values()).sort((a, b) => a.rank - b.rank) };
}

function skillCostForRank(
  node: { defaultCost: number; rankDescriptions: Prisma.JsonValue | null },
  rank: number
): number {
  const list = parseSkillRankDescriptions(node.rankDescriptions);
  const match = list.find((r) => r.rank === rank);
  if (match && typeof match.cost === 'number' && match.cost >= 1) return match.cost;
  return Math.max(1, node.defaultCost || 1);
}

function formatSkillNode(node: Prisma.SkillTreeNodeGetPayload<{}>) {
  return {
    id: node.id,
    campaignId: node.campaignId,
    characterId: node.characterId,
    sourceTalentId: node.sourceTalentId,
    branch: node.branch,
    title: node.title,
    description: node.description,
    rankDescriptions: parseSkillRankDescriptions(node.rankDescriptions),
    icon: node.icon,
    maxRank: node.maxRank,
    defaultCost: node.defaultCost,
    posX: node.posX,
    posY: node.posY,
    isStarter: node.isStarter,
    isHidden: node.isHidden,
    createdAt: node.createdAt,
    updatedAt: node.updatedAt,
  };
}

function characterDisplayName(c: { firstName: string; lastName: string }): string {
  return `${c.firstName || ''} ${c.lastName || ''}`.trim() || 'Investigador';
}

/**
 * Garante um nodo inicial (raiz) na Arvore de Habilidades para cada Dom/Especialidade
 * do personagem. Idempotente pelo par (characterId, sourceTalentId).
 * Nodos iniciais orfaos (talento removido) sao excluidos apenas se nao tiverem
 * ramificacoes nem progresso; caso contrario sao mantidos e o aviso e retornado.
 */
async function syncCharacterSkillSeeds(
  tx: Prisma.TransactionClient,
  characterId: string
): Promise<string[]> {
  const character = await tx.character.findUnique({
    where: { id: characterId },
    include: { abilities: { include: { ability: true } } },
  });
  if (!character) return [];
  const desired = new Map<string, { name: string; description: string; category: string }>();
  for (const entry of character.abilities) {
    const ability = entry.ability;
    const key = ability?.id || entry.abilityId;
    if (!key) continue;
    desired.set(key, {
      name: ability.name,
      description: ability.description || '',
      category: ability.category,
    });
  }
  const existing = await tx.skillTreeNode.findMany({ where: { characterId } });
  const existingKeys = new Set(
    existing.map((n) => n.sourceTalentId).filter((k): k is string => Boolean(k))
  );
  let index = existing.length;
  for (const [sourceId, info] of desired) {
    if (existingKeys.has(sourceId)) continue;
    const isDom = info.category === 'dom';
    await tx.skillTreeNode.upsert({
      where: { characterId_sourceTalentId: { characterId, sourceTalentId: sourceId } },
      create: {
        characterId,
        sourceTalentId: sourceId,
        campaignId: null,
        branch: isDom ? 'dons' : 'especialidades',
        title: info.name.slice(0, 120),
        description: info.description.slice(0, 4000),
        icon: isDom ? 'compass' : 'star',
        maxRank: 1,
        defaultCost: 1,
        posX: -520,
        posY: index * 150 - Math.max(0, desired.size - 1) * 75,
        isStarter: true,
        isHidden: false,
      },
      update: {},
    });
    existingKeys.add(sourceId);
    index += 1;
  }
  const warnings: string[] = [];
  for (const node of existing) {
    if (!node.sourceTalentId || desired.has(node.sourceTalentId)) continue;
    const [children, progress] = await Promise.all([
      tx.skillTreeEdge.count({ where: { sourceId: node.id } }),
      tx.characterSkillNode.count({ where: { nodeId: node.id } }),
    ]);
    if (children > 0 || progress > 0) {
      const reasons: string[] = [];
      if (children > 0) reasons.push(`${children} ramificacao(oes) do Mestre`);
      if (progress > 0) reasons.push('progresso do jogador');
      warnings.push(
        `O talento "${node.title}" saiu da ficha, mas o no inicial foi mantido na Arvore de Habilidades porque ja tem ${reasons.join(' e ')}.`
      );
    } else {
      await tx.skillTreeNode.delete({ where: { id: node.id } });
    }
  }
  return warnings;
}

async function buildPlayerSkillTreePayload(characterId: string) {
  const character = await prisma.character.findUnique({
    where: { id: characterId },
    select: { id: true, firstName: true, lastName: true, skillPoints: true },
  });
  if (!character) return null;
  const warnings = await prisma.$transaction((tx) => syncCharacterSkillSeeds(tx, characterId));
  const nodes = await prisma.skillTreeNode.findMany({
    where: {
      isHidden: false,
      OR: [{ characterId: null }, { characterId }],
    },
    orderBy: { createdAt: 'asc' },
  });
  const nodeIds = nodes.map((n) => n.id);
  const [edges, progress, logs] = await Promise.all([
    prisma.skillTreeEdge.findMany({
      where: { sourceId: { in: nodeIds }, targetId: { in: nodeIds } },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.characterSkillNode.findMany({ where: { characterId } }),
    prisma.characterSkillLog.findMany({
      where: { characterId },
      orderBy: { createdAt: 'desc' },
      take: 20,
    }),
  ]);
  void warnings;
  return {
    character: {
      id: character.id,
      name: characterDisplayName(character),
      skillPoints: character.skillPoints ?? 0,
      isNpc: false,
    },
    nodes: nodes.map(formatSkillNode),
    edges: edges.map((e) => ({ id: e.id, sourceId: e.sourceId, targetId: e.targetId })),
    progress: progress.map((p) => ({
      id: p.id,
      characterId: p.characterId,
      nodeId: p.nodeId,
      rank: p.rank,
      unlockedAt: p.unlockedAt,
      updatedAt: p.updatedAt,
    })),
    logs: logs.map((l) => ({
      id: l.id,
      characterId: l.characterId,
      delta: l.delta,
      reason: l.reason,
      nodeTitle: l.nodeTitle,
      createdAt: l.createdAt,
    })),
  };
}

// Espelho local das rotas do Worker 24/7 (mesma semantica e filtros de seguranca).
app.get('/api/characters/:id/skill-tree', async (req, res) => {
  try {
    const payload = await buildPlayerSkillTreePayload(String(req.params.id));
    if (!payload) {
      res.status(404).json({ error: 'Investigador nao encontrado.' });
      return;
    }
    res.json(payload);
  } catch (error) {
    console.error('Erro ao carregar arvore de habilidades:', error);
    res.status(500).json({ error: 'Falha ao carregar a arvore de habilidades.' });
  }
});

app.post('/api/characters/:id/skill-tree/unlock', async (req, res) => {
  const characterId = String(req.params.id);
  const nodeId = typeof req.body?.nodeId === 'string' ? req.body.nodeId.trim() : '';
  if (!nodeId) {
    res.status(400).json({ error: 'nodeId e obrigatorio.' });
    return;
  }
  try {
    const result = await prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id: string; skill_points: number }>>`
        SELECT id, skill_points FROM characters WHERE id = ${characterId} FOR UPDATE
      `;
      if (locked.length === 0) {
        return { status: 404 as const, error: 'Investigador nao encontrado.' };
      }
      let points = Number(locked[0].skill_points) || 0;
      const node = await tx.skillTreeNode.findUnique({ where: { id: nodeId } });
      if (
        !node ||
        node.isHidden ||
        (node.characterId && node.characterId !== characterId)
      ) {
        return { status: 404 as const, error: 'Habilidade nao encontrada.' };
      }
      const existing = await tx.characterSkillNode.findUnique({
        where: { characterId_nodeId: { characterId, nodeId } },
      });
      const currentRank = existing?.rank ?? 0;
      if (currentRank >= node.maxRank) {
        return { status: 400 as const, error: 'Nivel maximo atingido.' };
      }
      if (currentRank === 0 && !node.isStarter) {
        const parentUnlocked = await tx.skillTreeEdge.findFirst({
          where: {
            targetId: node.id,
            source: {
              isHidden: false,
              progress: { some: { characterId, rank: { gte: 1 } } },
            },
          },
          select: { id: true },
        });
        if (!parentUnlocked) {
          return { status: 400 as const, error: 'Desbloqueie um no anterior primeiro.' };
        }
      }
      const nextRank = currentRank + 1;
      const cost = skillCostForRank(node, nextRank);
      if (points < cost) {
        return { status: 400 as const, error: 'Pontos insuficientes.' };
      }
      const debited = await tx.character.updateMany({
        where: { id: characterId, skillPoints: { gte: cost } },
        data: { skillPoints: { decrement: cost } },
      });
      if (debited.count === 0) {
        return { status: 400 as const, error: 'Pontos insuficientes.' };
      }
      const saved = await tx.characterSkillNode.upsert({
        where: { characterId_nodeId: { characterId, nodeId } },
        create: { characterId, nodeId, rank: nextRank },
        update: { rank: nextRank },
      });
      const log = await tx.characterSkillLog.create({
        data: {
          characterId,
          delta: -cost,
          reason: nextRank === 1 ? 'Habilidade desbloqueada' : 'Habilidade evoluida',
          nodeTitle: node.title,
        },
      });
      const refreshed = await tx.character.findUnique({
        where: { id: characterId },
        select: { skillPoints: true },
      });
      points = refreshed?.skillPoints ?? points - cost;
      return {
        status: 200 as const,
        data: {
          skillPoints: points,
          nodeId: node.id,
          rank: saved.rank,
          cost,
          log: {
            id: log.id,
            characterId: log.characterId,
            delta: log.delta,
            reason: log.reason,
            nodeTitle: log.nodeTitle,
            createdAt: log.createdAt,
          },
        },
      };
    });
    if (result.status !== 200) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json(result.data);
  } catch (error) {
    console.error('Erro ao desbloquear habilidade:', error);
    res.status(500).json({ error: 'Falha ao desbloquear habilidade.' });
  }
});

// ------------------------- Rotas do Mestre -------------------------

app.get('/api/master/skill-tree', requireMaster, async (_req, res) => {
  try {
    // Garante os nodos iniciais (Dons/Especialidades) de todos os personagens.
    const allIds = await prisma.character.findMany({ select: { id: true } });
    for (const c of allIds) {
      await prisma.$transaction((tx) => syncCharacterSkillSeeds(tx, c.id));
    }
    const [nodes, edges, chars, logs] = await Promise.all([
      prisma.skillTreeNode.findMany({ orderBy: { createdAt: 'asc' } }),
      prisma.skillTreeEdge.findMany({ orderBy: { createdAt: 'asc' } }),
      prisma.character.findMany({
        select: {
          id: true,
          firstName: true,
          lastName: true,
          skillPoints: true,
          skillTreeNodes: { select: { nodeId: true, rank: true } },
        },
        orderBy: { firstName: 'asc' },
      }),
      prisma.characterSkillLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 60,
        include: { character: { select: { firstName: true, lastName: true } } },
      }),
    ]);
    const nodeById = new Map(nodes.map((n) => [n.id, n]));
    const nodeUnlockCounts: Record<string, number> = {};
    const players = chars.map((c) => {
      let spent = 0;
      for (const p of c.skillTreeNodes) {
        nodeUnlockCounts[p.nodeId] = (nodeUnlockCounts[p.nodeId] || 0) + 1;
        const node = nodeById.get(p.nodeId);
        if (!node) continue;
        for (let rank = 1; rank <= p.rank; rank += 1) {
          spent += skillCostForRank(node, rank);
        }
      }
      return {
        id: c.id,
        name: characterDisplayName(c),
        isNpc: false,
        skillPoints: c.skillPoints ?? 0,
        spent,
        unlockedCount: c.skillTreeNodes.length,
        progress: c.skillTreeNodes,
      };
    });
    res.json({
      nodes: nodes.map(formatSkillNode),
      edges: edges.map((e) => ({ id: e.id, sourceId: e.sourceId, targetId: e.targetId })),
      players,
      nodeUnlockCounts,
      logs: logs.map((l) => ({
        id: l.id,
        characterId: l.characterId,
        characterName: characterDisplayName(l.character),
        delta: l.delta,
        reason: l.reason,
        nodeTitle: l.nodeTitle,
        createdAt: l.createdAt,
      })),
    });
  } catch (error) {
    console.error('Erro ao carregar arvore do Mestre:', error);
    res.status(500).json({ error: 'Falha ao carregar a arvore de habilidades.' });
  }
});

function validateSkillNodeInput(body: Record<string, unknown>, isCreate: boolean) {
  const errors: string[] = [];
  const has = (key: string) => Object.prototype.hasOwnProperty.call(body, key);
  const patch: Record<string, unknown> = {};
  if (isCreate || has('branch')) {
    const branch = typeof body.branch === 'string' ? body.branch.trim().slice(0, 60) : '';
    if (!branch) errors.push('Ramo e obrigatorio.');
    else patch.branch = branch;
  }
  if (isCreate || has('title')) {
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : '';
    if (!title) errors.push('Titulo e obrigatorio.');
    else patch.title = title;
  }
  if (isCreate || has('description')) {
    patch.description =
      typeof body.description === 'string' ? body.description.trim().slice(0, 4000) : '';
  }
  if (isCreate || has('icon')) {
    const icon = typeof body.icon === 'string' ? body.icon.trim() : 'sparkles';
    if (!/^[a-z0-9-]{1,40}$/i.test(icon)) errors.push('Icone invalido.');
    else patch.icon = icon;
  }
  let maxRank: number | undefined;
  if (isCreate || has('maxRank')) {
    const parsed = Number(body.maxRank);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 20) {
      errors.push('maxRank deve ser um inteiro entre 1 e 20.');
    } else {
      maxRank = parsed;
      patch.maxRank = parsed;
    }
  }
  if (isCreate || has('defaultCost')) {
    const parsed = Number(body.defaultCost);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 99) {
      errors.push('defaultCost deve ser um inteiro entre 1 e 99.');
    } else {
      patch.defaultCost = parsed;
    }
  }
  for (const axis of ['posX', 'posY'] as const) {
    if (has(axis)) {
      const parsed = Number(body[axis]);
      if (!Number.isFinite(parsed) || Math.abs(parsed) > 100000) {
        errors.push(`${axis} invalido.`);
      } else {
        patch[axis] = parsed;
      }
    }
  }
  for (const flag of ['isStarter', 'isHidden'] as const) {
    if (has(flag)) {
      if (typeof body[flag] !== 'boolean') errors.push(`${flag} deve ser booleano.`);
      else patch[flag] = body[flag];
    }
  }
  let rankDescriptions: SkillRankDescription[] | undefined;
  if (has('rankDescriptions')) {
    const effectiveMax = maxRank ?? 20;
    const validated = validateSkillRankDescriptionsInput(body.rankDescriptions, effectiveMax);
    if (validated.error) errors.push(validated.error);
    else rankDescriptions = validated.value;
  }
  if (isCreate) {
    if (!has('isStarter')) patch.isStarter = false;
    if (!has('isHidden')) patch.isHidden = false;
    if (!has('posX')) patch.posX = 0;
    if (!has('posY')) patch.posY = 0;
  }
  return { errors, patch, rankDescriptions };
}

app.post('/api/master/skill-tree/nodes', requireMaster, async (req, res) => {
  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const validated = validateSkillNodeInput(body, true);
    if (validated.errors.length > 0) {
      res.status(400).json({ error: validated.errors[0] });
      return;
    }
    const maxRank = Number(validated.patch.maxRank);
    let rankDescriptions = validated.rankDescriptions ?? [];
    rankDescriptions = rankDescriptions.filter((r) => r.rank <= maxRank);
    let nodeCharacterId: string | null = null;
    if (typeof body.characterId === 'string' && body.characterId.trim()) {
      const owner = await prisma.character.findUnique({
        where: { id: body.characterId.trim() },
        select: { id: true },
      });
      if (!owner) {
        res.status(404).json({ error: 'Investigador do no nao encontrado.' });
        return;
      }
      nodeCharacterId = owner.id;
    }
    const node = await prisma.skillTreeNode.create({
      data: {
        campaignId:
          typeof body.campaignId === 'string' && body.campaignId.trim()
            ? body.campaignId.trim()
            : null,
        characterId: nodeCharacterId,
        branch: String(validated.patch.branch),
        title: String(validated.patch.title),
        description: String(validated.patch.description ?? ''),
        icon: String(validated.patch.icon ?? 'sparkles'),
        maxRank,
        defaultCost: Number(validated.patch.defaultCost),
        posX: Number(validated.patch.posX ?? 0),
        posY: Number(validated.patch.posY ?? 0),
        isStarter: Boolean(validated.patch.isStarter),
        isHidden: Boolean(validated.patch.isHidden),
        rankDescriptions: rankDescriptions as unknown as Prisma.InputJsonValue,
      },
    });
    broadcastAllCampaignStreams('skill-tree:updated', { action: 'node-created', nodeId: node.id });
    res.status(201).json({ node: formatSkillNode(node) });
  } catch (error) {
    console.error('Erro ao criar no da arvore:', error);
    res.status(500).json({ error: 'Falha ao criar no da arvore.' });
  }
});

app.patch('/api/master/skill-tree/nodes/:nodeId', requireMaster, async (req, res) => {
  try {
    const nodeId = String(req.params.nodeId);
    const existing = await prisma.skillTreeNode.findUnique({ where: { id: nodeId } });
    if (!existing) {
      res.status(404).json({ error: 'No nao encontrado.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const validated = validateSkillNodeInput(body, false);
    if (validated.errors.length > 0) {
      res.status(400).json({ error: validated.errors[0] });
      return;
    }
    const nextMaxRank =
      validated.patch.maxRank !== undefined
        ? Number(validated.patch.maxRank)
        : existing.maxRank;
    let rankDescriptions: SkillRankDescription[] | undefined = validated.rankDescriptions;
    if (rankDescriptions) {
      rankDescriptions = rankDescriptions.filter((r) => r.rank <= nextMaxRank);
    } else if (nextMaxRank < existing.maxRank) {
      rankDescriptions = parseSkillRankDescriptions(existing.rankDescriptions).filter(
        (r) => r.rank <= nextMaxRank
      );
    }
    const updateData: Prisma.SkillTreeNodeUpdateInput = {
      ...(validated.patch.branch !== undefined ? { branch: String(validated.patch.branch) } : {}),
      ...(validated.patch.title !== undefined ? { title: String(validated.patch.title) } : {}),
      ...(validated.patch.description !== undefined
        ? { description: String(validated.patch.description) }
        : {}),
      ...(validated.patch.icon !== undefined ? { icon: String(validated.patch.icon) } : {}),
      ...(validated.patch.maxRank !== undefined ? { maxRank: nextMaxRank } : {}),
      ...(validated.patch.defaultCost !== undefined
        ? { defaultCost: Number(validated.patch.defaultCost) }
        : {}),
      ...(validated.patch.posX !== undefined ? { posX: Number(validated.patch.posX) } : {}),
      ...(validated.patch.posY !== undefined ? { posY: Number(validated.patch.posY) } : {}),
      ...(validated.patch.isStarter !== undefined
        ? { isStarter: Boolean(validated.patch.isStarter) }
        : {}),
      ...(validated.patch.isHidden !== undefined
        ? { isHidden: Boolean(validated.patch.isHidden) }
        : {}),
      ...(rankDescriptions !== undefined
        ? { rankDescriptions: rankDescriptions as unknown as Prisma.InputJsonValue }
        : {}),
    };
    const node = await prisma.skillTreeNode.update({ where: { id: nodeId }, data: updateData });
    broadcastAllCampaignStreams('skill-tree:updated', { action: 'node-updated', nodeId: node.id });
    res.json({ node: formatSkillNode(node) });
  } catch (error) {
    console.error('Erro ao editar no da arvore:', error);
    res.status(500).json({ error: 'Falha ao editar no da arvore.' });
  }
});

app.delete('/api/master/skill-tree/nodes/:nodeId', requireMaster, async (req, res) => {
  try {
    const nodeId = String(req.params.nodeId);
    const existing = await prisma.skillTreeNode.findUnique({ where: { id: nodeId } });
    if (!existing) {
      res.status(404).json({ error: 'No nao encontrado.' });
      return;
    }
    const removedProgress = await prisma.characterSkillNode.count({ where: { nodeId } });
    await prisma.skillTreeNode.delete({ where: { id: nodeId } });
    broadcastAllCampaignStreams('skill-tree:updated', { action: 'node-deleted', nodeId });
    res.json({ ok: true, deletedId: nodeId, removedProgress });
  } catch (error) {
    console.error('Erro ao excluir no da arvore:', error);
    res.status(500).json({ error: 'Falha ao excluir no da arvore.' });
  }
});

app.post('/api/master/skill-tree/edges', requireMaster, async (req, res) => {
  try {
    const sourceId = typeof req.body?.sourceId === 'string' ? req.body.sourceId.trim() : '';
    const targetId = typeof req.body?.targetId === 'string' ? req.body.targetId.trim() : '';
    if (!sourceId || !targetId) {
      res.status(400).json({ error: 'sourceId e targetId sao obrigatorios.' });
      return;
    }
    if (sourceId === targetId) {
      res.status(400).json({ error: 'Um no nao pode se conectar a ele mesmo.' });
      return;
    }
    const [source, target] = await Promise.all([
      prisma.skillTreeNode.findUnique({ where: { id: sourceId }, select: { id: true } }),
      prisma.skillTreeNode.findUnique({ where: { id: targetId }, select: { id: true } }),
    ]);
    if (!source || !target) {
      res.status(404).json({ error: 'No de origem ou destino nao encontrado.' });
      return;
    }
    const duplicate = await prisma.skillTreeEdge.findUnique({
      where: { sourceId_targetId: { sourceId, targetId } },
    });
    if (duplicate) {
      res.status(400).json({ error: 'Essa conexao ja existe.' });
      return;
    }
    // Ciclo: existe caminho de target de volta para source?
    const cycle = await prisma.$queryRaw<Array<{ found: number }>>`
      WITH RECURSIVE reach AS (
        SELECT target_id FROM skill_tree_edges WHERE source_id = ${targetId}
        UNION
        SELECT e.target_id FROM skill_tree_edges e JOIN reach r ON e.source_id = r.target_id
      )
      SELECT 1 AS found FROM reach WHERE target_id = ${sourceId} LIMIT 1
    `;
    if (cycle.length > 0) {
      res.status(400).json({ error: 'Essa conexao cria um ciclo na arvore.' });
      return;
    }
    const edge = await prisma.skillTreeEdge.create({ data: { sourceId, targetId } });
    broadcastAllCampaignStreams('skill-tree:updated', { action: 'edge-created', edgeId: edge.id });
    res.status(201).json({ edge: { id: edge.id, sourceId: edge.sourceId, targetId: edge.targetId } });
  } catch (error) {
    console.error('Erro ao criar conexao da arvore:', error);
    res.status(500).json({ error: 'Falha ao criar conexao da arvore.' });
  }
});

app.delete('/api/master/skill-tree/edges/:edgeId', requireMaster, async (req, res) => {
  try {
    const edgeId = String(req.params.edgeId);
    const existing = await prisma.skillTreeEdge.findUnique({ where: { id: edgeId } });
    if (!existing) {
      res.status(404).json({ error: 'Conexao nao encontrada.' });
      return;
    }
    await prisma.skillTreeEdge.delete({ where: { id: edgeId } });
    broadcastAllCampaignStreams('skill-tree:updated', { action: 'edge-deleted', edgeId });
    res.json({ ok: true, deletedId: edgeId });
  } catch (error) {
    console.error('Erro ao remover conexao da arvore:', error);
    res.status(500).json({ error: 'Falha ao remover conexao da arvore.' });
  }
});

app.post('/api/master/characters/:id/skill-points', requireMaster, async (req, res) => {
  try {
    const characterId = String(req.params.id);
    const delta = Number(req.body?.delta);
    const reason =
      typeof req.body?.reason === 'string' && req.body.reason.trim()
        ? req.body.reason.trim().slice(0, 240)
        : delta >= 0
          ? 'Pontos concedidos pelo Mestre'
          : 'Pontos removidos pelo Mestre';
    if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 999) {
      res.status(400).json({ error: 'Informe uma quantidade inteira diferente de zero.' });
      return;
    }
    const result = await prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id: string; skill_points: number }>>`
        SELECT id, skill_points FROM characters WHERE id = ${characterId} FOR UPDATE
      `;
      if (locked.length === 0) return null;
      const current = Number(locked[0].skill_points) || 0;
      if (current + delta < 0) return { error: 'O saldo de pontos nao pode ficar negativo.' } as const;
      const updated = await tx.character.update({
        where: { id: characterId },
        data: { skillPoints: { increment: delta } },
        select: { skillPoints: true },
      });
      const log = await tx.characterSkillLog.create({
        data: { characterId, delta, reason },
      });
      return {
        skillPoints: updated.skillPoints,
        log: {
          id: log.id,
          characterId,
          delta: log.delta,
          reason: log.reason,
          nodeTitle: log.nodeTitle,
          createdAt: log.createdAt,
        },
      };
    });
    if (!result) {
      res.status(404).json({ error: 'Investigador nao encontrado.' });
      return;
    }
    if ('error' in result) {
      res.status(400).json({ error: result.error });
      return;
    }
    broadcastAllCampaignStreams('character:skill-points-updated', {
      characterId,
      skillPoints: result.skillPoints,
      action: 'points-granted',
    });
    res.json({ characterId, ...result });
  } catch (error) {
    console.error('Erro ao ajustar pontos de habilidade:', error);
    res.status(500).json({ error: 'Falha ao ajustar pontos de habilidade.' });
  }
});

app.post('/api/master/skill-tree/grant-all', requireMaster, async (req, res) => {
  try {
    const delta = Number(req.body?.delta);
    const reason =
      typeof req.body?.reason === 'string' && req.body.reason.trim()
        ? req.body.reason.trim().slice(0, 240)
        : 'Pontos concedidos pelo Mestre para todos';
    if (!Number.isInteger(delta) || delta < 1 || delta > 999) {
      res.status(400).json({ error: 'Informe uma quantidade inteira entre 1 e 999.' });
      return;
    }
    const result = await prisma.$transaction(async (tx) => {
      const chars = await tx.character.findMany({ select: { id: true } });
      if (chars.length === 0) return { count: 0, characters: [] };
      await tx.character.updateMany({ data: { skillPoints: { increment: delta } } });
      await tx.characterSkillLog.createMany({
        data: chars.map((c) => ({ characterId: c.id, delta, reason })),
      });
      const updated = await tx.character.findMany({
        select: { id: true, skillPoints: true },
      });
      return { count: updated.length, characters: updated };
    });
    for (const c of result.characters) {
      broadcastAllCampaignStreams('character:skill-points-updated', {
        characterId: c.id,
        skillPoints: c.skillPoints,
        action: 'points-granted',
      });
    }
    broadcastAllCampaignStreams('skill-tree:updated', { action: 'points-granted-all' });
    res.json(result);
  } catch (error) {
    console.error('Erro ao conceder pontos para todos:', error);
    res.status(500).json({ error: 'Falha ao conceder pontos para todos.' });
  }
});

app.post('/api/master/characters/:id/skill-tree/reset', requireMaster, async (req, res) => {
  try {
    const characterId = String(req.params.id);
    const result = await prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id: string; skill_points: number }>>`
        SELECT id, skill_points FROM characters WHERE id = ${characterId} FOR UPDATE
      `;
      if (locked.length === 0) return null;
      const progress = await tx.characterSkillNode.findMany({
        where: { characterId },
        include: { node: true },
      });
      let spent = 0;
      for (const p of progress) {
        for (let rank = 1; rank <= p.rank; rank += 1) {
          spent += skillCostForRank(p.node, rank);
        }
      }
      await tx.characterSkillNode.deleteMany({ where: { characterId } });
      const updated = await tx.character.update({
        where: { id: characterId },
        data: { skillPoints: { increment: spent } },
        select: { skillPoints: true },
      });
      const log = await tx.characterSkillLog.create({
        data: {
          characterId,
          delta: spent,
          reason: 'Arvore resetada pelo Mestre',
        },
      });
      return {
        characterId,
        refunded: spent,
        skillPoints: updated.skillPoints,
        cleared: progress.length,
        log: {
          id: log.id,
          characterId,
          delta: log.delta,
          reason: log.reason,
          nodeTitle: log.nodeTitle,
          createdAt: log.createdAt,
        },
      };
    });
    if (!result) {
      res.status(404).json({ error: 'Investigador nao encontrado.' });
      return;
    }
    broadcastAllCampaignStreams('character:skill-points-updated', {
      characterId,
      skillPoints: result.skillPoints,
      action: 'tree-reset',
    });
    broadcastAllCampaignStreams('skill-tree:updated', { action: 'tree-reset', characterId });
    res.json(result);
  } catch (error) {
    console.error('Erro ao resetar arvore:', error);
    res.status(500).json({ error: 'Falha ao resetar a arvore de habilidades.' });
  }
});

// Limpeza periódica das travas de sessão expiradas (timeout/sem heartbeat)
setInterval(() => {
  void prisma.campaignSession
    .deleteMany({ where: { expiresAt: { lt: new Date() } } })
    .catch(() => undefined);
}, 30_000).unref();

app.listen(PORT, () => {
  console.log(`Servidor Epifania rodando em http://localhost:${PORT}`);
});
