import type { AttributeKey, CampaignConfig } from '../config/campaignConfig';

export type AttributesMap = Record<AttributeKey, number>;

export type AgencyAffiliation = 'civil' | 'agente';
export type PortraitFilter = 'sepia' | 'bw';

export type TalentCategory = 'especialidade' | 'dom';

export type EquipmentCategory =
  | 'Armas'
  | 'Armaduras'
  | 'Investigação e Sobrevivência';

export interface EquipmentStats {
  bonus?: string;
  damage?: string;
  range?: string;
  armor?: string;
}

export interface EquipmentItem {
  id: string;
  name: string;
  category: EquipmentCategory;
  price: number;
  weight: number;
  description: string;
  summary: string;
  stats: EquipmentStats;
  imageUrl?: string;
  isCustom?: boolean;
}

export interface InventoryEntry {
  itemId: string;
  quantity: number;
}

export interface CatalogTalent {
  id: string;
  name: string;
  category: TalentCategory;
  discipline?: string;
  costLabel?: string;
  minCost?: number;
  maxCost?: number;
  maxStacks?: number;
  description: string;
}

export interface AcquiredTalent {
  instanceId: string;
  catalogId?: string;
  name: string;
  category: TalentCategory;
  discipline?: string;
  costLabel?: string;
  minCost: number;
  maxCost: number;
  selectedPotency: number;
  description: string;
  isCustom?: boolean;
}

export interface RelationshipEntry {
  id: string;
  characterName: string;
  bond: string;
}

export interface DerivedMaximums {
  maxHealth: number;
  maxStress: number;
  maxSanity: number;
  baseDicePoolReference: number;
  physicalResistance: number;
  mentalResistance: number;
}

export interface CurrentSessionState {
  health: number;
  stress: number;
  sanity: number;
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
  talents: AcquiredTalent[];
  customEquipment: EquipmentItem[];
  inventory: InventoryEntry[];
  armorRatings: Record<string, number>;
  moneyBalance: number;
  moneySpent: number;
  current: CurrentSessionState;
  lastSavedAt: string;
}

export type HealthStatus = 'Saudável' | 'Ferido' | 'Crítico / Quebrado';
export type StressStatus = 'Estável' | 'Tenso' | 'No Limite';
export type SanityStatus = 'Lúcido' | 'Abalado' | 'À Beira do Colapso';

export type NavTabId =
  | 'ficha'
  | 'atributos'
  | 'especialidades'
  | 'equipamento'
  | 'identidade';

export interface RollRequest {
  id: string;
  label: string;
  sourceType: 'attribute' | 'skill' | 'weapon' | 'armor' | 'dom';
  attributeKey?: AttributeKey;
  skillId?: string;
  baseDice: number;
  equipmentDice: number;
  allowPush: boolean;
  autoRoll?: boolean;
  isDomInvocation?: boolean;
  stressSpent?: number;
}

export interface CharacterContextSummary {
  config: CampaignConfig;
  sheet: CharacterSheetState;
  derived: DerivedMaximums;
}
