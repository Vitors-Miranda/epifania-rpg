import type { CharacterSheetState, EquipmentItem } from '../types/character';
import {
  migrateSkillKeys,
  normalizeTalentFixedCost,
} from './yzeCalculations';

function normalizeLegacyEquipment(item: EquipmentItem): EquipmentItem {
  const legacyCategory = (item as { category?: string }).category;
  return {
    ...item,
    category:
      legacyCategory === 'Investigação e Sobrevivência'
        ? 'Equipamentos'
        : item.category,
  };
}

/** Migra rascunhos antigos salvos no localStorage para o modelo atual. */
function normalizeLegacyDraft(sheet: CharacterSheetState): CharacterSheetState {
  return {
    ...sheet,
    skills: migrateSkillKeys(sheet.skills),
    talents: Array.isArray(sheet.talents)
      ? sheet.talents.map((t) => normalizeTalentFixedCost(t))
      : [],
    customEquipment: Array.isArray(sheet.customEquipment)
      ? sheet.customEquipment.map(normalizeLegacyEquipment)
      : [],
  };
}

/**
 * Rascunhos locais do catálogo de Personagens.
 * Usados quando o backend está indisponível ou quando o usuário quer manter
 * um personagem só neste navegador, sem vínculo com campanha.
 */
const DRAFTS_KEY = 'argus_catalog_drafts_v1';
const LOCAL_ID_PREFIX = 'local-';

export function isLocalDraftId(id: string | null | undefined): boolean {
  return Boolean(id && id.startsWith(LOCAL_ID_PREFIX));
}

export function createLocalDraftId(): string {
  const cryptoApi = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;
  const suffix =
    cryptoApi && typeof cryptoApi.randomUUID === 'function'
      ? cryptoApi.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `${LOCAL_ID_PREFIX}${suffix}`;
}

export function loadLocalDrafts(): CharacterSheetState[] {
  try {
    const raw = window.localStorage.getItem(DRAFTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? (parsed as CharacterSheetState[]).map(normalizeLegacyDraft)
      : [];
  } catch {
    return [];
  }
}

function writeLocalDrafts(drafts: CharacterSheetState[]): void {
  try {
    window.localStorage.setItem(DRAFTS_KEY, JSON.stringify(drafts));
  } catch {
    // ignore
  }
}

/** Cria ou atualiza um rascunho local e devolve a ficha com id definido. */
export function saveLocalDraft(sheet: CharacterSheetState): CharacterSheetState {
  const id = sheet.id && isLocalDraftId(sheet.id) ? sheet.id : createLocalDraftId();
  const stored: CharacterSheetState = {
    ...normalizeLegacyDraft(sheet),
    id,
    lastSavedAt: new Date().toISOString(),
  };
  const drafts = loadLocalDrafts();
  const idx = drafts.findIndex((d) => d.id === id);
  if (idx >= 0) {
    drafts[idx] = stored;
  } else {
    drafts.unshift(stored);
  }
  writeLocalDrafts(drafts);
  return stored;
}

export function deleteLocalDraft(id: string): void {
  writeLocalDrafts(loadLocalDrafts().filter((d) => d.id !== id));
}
