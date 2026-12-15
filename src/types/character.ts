import type { AttributeKey, CampaignConfig } from '../config/campaignConfig';

export type AttributesMap = Record<AttributeKey, number>;

export type AgencyAffiliation = 'civil' | 'agente';
export type PortraitFilter = 'sepia' | 'bw';

export interface RelationshipEntry {
  id: string;
  characterName: string;
  bond: string;
}

export interface DerivedMaximums {
  maxHealth: number;
  maxStress: number;
  maxSanity: number;
  maxWillpower: number;
  baseDicePoolReference: number;
  physicalResistance: number;
  mentalResistance: number;
}

export interface CurrentSessionState {
  health: number;
  stress: number;
  sanity: number;
  willpower: number;
}

export interface CharacterIdentity {
  firstName: string;
  lastName: string;
  archetype: string;
  appearance: string;
  portraitUrl: string;
  portraitFilter: PortraitFilter;
  affiliation: AgencyAffiliation;
  hasGift: boolean;
  pride: string;
  prideUsedInSession: boolean;
  flaw: string;
  darkSecret: string;
  darkSecretHidden: boolean;
  bigDream: string;
  companion: string;
  relationships: RelationshipEntry[];
  notes: string;
}

export interface CharacterSheetState {
  identity: CharacterIdentity;
  attributes: AttributesMap;
  keyAttribute: AttributeKey;
  skills: Record<string, number>;
  current: CurrentSessionState;
  lastSavedAt: string;
}

export type HealthStatus = 'Saudável' | 'Ferido' | 'Crítico / Quebrado';
export type StressStatus = 'Estável' | 'Sob Tensão' | 'No Limite / Colapso';
export type SanityStatus = 'Lúcido' | 'Abalado' | 'À Beira do Colapso';

export type NavTabId = 'ficha' | 'atributos' | 'identidade';

export interface RollRequest {
  id: string;
  label: string;
  sourceType: 'attribute' | 'skill';
  attributeKey: AttributeKey;
  skillId?: string;
  attributeDice: number;
  skillDice: number;
  totalDice: number;
}

export interface CharacterContextSummary {
  config: CampaignConfig;
  sheet: CharacterSheetState;
  derived: DerivedMaximums;
}
