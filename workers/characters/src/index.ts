/**
 * Serviço 24/7 de Personagens (Cloudflare Worker + Static Assets).
 *
 * SEGURANÇA: este Worker só conhece as tabelas `characters`,
 * `character_skills`, `character_items`, `character_abilities`,
 * `catalog_items` e `catalog_abilities`. NUNCA importa dados de
 * TacticalScene, SceneToken, Evidence*, MusicTrack, SystemAudioState,
 * CampaignCharacter (NPCs) nem login de Mestre.
 */
import postgres from 'postgres';
import { AwsClient } from 'aws4fetch';

type Sql = ReturnType<typeof postgres>;

export interface Env {
  ASSETS: { fetch: (request: Request) => Promise<Response> };
  DATABASE_URL: string;
  R2_ACCOUNT_ID?: string;
  R2_ACCESS_KEY_ID?: string;
  R2_SECRET_ACCESS_KEY?: string;
  R2_PUBLIC_BUCKET?: string;
  R2_PUBLIC_BASE_URL?: string;
}

interface CharacterRow {
  id: string;
  first_name: string;
  last_name: string;
  archetype: string;
  appearance: string;
  portrait_url: string;
  portrait_filter: string;
  key_attribute: string;
  attr_for: number;
  attr_agi: number;
  attr_int: number;
  attr_pre: number;
  current_health: number;
  max_health: number;
  current_stress: number;
  current_sanity: number;
  max_sanity: number;
  money_balance: number;
  money_spent: number;
  notes: string;
  pride: string;
  pride_used_in_session: boolean;
  flaw: string;
  dark_secret: string;
  dark_secret_hidden: boolean;
  big_dream: string;
  equipped_json: string;
  owner_session_id: string | null;
  created_at: string | Date;
  updated_at: string | Date;
}

interface CharacterPayload {
  identity?: Record<string, unknown>;
  attributes?: { FOR?: unknown; AGI?: unknown; INT?: unknown; PRE?: unknown };
  keyAttribute?: string;
  skills?: Record<string, unknown>;
  talents?: Array<Record<string, unknown>>;
  customEquipment?: Array<Record<string, unknown>>;
  inventory?: Array<Record<string, unknown>>;
  armorRatings?: Record<string, unknown>;
  moneyBalance?: unknown;
  moneySpent?: unknown;
  current?: { health?: unknown; stress?: unknown; sanity?: unknown };
}

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });

const num = (value: unknown, fallback = 0): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};
const str = (value: unknown, fallback = ''): string =>
  typeof value === 'string' ? value : fallback;
const toIso = (value: string | Date): string =>
  value instanceof Date ? value.toISOString() : new Date(value).toISOString();

function getSessionToken(request: Request): string | null {
  const raw =
    request.headers.get('x-session-token') ||
    request.headers.get('x-session-id');
  return raw && raw.trim() ? raw.trim() : null;
}

function safeParseEquipped(raw: string | null | undefined): Record<string, boolean> {
  try {
    const parsed = JSON.parse(raw || '{}');
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, boolean>)
      : {};
  } catch {
    return {};
  }
}

/* -------------------------------------------------------------------------- */
/*  Serialização compatível com GET/POST/PATCH /api/characters do Express     */
/* -------------------------------------------------------------------------- */

