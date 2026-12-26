import type {
  CatalogTalent,
  CharacterSheetState,
  EquipmentCategory,
  EquipmentItem,
} from '../../types/character';
import { EQUIPMENT_CATALOG } from '../../data/equipmentCatalog';
import { SPECIALTIES_CATALOG } from '../../data/specialtiesCatalog';
import {
  migrateSkillKeys,
  normalizeTalentFixedCost,
} from '../../utils/yzeCalculations';
import type {
  PlayerSkillTreeResponse,
  SkillUnlockResponse,
} from '../../types/skillTree';
import {
  getClientId,
  getSessionToken,
} from '../../utils/session';
import { CHARACTERS_API_BASE } from '../env';

/**
 * Cliente HTTP do serviço 24/7 de Personagens (Cloudflare).
 * Em dev local aponta para /api (proxy do Vite -> Express).
 * Não usa cookie de Mestre nem acede a rotas da mesa ao vivo.
 */

export interface CatalogPayload {
  items: EquipmentItem[];
  abilities: CatalogTalent[];
}

async function charactersRequest<T>(
  path: string,
  options?: RequestInit
): Promise<T> {
  const token = getSessionToken();
  const response = await fetch(`${CHARACTERS_API_BASE}${path}`, {
    credentials: 'include',
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'x-session-token': token,
      'x-session-id': token,
      'x-client-id': getClientId(),
      ...(options?.headers as Record<string, string> | undefined),
    },
  });

  if (!response.ok) {
    let message = `Erro na requisição (${response.status})`;
    try {
      const errBody = (await response.json()) as { error?: string };
      if (errBody?.error) message = errBody.error;
    } catch {
      // ignore
    }
    throw new Error(message);
  }

  return (await response.json()) as T;
}

function normalizeEquipmentItem(
  item: EquipmentItem & {
    bonus?: string | null;
    damage?: string | null;
    range?: string | null;
    armor?: string | null;
  }
): EquipmentItem {
  const legacyCategory = (item as { category?: string }).category;
  const category: EquipmentCategory =
    legacyCategory === 'Investigação e Sobrevivência'
      ? 'Equipamentos'
      : ((legacyCategory as EquipmentCategory) ?? 'Equipamentos');
  return {
    ...item,
    category,
    stats: {
      bonus: item.stats?.bonus ?? item.bonus ?? undefined,
      damage: item.stats?.damage ?? item.damage ?? undefined,
      range: item.stats?.range ?? item.range ?? undefined,
      armor: item.stats?.armor ?? item.armor ?? undefined,
    },
  };
}

export function normalizeCharacterSheet(
  sheet: CharacterSheetState
): CharacterSheetState {
  return {
    ...sheet,
    // Rascunhos ficam apenas no localStorage; o servidor guarda fichas finais.
    status: 'complete',
    skills: migrateSkillKeys(sheet.skills),
    talents: Array.isArray(sheet.talents)
      ? sheet.talents.map((t) => normalizeTalentFixedCost(t))
      : [],
    customEquipment: Array.isArray(sheet.customEquipment)
      ? sheet.customEquipment.map(normalizeEquipmentItem)
      : [],
    inventory: Array.isArray(sheet.inventory) ? sheet.inventory : [],
    armorRatings: sheet.armorRatings ?? {},
  };
}

export async function checkCharactersHealth(): Promise<{
  service?: string;
  status?: string;
  ok?: boolean;
}> {
  return charactersRequest('/health');
}

// Cache curto da listagem do catálogo: evita GET duplicado no mesmo carregamento
// (ex.: App e Árvore de Habilidades pedindo a lista juntos). Mutações invalidam.
let charactersListCache: { at: number; data: CharacterSheetState[] } | null = null;
let charactersListInFlight: Promise<CharacterSheetState[]> | null = null;
const CHARACTERS_LIST_TTL_MS = 1500;
function invalidateCharactersListCache() {
  charactersListCache = null;
}

export async function fetchCharacters(
  campaignId?: string
): Promise<CharacterSheetState[]> {
  const qs = campaignId
    ? `?campaignId=${encodeURIComponent(campaignId)}`
    : '';
  if (campaignId) {
    const list = await charactersRequest<CharacterSheetState[]>(
      `/characters${qs}`
    );
    return list.map(normalizeCharacterSheet);
  }
  if (
    charactersListCache &&
    Date.now() - charactersListCache.at < CHARACTERS_LIST_TTL_MS
  ) {
    return charactersListCache.data;
  }
  if (charactersListInFlight) return charactersListInFlight;
  const run = charactersRequest<CharacterSheetState[]>('/characters')
    .then((list) => {
      const data = list.map(normalizeCharacterSheet);
      charactersListCache = { at: Date.now(), data };
      return data;
    })
    .finally(() => {
      if (charactersListInFlight === run) charactersListInFlight = null;
    });
  charactersListInFlight = run;
  return run;
}

export async function fetchCharacter(id: string): Promise<CharacterSheetState> {
  const char = await charactersRequest<CharacterSheetState>(`/characters/${id}`);
  return normalizeCharacterSheet(char);
}

export async function createCharacter(
  sheet: CharacterSheetState
): Promise<CharacterSheetState> {
  invalidateCharactersListCache();
  const created = await charactersRequest<CharacterSheetState>('/characters', {
    method: 'POST',
    body: JSON.stringify(sheet),
  });
  invalidateCharactersListCache();
  return normalizeCharacterSheet(created);
}

