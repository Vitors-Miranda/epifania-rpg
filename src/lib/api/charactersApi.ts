import type {
  CatalogTalent,
  CharacterSheetState,
  EquipmentItem,
} from '../../types/character';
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

export function normalizeCharacterSheet(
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

export async function checkCharactersHealth(): Promise<{
  service?: string;
  status?: string;
  ok?: boolean;
}> {
  return charactersRequest('/health');
}

export async function fetchCharacters(
  campaignId?: string
): Promise<CharacterSheetState[]> {
  const qs = campaignId
    ? `?campaignId=${encodeURIComponent(campaignId)}`
    : '';
  const list = await charactersRequest<CharacterSheetState[]>(
    `/characters${qs}`
  );
  return list.map(normalizeCharacterSheet);
}

export async function fetchCharacter(id: string): Promise<CharacterSheetState> {
  const char = await charactersRequest<CharacterSheetState>(`/characters/${id}`);
  return normalizeCharacterSheet(char);
}

export async function createCharacter(
  sheet: CharacterSheetState
): Promise<CharacterSheetState> {
  const created = await charactersRequest<CharacterSheetState>('/characters', {
    method: 'POST',
    body: JSON.stringify(sheet),
  });
  return normalizeCharacterSheet(created);
}

export async function updateCharacter(
  id: string,
  sheet: CharacterSheetState
): Promise<CharacterSheetState> {
  const updated = await charactersRequest<CharacterSheetState>(
    `/characters/${id}`,
    {
      method: 'PATCH',
      body: JSON.stringify(sheet),
    }
  );
  return normalizeCharacterSheet(updated);
}

export async function deleteCharacter(id: string): Promise<void> {
  await charactersRequest<{ ok: boolean }>(`/characters/${id}`, {
    method: 'DELETE',
  });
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