async function loadCharacter(
  sql: Sql,
  id: string
): Promise<Record<string, unknown> | null> {
  const rows = (await sql`
    SELECT * FROM characters WHERE id = ${id} LIMIT 1
  `) as unknown as CharacterRow[];
  const char = rows[0];
  if (!char) return null;

  const [skills, itemRows, abilityRows] = await Promise.all([
    sql`SELECT skill_id, level FROM character_skills WHERE character_id = ${id}` as Promise<
      Array<{ skill_id: string; level: number }>
    >,
    sql`
      SELECT ci.item_id, ci.quantity, ci.current_armor_rating, cat.*
      FROM character_items ci
      JOIN catalog_items cat ON cat.id = ci.item_id
      WHERE ci.character_id = ${id}
    ` as Promise<
      Array<{
        item_id: string;
        quantity: number;
        current_armor_rating: number | null;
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
        image_url: string | null;
        is_custom: boolean;
      }>
    >,
    sql`
      SELECT ca.id, ca.ability_id, ca.selected_potency, ab.*
      FROM character_abilities ca
      JOIN catalog_abilities ab ON ab.id = ca.ability_id
      WHERE ca.character_id = ${id}
    ` as Promise<
      Array<{
        id: string;
        ability_id: string;
        selected_potency: number;
        name: string;
        category: string;
        discipline: string | null;
        cost_label: string | null;
        min_cost: number;
        max_cost: number;
        description: string;
        is_custom: boolean;
      }>
    >,
  ]);

  const skillsMap: Record<string, number> = {};
  for (const row of skills) skillsMap[row.skill_id] = row.level;

  const equipped = safeParseEquipped(char.equipped_json);
  const armorRatings: Record<string, number> = {};
  const customEquipment = new Map<string, Record<string, unknown>>();
  const inventory = itemRows.map((row) => {
    if (row.current_armor_rating !== null) {
      armorRatings[row.item_id] = row.current_armor_rating;
    }
    if (row.is_custom && !customEquipment.has(row.id)) {
      customEquipment.set(row.id, {
        id: row.id,
        name: row.name,
        category: row.category,
        price: row.price,
        weight: row.weight,
        description: row.description,
        summary: row.summary,
        stats: {
          bonus: row.bonus ?? undefined,
          damage: row.damage ?? undefined,
          range: row.range ?? undefined,
          armor: row.armor ?? undefined,
        },
        imageUrl: row.image_url ?? undefined,
        isCustom: true,
      });
    }
    return {
      itemId: row.item_id,
      quantity: row.quantity,
      equipped: Boolean(equipped[row.item_id]),
    };
  });

  const talents = abilityRows.map((row) => ({
    instanceId: row.id,
    catalogId: row.ability_id,
    name: row.name,
    category: row.category === 'dom' ? 'dom' : 'especialidade',
    discipline: row.discipline ?? undefined,
    costLabel: row.cost_label ?? undefined,
    minCost: row.min_cost,
    maxCost: row.max_cost,
    selectedPotency: row.selected_potency,
    description: row.description,
    isCustom: row.is_custom,
  }));

  return {
    id: char.id,
    // A API pública 24/7 nunca representa NPCs de campanha.
    isNpc: false,
    identity: {
      firstName: char.first_name,
      lastName: char.last_name,
      archetype: char.archetype,
      appearance: char.appearance,
      portraitUrl: char.portrait_url,
      portraitFilter: char.portrait_filter === 'bw' ? 'bw' : 'sepia',
      pride: char.pride,
      prideUsedInSession: char.pride_used_in_session,
      flaw: char.flaw,
      darkSecret: char.dark_secret,
      darkSecretHidden: char.dark_secret_hidden,
      bigDream: char.big_dream,
      notes: char.notes,
    },
    attributes: {
      FOR: char.attr_for,
      AGI: char.attr_agi,
      INT: char.attr_int,
      PRE: char.attr_pre,
    },
    keyAttribute: char.key_attribute,
    skills: skillsMap,
    talents,
    customEquipment: Array.from(customEquipment.values()),
    inventory,
    armorRatings,
    moneyBalance: char.money_balance,
    moneySpent: char.money_spent,
    current: {
      health: char.current_health,
      stress: char.current_stress,
      sanity: char.current_sanity,
    },
    ownerSessionId: char.owner_session_id ?? null,
    lastSavedAt: toIso(char.updated_at),
  };
}

/* -------------------------------------------------------------------------- */
/*  Validação / persistência                                                  */
/* -------------------------------------------------------------------------- */

function normalizePayload(body: CharacterPayload) {
  const attrs = body.attributes ?? {};
  const FOR = num(attrs.FOR, 3);
  const AGI = num(attrs.AGI, 3);
  const INT = num(attrs.INT, 4);
  const PRE = num(attrs.PRE, 3);
  const identity = (body.identity ?? {}) as Record<string, unknown>;
  const skills = Object.fromEntries(
    Object.entries(body.skills ?? {})
      .map(([k, v]) => [k, num(v, 0)] as const)
      .filter(([, level]) => level > 0)
  );
  const talents = Array.isArray(body.talents) ? body.talents : [];
  const inventory = (Array.isArray(body.inventory) ? body.inventory : [])
    .map((entry) => ({
      itemId: str(entry.itemId),
      quantity: num(entry.quantity, 0),
      equipped: Boolean(entry.equipped),
    }))
    .filter((entry) => entry.itemId && entry.quantity > 0);
  const armorRatings = body.armorRatings ?? {};
  const customEquipment = (Array.isArray(body.customEquipment)
    ? body.customEquipment
    : []
  ) as Array<Record<string, unknown>>;
  const maxHealth = Math.max(1, Math.ceil((FOR + AGI) / 2) + 1);
  const maxSanity = Math.max(4, 10 + (INT - 4));
  return {
    FOR,
    AGI,
    INT,
    PRE,
    identity,
    skills,
    talents,
    inventory,
    armorRatings,
    customEquipment,
    equippedJson: JSON.stringify(
      Object.fromEntries(
        inventory.filter((entry) => entry.equipped).map((e) => [e.itemId, true])
      )
    ),
    maxHealth,
    maxSanity,
    body,
  };
}

