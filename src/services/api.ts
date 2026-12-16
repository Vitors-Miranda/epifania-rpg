import type {
  CatalogTalent,
  CharacterSheetState,
  EquipmentItem,
} from '../types/character';

const API_BASE =
  (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ||
  '/api';

async function requestJson<T>(
  path: string,
  options?: RequestInit
): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
    ...options,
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

export interface CatalogPayload {
  items: EquipmentItem[];
  abilities: CatalogTalent[];
}

export async function checkApiHealth(): Promise<{ ok: boolean }> {
  return requestJson<{ ok: boolean }>('/health');
}

function normalizeEquipmentItem(
  item: EquipmentItem & {
    bonus?: string | null;
    damage?: string | null;
    range?: string | null;
    armor?: string | null;
  }
): EquipmentItem {
  return {
    ...item,
    stats: {
      bonus: item.stats?.bonus ?? item.bonus ?? undefined,
      damage: item.stats?.damage ?? item.damage ?? undefined,
      range: item.stats?.range ?? item.range ?? undefined,
      armor: item.stats?.armor ?? item.armor ?? undefined,
    },
  };
}

export async function fetchCatalog(): Promise<CatalogPayload> {
  const data = await requestJson<CatalogPayload>('/catalog');
  return {
    items: Array.isArray(data.items)
      ? data.items.map(normalizeEquipmentItem)
      : [],
    abilities: Array.isArray(data.abilities) ? data.abilities : [],
  };
}

export async function createCatalogItem(
  item: EquipmentItem
): Promise<EquipmentItem> {
  const created = await requestJson<EquipmentItem>('/catalog/items', {
    method: 'POST',
    body: JSON.stringify(item),
  });
  return normalizeEquipmentItem(created);
}

export async function createCatalogAbility(
  ability: CatalogTalent
): Promise<CatalogTalent> {
  return requestJson<CatalogTalent>('/catalog/abilities', {
    method: 'POST',
    body: JSON.stringify(ability),
  });
}

function normalizeCharacterSheet(
  sheet: CharacterSheetState
): CharacterSheetState {
  return {
    ...sheet,
    skills: sheet.skills ?? {},
    talents: Array.isArray(sheet.talents) ? sheet.talents : [],
    customEquipment: Array.isArray(sheet.customEquipment)
      ? sheet.customEquipment.map(normalizeEquipmentItem)
      : [],
    inventory: Array.isArray(sheet.inventory) ? sheet.inventory : [],
    armorRatings: sheet.armorRatings ?? {},
  };
}

export async function fetchCharacters(): Promise<CharacterSheetState[]> {
  const list = await requestJson<CharacterSheetState[]>('/characters');
  return list.map(normalizeCharacterSheet);
}

export async function fetchCharacter(id: string): Promise<CharacterSheetState> {
  const char = await requestJson<CharacterSheetState>(`/characters/${id}`);
  return normalizeCharacterSheet(char);
}

export async function createCharacter(
  sheet: CharacterSheetState
): Promise<CharacterSheetState> {
  const created = await requestJson<CharacterSheetState>('/characters', {
    method: 'POST',
    body: JSON.stringify(sheet),
  });
  return normalizeCharacterSheet(created);
}

export async function updateCharacter(
  id: string,
  sheet: CharacterSheetState
): Promise<CharacterSheetState> {
  const updated = await requestJson<CharacterSheetState>(`/characters/${id}`, {
    method: 'PUT',
    body: JSON.stringify(sheet),
  });
  return normalizeCharacterSheet(updated);
}

export async function deleteCharacter(id: string): Promise<void> {
  await requestJson<{ ok: boolean }>(`/characters/${id}`, {
    method: 'DELETE',
  });
}
