/**
 * Compatibilidade: os clientes foram separados em
 * - `src/lib/api/charactersApi.ts` (serviço 24/7 de fichas)
 * - `src/lib/api/tableApi.ts` (mesa ao vivo via Tunnel)
 */
export * from '../lib/api/tableApi';
export {
  checkCharactersHealth,
  fetchCharacters,
  fetchCharacter,
  createCharacter,
  updateCharacter,
  deleteCharacter,
  fetchCatalogGifts,
  fetchCatalogEquipment,
  requestPortraitUploadUrl,
  uploadCharacterPortrait,
  normalizeCharacterSheet,
  PORTRAIT_ALLOWED_MIME,
  PORTRAIT_MAX_BYTES,
  type PortraitUploadTicket,
  type CatalogPayload,
} from '../lib/api/charactersApi';