function validateRules(normalized: ReturnType<typeof normalizePayload>): string | null {
  const totalAttr = normalized.FOR + normalized.AGI + normalized.INT + normalized.PRE;
  if (totalAttr > 14) {
    return `Total de atributos (${totalAttr}) excede o limite de 14 pontos.`;
  }
  const totalSkills = Object.values(normalized.skills).reduce((a, b) => a + b, 0);
  if (totalSkills > 10) {
    return `Total de perícias (${totalSkills}) excede o limite de 10 pontos.`;
  }
  const maxTalents = Math.floor((normalized.INT + normalized.PRE) / 2);
  if (normalized.talents.length > maxTalents) {
    return `Total de Especialidades e Dons (${normalized.talents.length}) excede o limite (${maxTalents}).`;
  }
  return null;
}

async function ensureAbility(
  sql: Sql,
  talent: Record<string, unknown>
): Promise<{ abilityId: string; selectedPotency: number }> {
  let abilityId = str(talent.catalogId);
  if (!abilityId) {
    abilityId = `custom-ab-${crypto.randomUUID()}`;
    await sql`
      INSERT INTO catalog_abilities
        (id, name, category, discipline, cost_label, min_cost, max_cost, max_stacks, description, is_custom, created_at)
      VALUES
        (${abilityId}, ${str(talent.name, 'Habilidade')},
         ${talent.category === 'dom' ? 'dom' : 'especialidade'},
         ${talent.discipline ? String(talent.discipline) : null},
         ${talent.costLabel ? String(talent.costLabel) : null},
         ${num(talent.minCost, 0)}, ${num(talent.maxCost, 0)}, 1,
         ${str(talent.description)}, true, NOW())
      ON CONFLICT (id) DO NOTHING
    `;
  }
  return {
    abilityId,
    selectedPotency: num(talent.selectedPotency, num(talent.minCost, 0)),
  };
}

async function ensureCustomItem(
  sql: Sql,
  item: Record<string, unknown>
): Promise<void> {
  const id = str(item.id);
  if (!id) return;
  const stats = (item.stats ?? {}) as Record<string, unknown>;
  await sql`
    INSERT INTO catalog_items
      (id, name, category, price, weight, description, summary, bonus, damage, range, armor, image_url, is_custom, created_at)
    VALUES
      (${id}, ${str(item.name, 'Item Personalizado')},
       ${str(item.category, 'Investigação e Sobrevivência')},
       ${Math.max(0, Math.round(num(item.price, 0)))},
       ${Math.max(0, num(item.weight, 0))},
       ${str(item.description)}, ${str(item.summary, str(item.category))},
       ${stats.bonus ? String(stats.bonus) : null},
       ${stats.damage ? String(stats.damage) : null},
       ${stats.range ? String(stats.range) : null},
       ${stats.armor ? String(stats.armor) : null},
       ${item.imageUrl ? String(item.imageUrl) : null}, true, NOW())
    ON CONFLICT (id) DO NOTHING
  `;
}

