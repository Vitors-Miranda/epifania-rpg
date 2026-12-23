import type {
  Campaign,
  CampaignMapSnapshot,
  CampaignNote,
  CampaignRole,
  GmAccessResult,
  GmSecretNote,
  PendingGrant,
  SendGrantRequest,
} from '../types/campaign';
import type {
  CatalogTalent,
  CharacterSheetState,
  EquipmentItem,
} from '../types/character';
import type { TacticalMapState } from '../components/tactical-map/types';
import type {
  SceneListResponse,
  SceneTokenInfo,
  SceneTokenKind,
  TacticalScene,
} from '../types/scene';
import type {
  MusicCategory,
  MusicTrackInfo,
  SystemAudioState,
} from '../types/audio';
import type {
  EvidenceBoardData,
  EvidenceDocument,
  EvidenceEdge,
  EvidenceNode,
  EvidenceNodeKind,
} from '../types/evidence';
import {
  getClientId,
  getGmToken,
  getSessionToken,
  setGmToken,
} from '../utils/session';

const API_BASE =
  (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ||
  '/api';

const DISPLAY_NAME_KEY = 'argus_display_name';
const LEGACY_DISPLAY_NAME_KEY = 'epifania_display_name';

let activeCampaignIdContext: string | null = null;

/** Token persistente (localStorage) que identifica o usuário sem login. */
export function getSessionId(): string {
  return getSessionToken();
}

export function getStoredDisplayName(): string {
  try {
    const stored = window.localStorage.getItem(DISPLAY_NAME_KEY);
    if (stored !== null) return stored;
    // Migração do nome salvo antigamente por aba
    return window.sessionStorage.getItem(LEGACY_DISPLAY_NAME_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredDisplayName(name: string): void {
  try {
    window.localStorage.setItem(DISPLAY_NAME_KEY, name);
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
  const token = getSessionToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-session-token': token,
    // Compatibilidade com versões anteriores do servidor
    'x-session-id': token,
    'x-client-id': getClientId(),
  };

  if (activeCampaignIdContext) {
    headers['x-campaign-id'] = activeCampaignIdContext;
    const gmToken = getGmToken(activeCampaignIdContext);
    if (gmToken) headers['x-gm-token'] = gmToken;
  }

  const response = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    ...options,
    headers: {
      ...headers,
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

/** Assume a posse do Agente neste navegador (troca de dispositivo). */
export async function claimCharacter(id: string): Promise<CharacterSheetState> {
  const claimed = await requestJson<CharacterSheetState>(
    `/characters/${id}/claim`,
    { method: 'POST' }
  );
  return normalizeCharacterSheet(claimed);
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
  gmPass?: string;
  characterId?: string;
}): Promise<Campaign> {
  return requestJson<Campaign>('/campaigns', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// ============================================================================
// ADMIN UNIVERSAL (MESTRE) — cookie HttpOnly
// ============================================================================

export async function adminLogin(
  password: string
): Promise<{ isMaster: boolean }> {
  return requestJson<{ isMaster: boolean }>('/admin/login', {
    method: 'POST',
    body: JSON.stringify({ password }),
  });
}

export async function adminLogout(): Promise<{ isMaster: boolean }> {
  return requestJson<{ isMaster: boolean }>('/admin/logout', { method: 'POST' });
}

export async function fetchAdminMe(): Promise<boolean> {
  try {
    const res = await requestJson<{ isMaster: boolean }>('/admin/me');
    return Boolean(res.isMaster);
  } catch {
    return false;
  }
}

export async function renameCampaign(id: string, name: string): Promise<Campaign> {
  return requestJson<Campaign>(`/campaigns/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ name }),
  });
}

export async function deleteCampaign(id: string): Promise<void> {
  await requestJson<{ ok: boolean }>(`/campaigns/${id}`, { method: 'DELETE' });
}

/** Vínculo silencioso: assume um investigador e entra na mesa (transação no servidor). */
export async function selectCampaignCharacter(
  campaignId: string,
  campaignCharacterId: string,
  displayName?: string
): Promise<Campaign> {
  return requestJson<Campaign>(`/campaigns/${campaignId}/select-character`, {
    method: 'POST',
    body: JSON.stringify({ campaignCharacterId, displayName }),
  });
}

export interface CampaignPresenceEntry {
  memberId: string;
  campaignCharacterId: string;
  name: string;
  archetype: string;
  portraitUrl: string;
  portraitFilter: 'sepia' | 'bw';
  slotIndex: number;
  online: boolean;
  lastSeenAt: string | null;
  isMe: boolean;
}

export async function fetchCampaignPresence(
  campaignId: string
): Promise<CampaignPresenceEntry[]> {
  return requestJson<CampaignPresenceEntry[]>(
    `/campaigns/${campaignId}/presence`
  );
}

export async function sendCampaignPresence(campaignId: string): Promise<void> {
  try {
    await requestJson<{ ok: boolean }>(`/campaigns/${campaignId}/presence`, {
      method: 'POST',
    });
  } catch {
    // silencioso: presença é leve
  }
}

export async function fetchCampaignByCode(code: string): Promise<Campaign> {
  return requestJson<Campaign>(
    `/campaigns/code/${encodeURIComponent(code.trim().toUpperCase())}`
  );
}

export async function fetchCampaign(id: string): Promise<Campaign> {
  return requestJson<Campaign>(`/campaigns/${id}`);
}

// ============================================================================
// PERSONAGENS DA CAMPANHA (CÓPIA POR SNAPSHOT)
// ============================================================================

export async function fetchCampaignCharacters(
  campaignId: string
): Promise<CharacterSheetState[]> {
  const list = await requestJson<CharacterSheetState[]>(
    `/campaigns/${campaignId}/characters`,
    { headers: gmHeaders(campaignId) }
  );
  return list.map(normalizeCharacterSheet);
}

export async function fetchCampaignCharacter(
  campaignId: string,
  instanceId: string
): Promise<CharacterSheetState> {
  const char = await requestJson<CharacterSheetState>(
    `/campaigns/${campaignId}/characters/${instanceId}`,
    { headers: gmHeaders(campaignId) }
  );
  return normalizeCharacterSheet(char);
}

export async function createCampaignCharacter(
  campaignId: string,
  payload: {
    snapshot?: CharacterSheetState;
    sourceCharacterId?: string;
    isNpc?: boolean;
  }
): Promise<CharacterSheetState> {
  const created = await requestJson<CharacterSheetState>(
    `/campaigns/${campaignId}/characters`,
    {
      method: 'POST',
      headers: gmHeaders(campaignId),
      body: JSON.stringify(payload),
    }
  );
  return normalizeCharacterSheet(created);
}

export async function updateCampaignCharacter(
  campaignId: string,
  instanceId: string,
  sheet: CharacterSheetState
): Promise<CharacterSheetState> {
  const updated = await requestJson<CharacterSheetState>(
    `/campaigns/${campaignId}/characters/${instanceId}`,
    {
      method: 'PUT',
      headers: gmHeaders(campaignId),
      body: JSON.stringify({ snapshot: sheet }),
    }
  );
  return normalizeCharacterSheet(updated);
}

export async function deleteCampaignCharacter(
  campaignId: string,
  instanceId: string
): Promise<void> {
  await requestJson<{ ok: boolean }>(
    `/campaigns/${campaignId}/characters/${instanceId}`,
    { method: 'DELETE', headers: gmHeaders(campaignId) }
  );
}

export async function joinCampaign(
  campaignId: string,
  payload: {
    displayName?: string;
    role?: CampaignRole;
    slotIndex?: number;
    characterId?: string;
    campaignCharacterId?: string;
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
    headers: gmHeaders(campaignId),
  });
}

// ============================================================================
// MESTRE: CHAVE/PIN, GM TOKEN, NPCs E ANOTAÇÕES SECRETAS
// ============================================================================

/** Cabeçalhos com o gm_token da campanha (quando este navegador já tem um). */
function gmHeaders(campaignId: string): Record<string, string> {
  const token = getGmToken(campaignId);
  return token ? { 'x-gm-token': token } : {};
}

/**
 * Valida a chave/PIN do Mestre no backend, que emite um novo gm_token e
 * sobrescreve qualquer sessão de Mestre anterior. Guarda o token localmente.
 */
export async function requestGmAccess(
  campaignId: string,
  pass: string
): Promise<Campaign> {
  const result = await requestJson<GmAccessResult>(
    `/campaigns/${campaignId}/gm-access`,
    {
      method: 'POST',
      body: JSON.stringify({ pass }),
    }
  );
  setGmToken(campaignId, result.gmToken);
  return result.campaign;
}

export async function changeGmPass(
  campaignId: string,
  currentPass: string,
  newPass: string
): Promise<void> {
  await requestJson<{ ok: boolean }>(`/campaigns/${campaignId}/gm-pass`, {
    method: 'PUT',
    headers: gmHeaders(campaignId),
    body: JSON.stringify({ currentPass, newPass }),
  });
}

/** Renova a trava do Agente nesta campanha (heartbeat). */
export async function heartbeatCampaignSession(
  campaignId: string
): Promise<{ ok: boolean; expiresAt: string }> {
  return requestJson<{ ok: boolean; expiresAt: string }>(
    `/campaigns/${campaignId}/session/heartbeat`,
    { method: 'POST' }
  );
}

/** Libera imediatamente a trava do Agente (saída explícita da aba). */
export async function releaseCampaignSession(
  campaignId: string
): Promise<void> {
  try {
    await fetch(`${API_BASE}/campaigns/${campaignId}/session/release`, {
      method: 'POST',
      keepalive: true,
      headers: {
        'Content-Type': 'application/json',
        'x-session-token': getSessionToken(),
        'x-client-id': getClientId(),
      },
    });
  } catch {
    // ignore
  }
}

// ============================================================================
// PENDÊNCIAS / RECOMPENSAS DO MESTRE (pending_grants)
// ============================================================================

export async function fetchPendingGrants(
  campaignId: string
): Promise<PendingGrant[]> {
  return requestJson<PendingGrant[]>(`/campaigns/${campaignId}/grants`, {
    headers: gmHeaders(campaignId),
  });
}

export async function sendPendingGrants(
  campaignId: string,
  payload: SendGrantRequest
): Promise<PendingGrant[]> {
  return requestJson<PendingGrant[]>(`/campaigns/${campaignId}/grants`, {
    method: 'POST',
    headers: gmHeaders(campaignId),
    body: JSON.stringify(payload),
  });
}

export async function acceptPendingGrant(
  campaignId: string,
  grantId: string
): Promise<{ grant: PendingGrant; character: CharacterSheetState }> {
  const res = await requestJson<{
    grant: PendingGrant;
    character: CharacterSheetState;
  }>(`/campaigns/${campaignId}/grants/${grantId}/accept`, {
    method: 'POST',
    headers: gmHeaders(campaignId),
  });
  return { grant: res.grant, character: normalizeCharacterSheet(res.character) };
}

export async function dismissPendingGrant(
  campaignId: string,
  grantId: string
): Promise<{ grant: PendingGrant }> {
  return requestJson<{ grant: PendingGrant }>(
    `/campaigns/${campaignId}/grants/${grantId}/dismiss`,
    { method: 'POST', headers: gmHeaders(campaignId) }
  );
}

export async function fetchGmSecretNote(
  campaignId: string
): Promise<GmSecretNote> {
  return requestJson<GmSecretNote>(`/campaigns/${campaignId}/notes/gm`, {
    headers: gmHeaders(campaignId),
  });
}

export async function saveGmSecretNote(
  campaignId: string,
  content: string
): Promise<GmSecretNote> {
  return requestJson<GmSecretNote>(`/campaigns/${campaignId}/notes/gm`, {
    method: 'PUT',
    headers: gmHeaders(campaignId),
    body: JSON.stringify({ content }),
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
    headers: gmHeaders(campaignId),
    body: JSON.stringify({ stateJson }),
  });
}

// ============================================================================
// SISTEMA DE CENAS DO MAPA TÁTICO
// ============================================================================
export async function fetchScenes(campaignId: string): Promise<SceneListResponse> {
  return requestJson<SceneListResponse>(`/campaigns/${campaignId}/scenes`, {
    headers: gmHeaders(campaignId),
  });
}

export async function fetchActiveScene(campaignId: string): Promise<TacticalScene> {
  return requestJson<TacticalScene>(`/campaigns/${campaignId}/scenes/active`);
}

export async function fetchScene(sceneId: string): Promise<TacticalScene> {
  return requestJson<TacticalScene>(`/scenes/${sceneId}`);
}

export async function createScene(
  campaignId: string,
  payload: Record<string, unknown>
): Promise<TacticalScene> {
  return requestJson<TacticalScene>(`/campaigns/${campaignId}/scenes`, {
    method: 'POST',
    headers: gmHeaders(campaignId),
    body: JSON.stringify(payload),
  });
}

export async function updateScene(
  sceneId: string,
  payload: Record<string, unknown>
): Promise<TacticalScene> {
  return requestJson<TacticalScene>(`/scenes/${sceneId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function duplicateScene(sceneId: string): Promise<TacticalScene> {
  return requestJson<TacticalScene>(`/scenes/${sceneId}/duplicate`, {
    method: 'POST',
  });
}

export async function resetSceneFog(
  sceneId: string,
  mode: 'cover' | 'reveal'
): Promise<TacticalScene> {
  return requestJson<TacticalScene>(`/scenes/${sceneId}/reset-fog`, {
    method: 'POST',
    body: JSON.stringify({ mode }),
  });
}

export async function deleteScene(
  sceneId: string
): Promise<{ deletedId: string; activeSceneId: string }> {
  return requestJson<{ deletedId: string; activeSceneId: string }>(
    `/scenes/${sceneId}`,
    { method: 'DELETE' }
  );
}

export async function activateScene(
  campaignId: string,
  sceneId: string
): Promise<{ campaignId: string; activeSceneId: string; scene: TacticalScene }> {
  return requestJson<{ campaignId: string; activeSceneId: string; scene: TacticalScene }>(
    `/campaigns/${campaignId}/scenes/${sceneId}/activate`,
    { method: 'POST', headers: gmHeaders(campaignId) }
  );
}

export interface CreateSceneTokenInput {
  kind?: SceneTokenKind;
  label?: string;
  imageUrl?: string | null;
  characterId?: string | null;
  campaignCharacterId?: string | null;
  x?: number;
  y?: number;
  rotation?: number;
  size?: number;
  isHidden?: boolean;
  isLocked?: boolean;
}

export async function createSceneToken(
  sceneId: string,
  input: CreateSceneTokenInput
): Promise<SceneTokenInfo> {
  return requestJson<SceneTokenInfo>(`/scenes/${sceneId}/tokens`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function summonParty(
  sceneId: string,
  x: number,
  y: number
): Promise<{ added: number; tokens: SceneTokenInfo[] }> {
  return requestJson<{ added: number; tokens: SceneTokenInfo[] }>(
    `/scenes/${sceneId}/tokens/summon-party`,
    { method: 'POST', body: JSON.stringify({ x, y }) }
  );
}

export async function updateSceneToken(
  sceneId: string,
  tokenId: string,
  input: Partial<CreateSceneTokenInput> & { sizeInCells?: number }
): Promise<SceneTokenInfo> {
  return requestJson<SceneTokenInfo>(`/scenes/${sceneId}/tokens/${tokenId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export async function deleteSceneToken(
  sceneId: string,
  tokenId: string
): Promise<{ deletedId: string }> {
  return requestJson<{ deletedId: string }>(
    `/scenes/${sceneId}/tokens/${tokenId}`,
    { method: 'DELETE' }
  );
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
  onCharactersUpdated?: (payload: {
    type?: string;
    campaignCharacterId?: string;
  }) => void;
  onGmUpdated?: (payload: { type: 'npcs' | 'gm_notes' }) => void;
  onGrantsUpdated?: (payload: {
    type?: string;
    grantId?: string;
    campaignCharacterIds?: string[];
  }) => void;
  onEvidenceUpdated?: (payload: { type?: string }) => void;
  onSceneChanged?: (payload: { campaignId?: string; sceneId?: string; activeSceneId?: string }) => void;
  onSceneUpdated?: (payload: { sceneId?: string }) => void;
}

export function subscribeToCampaignEvents(
  campaignId: string,
  handlers: CampaignStreamHandlers
): () => void {
  const sessionId = encodeURIComponent(getSessionToken());
  const source = new EventSource(
    `${API_BASE}/campaigns/${campaignId}/events?sessionToken=${sessionId}&sessionId=${sessionId}`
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

  source.addEventListener('scene:changed', (ev) => {
    try {
      const parsed = JSON.parse((ev as MessageEvent).data) as {
        campaignId?: string;
        sceneId?: string;
        activeSceneId?: string;
      };
      handlers.onSceneChanged?.(parsed);
    } catch {
      handlers.onSceneChanged?.({});
    }
  });

  source.addEventListener('scene_updated', (ev) => {
    try {
      const parsed = JSON.parse((ev as MessageEvent).data) as { sceneId?: string };
      handlers.onSceneUpdated?.(parsed);
    } catch {
      handlers.onSceneUpdated?.({});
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

  source.addEventListener('evidence_updated', (ev) => {
    try {
      const parsed = JSON.parse((ev as MessageEvent).data) as { type?: string };
      handlers.onEvidenceUpdated?.(parsed);
    } catch {
      handlers.onEvidenceUpdated?.({});
    }
  });

  source.addEventListener('gm_updated', (ev) => {
    try {
      const parsed = JSON.parse((ev as MessageEvent).data) as {
        type: 'npcs' | 'gm_notes';
      };
      handlers.onGmUpdated?.(parsed);
    } catch {
      // ignore
    }
  });

  source.addEventListener('grants_updated', (ev) => {
    try {
      const parsed = JSON.parse((ev as MessageEvent).data) as {
        type?: string;
        grantId?: string;
        campaignCharacterIds?: string[];
      };
      handlers.onGrantsUpdated?.(parsed);
    } catch {
      // ignore
    }
  });

  source.addEventListener('characters_updated', (ev) => {
    try {
      const parsed = JSON.parse((ev as MessageEvent).data) as {
        type?: string;
        campaignCharacterId?: string;
      };
      handlers.onCharactersUpdated?.(parsed);
    } catch {
      // ignore
    }
  });

  return () => {
    source.close();
  };
}

// ============================================================================
// QUADRO DE EVIDÊNCIAS + ACERVO DE DOCUMENTOS
// ============================================================================
function evidenceHeaders(): Record<string, string> {
  const token = getSessionToken();
  return {
    'x-session-token': token,
    'x-session-id': token,
    'x-client-id': getClientId(),
  };
}

async function readApiError(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: string };
    if (body?.error) return body.error;
  } catch {
    // ignore
  }
  return `Erro na requisição (${response.status})`;
}

export async function fetchEvidenceBoard(
  campaignId: string
): Promise<EvidenceBoardData> {
  return requestJson<EvidenceBoardData>(
    `/campaigns/${campaignId}/evidence/board`
  );
}

export interface EvidenceUploadInput {
  title: string;
  description?: string;
  textContent?: string;
  isRevealed: boolean;
  addToBoard?: boolean;
  x?: number;
  y?: number;
  file?: File | null;
}

export async function uploadEvidenceDocument(
  campaignId: string,
  input: EvidenceUploadInput
): Promise<{ document: EvidenceDocument; node: EvidenceNode | null }> {
  const form = new FormData();
  form.append('title', input.title);
  if (input.description) form.append('description', input.description);
  if (input.textContent) form.append('textContent', input.textContent);
  form.append('isRevealed', input.isRevealed ? 'true' : 'false');
  form.append('addToBoard', input.addToBoard === false ? 'false' : 'true');
  if (typeof input.x === 'number') form.append('x', String(input.x));
  if (typeof input.y === 'number') form.append('y', String(input.y));
  if (input.file) form.append('file', input.file);

  const response = await fetch(
    `${API_BASE}/campaigns/${campaignId}/evidence/documents`,
    {
      method: 'POST',
      credentials: 'include',
      headers: evidenceHeaders(),
      body: form,
    }
  );
  if (!response.ok) throw new Error(await readApiError(response));
  return (await response.json()) as {
    document: EvidenceDocument;
    node: EvidenceNode | null;
  };
}

export async function updateEvidenceDocument(
  campaignId: string,
  docId: string,
  patch: {
    title?: string;
    description?: string;
    textContent?: string;
    isRevealed?: boolean;
  }
): Promise<{ document: EvidenceDocument }> {
  return requestJson(`/campaigns/${campaignId}/evidence/documents/${docId}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export async function deleteEvidenceDocument(
  campaignId: string,
  docId: string
): Promise<void> {
  await requestJson(`/campaigns/${campaignId}/evidence/documents/${docId}`, {
    method: 'DELETE',
  });
}

export async function createEvidenceNode(
  campaignId: string,
  input: {
    kind: EvidenceNodeKind;
    title?: string;
    content?: string;
    documentId?: string;
    x?: number;
    y?: number;
    color?: string;
  }
): Promise<{ node: EvidenceNode }> {
  return requestJson(`/campaigns/${campaignId}/evidence/nodes`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function updateEvidenceNode(
  campaignId: string,
  nodeId: string,
  patch: {
    x?: number;
    y?: number;
    rotation?: number;
    zIndex?: number;
    color?: string;
    title?: string;
    content?: string;
    isLocked?: boolean;
  }
): Promise<{ node: EvidenceNode }> {
  return requestJson(`/campaigns/${campaignId}/evidence/nodes/${nodeId}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export async function deleteEvidenceNode(
  campaignId: string,
  nodeId: string
): Promise<void> {
  await requestJson(`/campaigns/${campaignId}/evidence/nodes/${nodeId}`, {
    method: 'DELETE',
  });
}

export async function createEvidenceEdge(
  campaignId: string,
  input: { sourceNodeId: string; targetNodeId: string; label?: string; color?: string }
): Promise<{ edge: EvidenceEdge }> {
  return requestJson(`/campaigns/${campaignId}/evidence/edges`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function updateEvidenceEdge(
  campaignId: string,
  edgeId: string,
  patch: { label?: string; color?: string }
): Promise<{ edge: EvidenceEdge }> {
  return requestJson(`/campaigns/${campaignId}/evidence/edges/${edgeId}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export async function deleteEvidenceEdge(
  campaignId: string,
  edgeId: string
): Promise<void> {
  await requestJson(`/campaigns/${campaignId}/evidence/edges/${edgeId}`, {
    method: 'DELETE',
  });
}

// ============================================================================
// SISTEMA DE ÁUDIO / MÚSICAS DO MESTRE
// ============================================================================

export async function fetchAudioState(): Promise<SystemAudioState> {
  const response = await fetch(`${API_BASE}/audio/state`, {
    credentials: 'include',
    cache: 'no-store',
  });
  if (!response.ok) throw new Error(await readApiError(response));
  return (await response.json()) as SystemAudioState;
}

export async function fetchMusicTracks(): Promise<MusicTrackInfo[]> {
  const response = await fetch(`${API_BASE}/audio/tracks`, {
    credentials: 'include',
    cache: 'no-store',
  });
  if (!response.ok) throw new Error(await readApiError(response));
  const body = (await response.json()) as { tracks: MusicTrackInfo[] };
  return body.tracks;
}

export interface MusicUploadMeta {
  title?: string;
  category?: MusicCategory;
  durationSec?: number | null;
}

export async function uploadMusicTracks(
  files: File[],
  meta: MusicUploadMeta[]
): Promise<MusicTrackInfo[]> {
  const form = new FormData();
  files.forEach((file) => form.append('files', file));
  form.append('meta', JSON.stringify(meta));
  const response = await fetch(`${API_BASE}/audio/tracks`, {
    method: 'POST',
    credentials: 'include',
    headers: evidenceHeaders(),
    body: form,
  });
  if (!response.ok) throw new Error(await readApiError(response));
  const body = (await response.json()) as { tracks: MusicTrackInfo[] };
  return body.tracks;
}

export async function updateMusicTrack(
  trackId: string,
  patch: { title?: string; category?: MusicCategory }
): Promise<MusicTrackInfo> {
  const response = await fetch(`${API_BASE}/audio/tracks/${trackId}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { ...evidenceHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  if (!response.ok) throw new Error(await readApiError(response));
  const body = (await response.json()) as { track: MusicTrackInfo };
  return body.track;
}

export async function reorderMusicTracks(
  orderedIds: string[]
): Promise<MusicTrackInfo[]> {
  const response = await fetch(`${API_BASE}/audio/tracks/reorder`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { ...evidenceHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ orderedIds }),
  });
  if (!response.ok) throw new Error(await readApiError(response));
  const body = (await response.json()) as { tracks: MusicTrackInfo[] };
  return body.tracks;
}

export async function deleteMusicTrack(
  trackId: string
): Promise<{ state: SystemAudioState }> {
  const response = await fetch(`${API_BASE}/audio/tracks/${trackId}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: evidenceHeaders(),
  });
  if (!response.ok) throw new Error(await readApiError(response));
  return (await response.json()) as { state: SystemAudioState };
}

export async function updateAudioState(patch: {
  activeMode?: 'DEFAULT' | 'TRACK' | 'NONE';
  activeTrackId?: string | null;
  tableVolume?: number;
}): Promise<SystemAudioState> {
  const response = await fetch(`${API_BASE}/audio/state`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { ...evidenceHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  if (!response.ok) throw new Error(await readApiError(response));
  return (await response.json()) as SystemAudioState;
}
