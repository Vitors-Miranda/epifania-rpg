/**
 * URLs públicas da arquitetura híbrida.
 * NUNCA coloque segredos, tokens R2 ou senhas em variáveis VITE_*.
 *
 * - Caracteres (24/7 no Cloudflare): VITE_CHARACTERS_API_URL (vazio => /api).
 * - Mesa ao vivo (Tunnel local): VITE_TABLE_API_URL (vazio => mesma origem /api).
 */
const stripTrailingSlash = (value: string | undefined | null): string =>
  (value ?? '').trim().replace(/\/+$/, '');

/**
 * Normaliza uma base HTTP para incluir exatamente um `/api` no final.
 * Aceita `/api`, `https://host`, `https://host/` ou `https://host/api/`.
 */
export function normalizeApiBase(value: string | undefined | null): string {
  const clean = stripTrailingSlash(value);
  if (!clean) return '';
  return /\/api$/i.test(clean) ? clean : `${clean}/api`;
}

const rawCharacters = stripTrailingSlash(
  import.meta.env.VITE_CHARACTERS_API_URL as string | undefined
);
const rawTable = stripTrailingSlash(
  import.meta.env.VITE_TABLE_API_URL as string | undefined
);

/** Origem da API de fichas (sem /api; vazio significa mesma origem). */
export const CHARACTERS_API_ORIGIN = rawCharacters.replace(/\/api$/i, '');

/** Base HTTP da API de fichas (sempre inclui exatamente um /api). */
export const CHARACTERS_API_BASE = normalizeApiBase(rawCharacters) || '/api';

/** Origem da API da mesa (ex.: https://mesa.seudominio.com); vazio = mesma origem. */
export const TABLE_API_ORIGIN = rawTable.replace(/\/api$/i, '');

/** Base HTTP da API da mesa (sempre inclui exatamente um /api). */
export const TABLE_API_BASE = normalizeApiBase(rawTable) || '/api';

/** URL do health check da mesa ao vivo. */
export const TABLE_HEALTH_URL = `${TABLE_API_BASE}/health`;

/** Tempo máximo do ping da mesa (ms) e intervalo entre verificações (ms). */
export const TABLE_PING_TIMEOUT_MS = 2500;
export const TABLE_PING_INTERVAL_MS = 20000;
/** Intervalo maior quando a mesa está offline (evita retries agressivos). */
export const TABLE_PING_OFFLINE_INTERVAL_MS = 60000;

/**
 * Converte URLs relativas `/api/...` guardadas no banco para a origem da mesa
 * (necessário no modo híbrido, em que o frontend fica em outro subdomínio).
 */
export function resolveTableApiUrl(url: string): string {
  if (!rawTable) return url;
  if (!url.startsWith('/api/')) return url;
  return `${TABLE_API_BASE}${url.slice('/api'.length)}`;
}
