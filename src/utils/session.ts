/**
 * Sessão persistente do jogador (sem login).
 *
 * O token fica no localStorage (`argus_session_token`) para sobreviver ao
 * fechamento do navegador. É ele que identifica o CampaignMember do usuário
 * (papel, slot e investigador vinculado) no backend.
 */

const SESSION_TOKEN_KEY = 'argus_session_token';
const LEGACY_SESSION_KEY = 'epifania_session_id';
const LAST_CAMPAIGN_KEY = 'argus_last_campaign_id';
const TAB_ID_KEY = 'argus_tab_id';
const GM_TOKENS_KEY = 'argus_gm_tokens';
const ACTIVE_AGENT_KEY = 'argus_active_agent_id';
const AGENTS_CACHE_KEY = 'argus_agents_cache_v1';

let memoryToken: string | null = null;
/** Fallback seguro quando sessionStorage está bloqueado: aba distinta em memória. */
let memoryTabId: string | null = null;

/** Gera um UUID v4 (crypto.randomUUID com fallback para navegadores antigos). */
function generateUuidV4(): string {
  const cryptoApi = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;

  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    try {
      return cryptoApi.randomUUID();
    } catch {
      // segue para o fallback
    }
  }

  const bytes = new Uint8Array(16);
  if (cryptoApi && typeof cryptoApi.getRandomValues === 'function') {
    cryptoApi.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  // Versão 4 e variante RFC 4122
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0'));
  return [
    hex.slice(0, 4).join(''),
    hex.slice(4, 6).join(''),
    hex.slice(6, 8).join(''),
    hex.slice(8, 10).join(''),
    hex.slice(10, 16).join(''),
  ].join('-');
}

/** Recupera (ou cria) o token de sessão persistente do usuário. */
export function getSessionToken(): string {
  if (memoryToken) return memoryToken;

  try {
    const stored = window.localStorage.getItem(SESSION_TOKEN_KEY);
    if (stored && stored.trim()) {
      memoryToken = stored.trim();
      return memoryToken;
    }

    // Migração: aproveita a sessão da aba atual para não perder vínculos já criados
    let legacy: string | null = null;
    try {
      legacy = window.sessionStorage.getItem(LEGACY_SESSION_KEY);
    } catch {
      legacy = null;
    }

    const token =
      legacy && legacy.trim() && legacy.trim() !== 'sess-fallback'
        ? legacy.trim()
        : generateUuidV4();

    window.localStorage.setItem(SESSION_TOKEN_KEY, token);
    memoryToken = token;
    return token;
  } catch {
    // localStorage indisponível (modo restrito): token apenas em memória
    memoryToken = generateUuidV4();
    return memoryToken;
  }
}

/** Última campanha aberta por este usuário (para retomar ao reabrir o app). */
export function getLastCampaignId(): string | null {
  try {
    const stored = window.localStorage.getItem(LAST_CAMPAIGN_KEY);
    return stored && stored.trim() ? stored.trim() : null;
  } catch {
    return null;
  }
}

export function setLastCampaignId(campaignId: string | null): void {
  try {
    if (campaignId) {
      window.localStorage.setItem(LAST_CAMPAIGN_KEY, campaignId);
    } else {
      window.localStorage.removeItem(LAST_CAMPAIGN_KEY);
    }
  } catch {
    // ignore
  }
}

/**
 * Identificador do cliente = token do dispositivo + ID da aba (sessionStorage).
 * Distingue abas do mesmo navegador para a trava de sessão única por Agente.
 */
export function getClientId(): string {
  const base = getSessionToken();
  let tabId: string | null = null;
  try {
    tabId = window.sessionStorage.getItem(TAB_ID_KEY);
    if (!tabId) {
      const cryptoApi = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;
      tabId =
        cryptoApi && typeof cryptoApi.randomUUID === 'function'
          ? cryptoApi.randomUUID()
          : generateUuidV4();
      window.sessionStorage.setItem(TAB_ID_KEY, tabId);
    }
  } catch {
    if (!memoryTabId) memoryTabId = generateUuidV4();
    tabId = memoryTabId;
  }
  return `${base}|${tabId}`;
}

// ---------------------------------------------------------------------------
// GM TOKEN (um por campanha, guardado no localStorage deste navegador)
// ---------------------------------------------------------------------------

function readGmTokens(): Record<string, string> {
  try {
    const raw = window.localStorage.getItem(GM_TOKENS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function writeGmTokens(tokens: Record<string, string>): void {
  try {
    window.localStorage.setItem(GM_TOKENS_KEY, JSON.stringify(tokens));
  } catch {
    // ignore
  }
}

export function getGmToken(campaignId: string | null | undefined): string | null {
  if (!campaignId) return null;
  const token = readGmTokens()[campaignId];
  return token && token.trim() ? token : null;
}

export function setGmToken(campaignId: string, token: string): void {
  const tokens = readGmTokens();
  tokens[campaignId] = token;
  writeGmTokens(tokens);
}

export function clearGmToken(campaignId: string): void {
  const tokens = readGmTokens();
  if (!(campaignId in tokens)) return;
  delete tokens[campaignId];
  writeGmTokens(tokens);
}

// ---------------------------------------------------------------------------
// AGENTE ATIVO + CACHE LOCAL DAS FICHAS
// ---------------------------------------------------------------------------

export function getActiveAgentId(): string | null {
  try {
    const stored = window.localStorage.getItem(ACTIVE_AGENT_KEY);
    return stored && stored.trim() ? stored.trim() : null;
  } catch {
    return null;
  }
}

export function setActiveAgentId(agentId: string | null): void {
  try {
    if (agentId) {
      window.localStorage.setItem(ACTIVE_AGENT_KEY, agentId);
    } else {
      window.localStorage.removeItem(ACTIVE_AGENT_KEY);
    }
  } catch {
    // ignore
  }
}

/** Cache local da última lista de Agentes (reconexão rápida / modo offline). */
export function cacheAgents(agents: unknown[]): void {
  try {
    window.localStorage.setItem(AGENTS_CACHE_KEY, JSON.stringify(agents));
  } catch {
    // ignore
  }
}

export function readCachedAgents<T>(): T[] {
  try {
    const raw = window.localStorage.getItem(AGENTS_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}
