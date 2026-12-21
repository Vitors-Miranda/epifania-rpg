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
  characterId: string | null;
  character: CampaignMemberCharacterPreview | null;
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