export async function updateCharacter(
  id: string,
  sheet: CharacterSheetState
): Promise<CharacterSheetState> {
  invalidateCharactersListCache();
  const updated = await charactersRequest<CharacterSheetState>(
    `/characters/${id}`,
    {
      method: 'PATCH',
      body: JSON.stringify(sheet),
    }
  );
  invalidateCharactersListCache();
  return normalizeCharacterSheet(updated);
}

export async function deleteCharacter(id: string): Promise<void> {
  await charactersRequest<{ ok: boolean }>(`/characters/${id}`, {
    method: 'DELETE',
  });
  invalidateCharactersListCache();
}


/* -------------------------------------------------------------------------- */
/*  Catalogo global 24/7 (Worker + fallback seguro)                           */
/* -------------------------------------------------------------------------- */

/** Mantém o catálogo oficial atualizado mesmo se o banco tiver dados antigos. */
function mergeOfficialAbilities(list: CatalogTalent[]): CatalogTalent[] {
  const officialById = new Map(SPECIALTIES_CATALOG.map((item) => [item.id, item]));
  const seen = new Set<string>();
  const merged: CatalogTalent[] = [];
  for (const item of list) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    const official = officialById.get(item.id);
    merged.push(
      normalizeTalentFixedCost(official ? { ...item, ...official } : item)
    );
  }
  for (const official of SPECIALTIES_CATALOG) {
    if (seen.has(official.id)) continue;
    seen.add(official.id);
    merged.push(normalizeTalentFixedCost(official));
  }
  return merged;
}

function mergeOfficialEquipment(list: EquipmentItem[]): EquipmentItem[] {
  const officialById = new Map(EQUIPMENT_CATALOG.map((item) => [item.id, item]));
  const seen = new Set<string>();
  const merged: EquipmentItem[] = [];
  for (const item of list) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    const official = officialById.get(item.id);
    merged.push(
      normalizeEquipmentItem(
        official
          ? { ...item, ...official, imageUrl: item.imageUrl ?? official.imageUrl }
          : item
      )
    );
  }
  for (const official of EQUIPMENT_CATALOG) {
    if (seen.has(official.id)) continue;
    seen.add(official.id);
    merged.push(normalizeEquipmentItem(official));
  }
  return merged;
}

export async function fetchCatalogGifts(): Promise<CatalogTalent[]> {
  const res = await charactersRequest<{ gifts?: CatalogTalent[]; abilities?: CatalogTalent[] }>(
    '/catalog/gifts'
  );
  const list = res.gifts ?? res.abilities ?? [];
  return Array.isArray(list) ? mergeOfficialAbilities(list) : [];
}

export async function fetchCatalogEquipment(): Promise<EquipmentItem[]> {
  const res = await charactersRequest<{ items?: EquipmentItem[] }>(
    '/catalog/equipment'
  );
  const list = res.items ?? [];
  return Array.isArray(list) ? mergeOfficialEquipment(list) : [];
}

/* -------------------------------------------------------------------------- */
/*  Upload direto de retrato para o R2 (bucket público argus-public)          */
/* -------------------------------------------------------------------------- */

export const PORTRAIT_ALLOWED_MIME = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;
export const PORTRAIT_MAX_BYTES = 5 * 1024 * 1024;

export interface PortraitUploadTicket {
  uploadUrl: string;
  publicUrl: string;
  key: string;
}

export async function requestPortraitUploadUrl(input: {
  mimeType: string;
  sizeBytes: number;
  fileName?: string;
}): Promise<PortraitUploadTicket> {
  return charactersRequest<PortraitUploadTicket>(
    '/characters/portrait-upload-url',
    {
      method: 'POST',
      body: JSON.stringify(input),
    }
  );
}

/**
 * Envia o retrato direto do navegador para a URL PUT assinada do R2.
 * Retorna a URL pública a guardar em `portraitUrl`.
 */
export async function uploadCharacterPortrait(file: File): Promise<string> {
  if (!PORTRAIT_ALLOWED_MIME.includes(file.type as (typeof PORTRAIT_ALLOWED_MIME)[number])) {
    throw new Error('Formato não permitido. Use JPG, PNG ou WebP.');
  }
  if (file.size > PORTRAIT_MAX_BYTES) {
    throw new Error('Retrato excede o limite de 5 MB.');
  }
  const ticket = await requestPortraitUploadUrl({
    mimeType: file.type,
    sizeBytes: file.size,
    fileName: file.name,
  });
  const response = await fetch(ticket.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': file.type },
    body: file,
  });
  if (!response.ok) {
    throw new Error(`Falha ao enviar o retrato (${response.status}).`);
  }
  return ticket.publicUrl;
}

/* -------------------------------------------------------------------------- */
/*  Arvore de Habilidades (24/7 no Worker; espelhada no Express em dev)       */
/* -------------------------------------------------------------------------- */

export async function fetchSkillTree(
  characterId: string
): Promise<PlayerSkillTreeResponse> {
  return charactersRequest<PlayerSkillTreeResponse>(
    `/characters/${encodeURIComponent(characterId)}/skill-tree`
  );
}

export async function unlockSkillNode(
  characterId: string,
  nodeId: string
): Promise<SkillUnlockResponse> {
  return charactersRequest<SkillUnlockResponse>(
    `/characters/${encodeURIComponent(characterId)}/skill-tree/unlock`,
    {
      method: 'POST',
      body: JSON.stringify({ nodeId }),
    }
  );
}