async function replaceChildren(
  sql: Sql,
  characterId: string,
  normalized: ReturnType<typeof normalizePayload>
) {
  await Promise.all([
    sql`DELETE FROM character_skills WHERE character_id = ${characterId}`,
    sql`DELETE FROM character_items WHERE character_id = ${characterId}`,
    sql`DELETE FROM character_abilities WHERE character_id = ${characterId}`,
    ...normalized.customEquipment.map((item) => ensureCustomItem(sql, item)),
  ]);

  for (const [skillId, level] of Object.entries(normalized.skills)) {
    await sql`
      INSERT INTO character_skills (id, character_id, skill_id, level)
      VALUES (${`${characterId}-sk-${skillId}`}, ${characterId}, ${skillId}, ${level})
      ON CONFLICT (character_id, skill_id) DO UPDATE SET level = EXCLUDED.level
    `;
  }
  for (const entry of normalized.inventory) {
    // Itens desconhecidos (não presentes no catálogo) são ignorados para não violar FK.
    await sql`
      INSERT INTO character_items (id, character_id, item_id, quantity, current_armor_rating)
      SELECT ${`${characterId}-it-${entry.itemId}`}, ${characterId}, ci.id,
             ${entry.quantity}, ${normalized.armorRatings[entry.itemId] !== undefined ? num(normalized.armorRatings[entry.itemId]) : null}
      FROM catalog_items ci WHERE ci.id = ${entry.itemId}
      ON CONFLICT (character_id, item_id) DO UPDATE
        SET quantity = EXCLUDED.quantity, current_armor_rating = EXCLUDED.current_armor_rating
    `;
  }
  for (const talent of normalized.talents) {
    const { abilityId, selectedPotency } = await ensureAbility(sql, talent);
    await sql`
      INSERT INTO character_abilities (id, character_id, ability_id, selected_potency, created_at)
      SELECT ${crypto.randomUUID()}, ${characterId}, ab.id, ${selectedPotency}, NOW()
      FROM catalog_abilities ab WHERE ab.id = ${abilityId}
    `;
  }
}

/* -------------------------------------------------------------------------- */
/*  Upload de retrato: URL PUT assinada no R2 (bucket público)                */
/* -------------------------------------------------------------------------- */

const PORTRAIT_MIME_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};
const PORTRAIT_MAX_BYTES = 5 * 1024 * 1024;

async function handlePortraitUploadUrl(
  request: Request,
  env: Env
): Promise<Response> {
  let body: { mimeType?: string; sizeBytes?: number };
  try {
    body = (await request.json()) as { mimeType?: string; sizeBytes?: number };
  } catch {
    return json({ error: 'Corpo inválido.' }, 400);
  }
  const mimeType = String(body.mimeType || '');
  const ext = PORTRAIT_MIME_EXT[mimeType];
  if (!ext) {
    return json(
      { error: 'Tipo de imagem não permitido. Use image/jpeg, image/png ou image/webp.' },
      400
    );
  }
  if (!Number.isFinite(Number(body.sizeBytes)) || Number(body.sizeBytes) <= 0) {
    return json({ error: 'Tamanho do arquivo inválido.' }, 400);
  }
  if (Number(body.sizeBytes) > PORTRAIT_MAX_BYTES) {
    return json({ error: 'Retrato excede o limite de 5 MB.' }, 413);
  }
  const accountId = env.R2_ACCOUNT_ID;
  const accessKeyId = env.R2_ACCESS_KEY_ID;
  const secretAccessKey = env.R2_SECRET_ACCESS_KEY;
  if (!accountId || !accessKeyId || !secretAccessKey) {
    return json({ error: 'R2 não configurado no Worker.' }, 500);
  }
  const bucket = env.R2_PUBLIC_BUCKET || 'argus-public';
  const publicBase = (env.R2_PUBLIC_BASE_URL || 'https://cdn.seudominio.com').replace(
    /\/+$/,
    ''
  );
  const key = `portraits/${crypto.randomUUID()}${ext}`;
  const objectUrl = `https://${accountId}.r2.cloudflarestorage.com/${bucket}/${key}`;

  const client = new AwsClient({
    accessKeyId,
    secretAccessKey,
    service: 's3',
    region: 'auto',
  });
  const signed = await client.sign(
    new Request(objectUrl, {
      method: 'PUT',
      headers: { 'Content-Type': mimeType },
    }),
    { aws: { signQuery: true } }
  );
  return json({
    uploadUrl: signed.url,
    publicUrl: `${publicBase}/${key}`,
    key,
  });
}

/* -------------------------------------------------------------------------- */
/*  Router da API                                                             */
/* -------------------------------------------------------------------------- */

