import type { PortraitFilter } from './character';

export type CampaignStatus = 'LOBBY' | 'ACTIVE';

export type CampaignRole = 'MASTER' | 'PLAYER';

export interface CampaignMemberCharacterPreview {
  id: string;
  firstName: string;
  lastName: string;
  archetype: string;
  portraitUrl: string;
  portraitFilter: PortraitFilter;
}

export interface CampaignMember {
  id: string;
  campaignId: string;
  sessionId: string;
  displayName: string;
  role: CampaignRole;
  slotIndex: number;
  isReady: boolean;
  lastSeenAt?: string | null;
  characterId: string | null;
  /** Instância de personagem desta campanha (cópia por snapshot). */
  campaignCharacterId?: string | null;
  isNpc?: boolean;
  character: CampaignMemberCharacterPreview | null;
}

export interface CampaignMyMembership {
  role: CampaignRole;
  slotIndex: number;
  isReady: boolean;
  displayName: string;
  characterId: string | null;
  campaignCharacterId?: string | null;
  characterName: string | null;
}

export interface Campaign {
  id: string;
  name: string;
  code: string;
  status: CampaignStatus;
  createdAt: string;
  updatedAt: string;
  members: CampaignMember[];
  currentMember: CampaignMember | null;
  /** Vínculo do usuário atual (x-session-token) nesta campanha, se existir. */
  myMembership?: CampaignMyMembership | null;
  masterCount: number;
  playerCount: number;
}

export interface CampaignNote {
  id: string | null;
  campaignId: string;
  memberId: string;
  characterId: string | null;
  content: string;
  updatedAt: string | null;
}

export interface CampaignMapSnapshot {
  campaignId: string;
  stateJson: Record<string, unknown>;
  version: number;
  updatedAt: string;
}

export type PendingGrantType = 'attribute' | 'skill' | 'item';
export type PendingGrantStatus = 'pending' | 'accepted' | 'dismissed';

export interface PendingGrantPayload {
  key?: 'FOR' | 'AGI' | 'INT' | 'PRE';
  delta?: number;
  skillId?: string;
  itemId?: string;
  quantity?: number;
  customItem?: {
    name?: string;
    category?: string;
    weight?: number;
    description?: string;
    price?: number;
    stats?: {
      bonus?: string;
      damage?: string;
      range?: string;
      armor?: string;
    };
  };
}

export interface PendingGrant {
  id: string;
  campaignId: string;
  campaignCharacterId: string;
  type: PendingGrantType;
  payload: PendingGrantPayload;
  status: PendingGrantStatus;
  message: string;
  createdAt: string;
  resolvedAt: string | null;
}

export interface SendGrantRequest {
  campaignCharacterIds: string[];
  type: PendingGrantType;
  payload: PendingGrantPayload;
  message?: string;
}

export interface GmSecretNote {
  campaignId: string;
  content: string;
  updatedAt: string | null;
}

export interface GmAccessResult {
  campaign: Campaign;
  gmToken: string;
}
