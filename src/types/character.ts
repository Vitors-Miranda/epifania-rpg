import type { AttributeKey, CampaignConfig } from '../config/campaignConfig';

export type AttributesMap = Record<AttributeKey, number>;

export type PortraitFilter = 'sepia' | 'bw';

export type TalentCategory = 'especialidade' | 'dom';

export type EquipmentCategory =
  | 'Armas'
  | 'Equipamentos'
  /** Reservado para reativação futura; fora da loja ativa do criador. */
  | 'Armaduras'
  | 'Outro';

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
  /** Item em cena/equipado (aba Inventário). */
  equipped?: boolean;
}

export interface CatalogTalent {
  id: string;
  name: string;
  category: TalentCategory;
  discipline?: string;
  /** Custo fixo de Estresse (Dons). */
  costLabel?: string;
  /** Custo fixo em Estresse (Dons). minCost e maxCost têm o mesmo valor. */
  minCost?: number;
  maxCost?: number;
  maxStacks?: number;
  /** Custo em vagas no teto de talentos (padrao 1). */
  slotCost?: number;
  description: string;
  isCustom?: boolean;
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
  /** Custo em vagas no teto de talentos (padrao 1). */
  slotCost?: number;
  description: string;
  isCustom?: boolean;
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
  pride: string;
  prideUsedInSession: boolean;
  flaw: string;
  darkSecret: string;
  darkSecretHidden: boolean;
  bigDream: string;
  notes: string;
}

export interface CharacterSheetState {
  id?: string;
  /** complete | draft (draft = rascunho local no localStorage, nunca no servidor). */
  status?: 'complete' | 'draft';
  /** Saldo de pontos da Arvore de Habilidades (narrativa). */
  skillPoints?: number;
  /** Instância de campanha: NPC/criatura (não jogável). */
  isNpc?: boolean;
  /** Instância de campanha: personagem do catálogo que originou a cópia. */
  sourceCharacterId?: string | null;
  campaignId?: string;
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
  /** Avisos do servidor sobre nodos iniciais mantidos na Arvore de Habilidades. */
  skillTreeWarnings?: string[];
}

export type HealthStatus = 'Saudável' | 'Ferido' | 'Crítico / Quebrado';
export type StressStatus = 'Estável' | 'Tenso' | 'No Limite';
export type SanityStatus = 'Lúcido' | 'Abalado' | 'À Beira do Colapso';

export type NavTabId =
  | 'ficha'
  | 'atributos'
  | 'especialidades'
  | 'habilidades'
  | 'equipamento'
  | 'inventario'
  | 'identidade'
  | 'mapa'
  | 'gm';

export type IdentitySubTab = 'identificacao' | 'tracos';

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
}

export interface CharacterContextSummary {
  config: CampaignConfig;
  sheet: CharacterSheetState;
  derived: DerivedMaximums;
}
