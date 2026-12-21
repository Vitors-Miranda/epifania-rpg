import type {
  Campaign,
  CampaignMapSnapshot,
  CampaignNote,
  CampaignRole,
} from '../types/campaign';
import type {
  CatalogTalent,
  CharacterSheetState,
  EquipmentItem,
} from '../types/character';
import type { TacticalMapState } from '../components/tactical-map/types';

const API_BASE =
  (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ||
  '/api';

const SESSION_KEY = 'epifania_session_id';
const DISPLAY_NAME_KEY = 'epifania_display_name';

let activeCampaignIdContext: string | null = null;

export function getSessionId(): string {
  try {
    let existing = window.sessionStorage.getItem(SESSION_KEY);
    if (!existing) {
      existing = `sess-${Date.now().toString(36)}-${Math.random()
        .toString(36)
        .slice(2, 8)}`;
      window.sessionStorage.setItem(SESSION_KEY, existing);
    }
    return existing;
  } catch {
    return 'sess-fallback';
  }
}

export function getStoredDisplayName(): string {
  try {
    return window.sessionStorage.getItem(DISPLAY_NAME_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredDisplayName(name: string): void {
  try {
    window.sessionStorage.setItem(DISPLAY_NAME_KEY, name);
  } catch {
    // ignore
  }
}

export function setActiveCampaignContext(campaignId: string | null): void {
  activeCampaignIdContext = campaignId;
}

async function requestJson<T>(
  path: string,
  options?: RequestInit
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-session-id': getSessionId(),
  };

  if (activeCampaignIdContext) {
    headers['x-campaign-id'] = activeCampaignIdContext;
  }

  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      ...headers,
      ...(options?.headers as Record<string, string> | undefined),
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

export async function fetchCharacters(
  campaignId?: string
): Promise<CharacterSheetState[]> {
  const qs = campaignId
    ? `?campaignId=${encodeURIComponent(campaignId)}`
    : '';
  const list = await requestJson<CharacterSheetState[]>(`/characters${qs}`);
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

// ============================================================================
// CAMPANHAS, LOBBY, NOTAS & MAPA TÁTICO
// ============================================================================

export async function fetchCampaigns(): Promise<Campaign[]> {
  return requestJson<Campaign[]>('/campaigns');
}

export async function createCampaign(payload: {
  name: string;
  displayName: string;
  joinAs?: CampaignRole;
}): Promise<Campaign> {
  return requestJson<Campaign>('/campaigns', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchCampaignByCode(code: string): Promise<Campaign> {
  return requestJson<Campaign>(
    `/campaigns/code/${encodeURIComponent(code.trim().toUpperCase())}`
  );
}

export async function fetchCampaign(id: string): Promise<Campaign> {
  return requestJson<Campaign>(`/campaigns/${id}`);
}

export async function joinCampaign(
  campaignId: string,
  payload: {
    displayName: string;
    role: CampaignRole;
    slotIndex?: number;
  }
): Promise<Campaign> {
  return requestJson<Campaign>(`/campaigns/${campaignId}/join`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateMyCampaignMember(
  campaignId: string,
  patch: {
    displayName?: string;
    role?: CampaignRole;
    slotIndex?: number;
    isReady?: boolean;
    characterId?: string | null;
  }
): Promise<Campaign> {
  return requestJson<Campaign>(`/campaigns/${campaignId}/members/me`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export async function leaveCampaign(campaignId: string): Promise<void> {
  await requestJson<{ ok: boolean }>(`/campaigns/${campaignId}/leave`, {
    method: 'POST',
  });
}

export async function startCampaign(campaignId: string): Promise<Campaign> {
  return requestJson<Campaign>(`/campaigns/${campaignId}/start`, {
    method: 'POST',
  });
}

export async function fetchCampaignMap(
  campaignId: string
): Promise<CampaignMapSnapshot> {
  return requestJson<CampaignMapSnapshot>(`/campaigns/${campaignId}/map`);
}

export async function saveCampaignMap(
  campaignId: string,
  stateJson: TacticalMapState
): Promise<CampaignMapSnapshot> {
  return requestJson<CampaignMapSnapshot>(`/campaigns/${campaignId}/map`, {
    method: 'PUT',
    body: JSON.stringify({ stateJson }),
  });
}

export async function fetchMyCampaignNote(
  campaignId: string
): Promise<CampaignNote> {
  return requestJson<CampaignNote>(`/campaigns/${campaignId}/notes/me`);
}

export async function saveMyCampaignNote(
  campaignId: string,
  content: string
): Promise<CampaignNote> {
  return requestJson<CampaignNote>(`/campaigns/${campaignId}/notes/me`, {
    method: 'PUT',
    body: JSON.stringify({ content }),
  });
}

export interface CampaignStreamHandlers {
  onLobbyUpdated?: (campaign: Campaign) => void;
  onCampaignStarted?: (campaign: Campaign) => void;
  onMapUpdated?: (snapshot: CampaignMapSnapshot) => void;
  onCharacterUpdated?: (payload: {
    characterId: string;
    character: CharacterSheetState;
  }) => void;
}

export function subscribeToCampaignEvents(
  campaignId: string,
  handlers: CampaignStreamHandlers
): () => void {
  const sessionId = encodeURIComponent(getSessionId());
  const source = new EventSource(
    `${API_BASE}/campaigns/${campaignId}/events?sessionId=${sessionId}`
  );

  source.addEventListener('lobby_updated', (ev) => {
    try {
      const parsed = JSON.parse((ev as MessageEvent).data) as Campaign;
      handlers.onLobbyUpdated?.(parsed);
    } catch {
      // ignore
    }
  });

  source.addEventListener('campaign_started', (ev) => {
    try {
      const parsed = JSON.parse((ev as MessageEvent).data) as Campaign;
      handlers.onCampaignStarted?.(parsed);
    } catch {
      // ignore
    }
  });

  source.addEventListener('map_updated', (ev) => {
    try {
      const parsed = JSON.parse((ev as MessageEvent).data) as CampaignMapSnapshot;
      handlers.onMapUpdated?.(parsed);
    } catch {
      // ignore
    }
  });

  source.addEventListener('character_updated', (ev) => {
    try {
      const parsed = JSON.parse((ev as MessageEvent).data) as {
        characterId: string;
        character: CharacterSheetState;
      };
      handlers.onCharacterUpdated?.({
        ...parsed,
        character: normalizeCharacterSheet(parsed.character),
      });
    } catch {
      // ignore
    }
  });

  return () => {
    source.close();
  };
}