async function handleApi(request: Request, env: Env, sql: Sql): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const method = request.method.toUpperCase();

  if (method === 'OPTIONS') {
    return new Response(null, { status: 204 });
  }
  if (path === '/api/health' && method === 'GET') {
    return json({ service: 'characters', status: 'ok' });
  }

  // Qualquer rota fora de /api/characters é desconhecida neste serviço.
  if (!path.startsWith('/api/characters')) {
    return json({ error: 'Rota não encontrada.' }, 404);
  }

  // POST /api/characters/portrait-upload-url
  if (path === '/api/characters/portrait-upload-url') {
    if (method !== 'POST') return json({ error: 'Método não permitido.' }, 405);
    return handlePortraitUploadUrl(request, env);
  }

  // GET /api/characters
  if (path === '/api/characters' && method === 'GET') {
    try {
      const rows = (await sql`
        SELECT id FROM characters ORDER BY created_at DESC
      `) as unknown as Array<{ id: string }>;
      const sheets = [];
      for (const row of rows) {
        const sheet = await loadCharacter(sql, row.id);
        if (sheet) sheets.push(sheet);
      }
      return json(sheets);
    } catch {
      return json({ error: 'Falha ao carregar personagens.' }, 500);
    }
  }

  // POST /api/characters
  if (path === '/api/characters' && method === 'POST') {
    try {
      const sessionId = getSessionToken(request);
      if (!sessionId) return json({ error: 'Sessão não identificada.' }, 401);
      const body = (await request.json()) as CharacterPayload & { isNpc?: unknown };
      // Segurança: o cliente nunca cria NPC por esta API.
      void body.isNpc;
      const normalized = normalizePayload(body);
      const validation = validateRules(normalized);
      if (validation) return json({ error: validation }, 400);

      const id = crypto.randomUUID();
      const identity = normalized.identity;
      const current = body.current ?? {};
      await sql`
        INSERT INTO characters (
          id, first_name, last_name, archetype, appearance, portrait_url, portrait_filter,
          key_attribute, attr_for, attr_agi, attr_int, attr_pre,
          current_health, max_health, current_stress, current_sanity, max_sanity,
          money_balance, money_spent, notes, pride, pride_used_in_session, flaw,
          dark_secret, dark_secret_hidden, big_dream, equipped_json,
          owner_session_id, created_at, updated_at
        ) VALUES (
          ${id},
          ${str(identity.firstName, 'Novo') || 'Novo'},
          ${str(identity.lastName, 'Investigador') || 'Investigador'},
          ${str(identity.archetype, 'Investigador de Campo') || 'Investigador de Campo'},
          ${str(identity.appearance)},
          ${str(identity.portraitUrl)},
          ${identity.portraitFilter === 'bw' ? 'bw' : 'sepia'},
          ${body.keyAttribute || 'INT'},
          ${normalized.FOR}, ${normalized.AGI}, ${normalized.INT}, ${normalized.PRE},
          ${Math.min(normalized.maxHealth, num(current.health, normalized.maxHealth))},
          ${normalized.maxHealth},
          ${Math.min(6, Math.max(0, num(current.stress, 0)))},
          ${Math.min(normalized.maxSanity, num(current.sanity, normalized.maxSanity))},
          ${normalized.maxSanity},
          ${num(body.moneyBalance, 1000)}, ${num(body.moneySpent, 0)},
          ${str(identity.notes)}, ${str(identity.pride)},
          ${Boolean(identity.prideUsedInSession)},
          ${str(identity.flaw)}, ${str(identity.darkSecret)},
          ${identity.darkSecretHidden === undefined ? true : Boolean(identity.darkSecretHidden)},
          ${str(identity.bigDream)}, ${normalized.equippedJson},
          ${sessionId}, NOW(), NOW()
        )
      `;
      await replaceChildren(sql, id, normalized);
      const sheet = await loadCharacter(sql, id);
      return json(sheet, 201);
    } catch {
      return json({ error: 'Falha ao salvar novo investigador.' }, 500);
    }
  }

  const match = /^\/api\/characters\/([^/]+)$/.exec(path);
  if (match) {
    const id = decodeURIComponent(match[1]);

    if (method === 'GET') {
      try {
        const sheet = await loadCharacter(sql, id);
        if (!sheet) return json({ error: 'Investigador não encontrado.' }, 404);
        return json(sheet);
      } catch {
        return json({ error: 'Falha ao carregar investigador.' }, 500);
      }
    }

    if (method === 'PATCH' || method === 'PUT') {
      try {
        const existingRows = (await sql`
          SELECT * FROM characters WHERE id = ${id} LIMIT 1
        `) as unknown as CharacterRow[];
        const existing = existingRows[0];
        if (!existing) {
          return json({ error: 'Investigador não encontrado.' }, 404);
        }
        const body = (await request.json()) as CharacterPayload & { isNpc?: unknown };
        void body.isNpc;
        const normalized = normalizePayload(body);
        const validation = validateRules(normalized);
        if (validation) return json({ error: validation }, 400);
        const identity = normalized.identity;
        const current = body.current ?? {};
        await sql`
          UPDATE characters SET
            first_name = ${str(identity.firstName, existing.first_name) || existing.first_name},
            last_name = ${identity.lastName === undefined ? existing.last_name : str(identity.lastName)},
            archetype = ${str(identity.archetype, existing.archetype) || existing.archetype},
            appearance = ${str(identity.appearance)},
            portrait_url = ${str(identity.portraitUrl)},
            portrait_filter = ${identity.portraitFilter === 'bw' ? 'bw' : 'sepia'},
            key_attribute = ${body.keyAttribute || 'INT'},
            attr_for = ${normalized.FOR}, attr_agi = ${normalized.AGI},
            attr_int = ${normalized.INT}, attr_pre = ${normalized.PRE},
            current_health = ${Math.min(normalized.maxHealth, Math.max(0, num(current.health, existing.current_health)))},
            max_health = ${normalized.maxHealth},
            current_stress = ${Math.min(6, Math.max(0, num(current.stress, existing.current_stress)))},
            current_sanity = ${Math.min(normalized.maxSanity, Math.max(0, num(current.sanity, existing.current_sanity)))},
            max_sanity = ${normalized.maxSanity},
            money_balance = ${Math.max(0, num(body.moneyBalance, existing.money_balance))},
            money_spent = ${Math.max(0, num(body.moneySpent, existing.money_spent))},
            notes = ${str(identity.notes)}, pride = ${str(identity.pride)},
            pride_used_in_session = ${Boolean(identity.prideUsedInSession)},
            flaw = ${str(identity.flaw)}, dark_secret = ${str(identity.darkSecret)},
            dark_secret_hidden = ${identity.darkSecretHidden === undefined ? true : Boolean(identity.darkSecretHidden)},
            big_dream = ${str(identity.bigDream)},
            equipped_json = ${normalized.equippedJson},
            updated_at = NOW()
          WHERE id = ${id}
        `;
        await replaceChildren(sql, id, normalized);
        const sheet = await loadCharacter(sql, id);
        return json(sheet);
      } catch {
        return json({ error: 'Falha ao atualizar investigador.' }, 500);
      }
    }

    if (method === 'DELETE') {
      try {
        const existingRows = (await sql`
          SELECT id FROM characters WHERE id = ${id} LIMIT 1
        `) as unknown as Array<{ id: string }>;
        if (!existingRows[0]) {
          return json({ error: 'Investigador não encontrado.' }, 404);
        }
        // Tokens de cena e vínculos de campanha usam ON DELETE SET NULL:
        // a integridade é preservada e nenhum NPC desta API é apagado.
        await sql`DELETE FROM characters WHERE id = ${id}`;
        return json({ ok: true });
      } catch {
        return json({ error: 'Falha ao excluir investigador.' }, 500);
      }
    }
  }

  return json({ error: 'Rota não encontrada.' }, 404);
}

export default {
  async fetch(
    request: Request,
    env: Env,
    ctx: { waitUntil: (promise: Promise<unknown>) => void }
  ): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      if (request.method.toUpperCase() === 'OPTIONS') {
        return new Response(null, { status: 204 });
      }
      // Sem conexão HTTP para rotas que não tocam o banco.
      if (url.pathname === '/api/health' && request.method.toUpperCase() === 'GET') {
        return json({ service: 'characters', status: 'ok' });
      }
      const sql = postgres(env.DATABASE_URL, {
        prepare: false,
        max: 1,
        connect_timeout: 10,
        idle_timeout: 20,
      });
      try {
        return await handleApi(request, env, sql);
      } catch {
        return json({ error: 'Erro interno do serviço de personagens.' }, 500);
      } finally {
        ctx.waitUntil(sql.end({ timeout: 5 }).catch(() => undefined));
      }
    }
    return env.ASSETS.fetch(request);
  },
};
