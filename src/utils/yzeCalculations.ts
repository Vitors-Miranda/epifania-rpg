import {
  ATTRIBUTE_SCALE_TIERS,
  campaignConfig,
  SKILL_DEFINITIONS,
  type AttributeKey,
  type AttributeScaleTier,
} from '../config/campaignConfig';
import type {
  AcquiredTalent,
  AttributesMap,
  CatalogTalent,
  CharacterSheetState,
  CurrentSessionState,
  DerivedMaximums,
  EquipmentItem,
  HealthStatus,
  SanityStatus,
  StressStatus,
} from '../types/character';

const SHORT_TALENT_SUMMARIES: Record<string, string> = {
  'esp-guarda-costas': 'Intercepta ataque aliado',
  'esp-compaixao': 'Força Presença 2×',
  'esp-reflexos-rapidos': '2 cartas de iniciativa',
  'esp-cirurgiao-campo': '+1 Medicina em crítico',
  'esp-peso-pena': 'Bloqueia com Agilidade',
  'esp-sexto-sentido': 'Observação com Presença',
  'esp-calejado': '+1 Determinação máx.',
  'esp-golpe-pesado': '+1 Corpo a Corpo',
  'esp-curandeiro': 'Metade tempo crítico',
  'esp-inquisitivo': 'Força Intelecto 2×',
  'esp-assassino': 'Rola 2× crítico inimigo',
  'esp-sortudo': 'Rerrola crítico sofrido',
  'esp-ameacador': 'Intimida com Força',
  'esp-impiedoso': 'Misericórdia sem Presença',
  'esp-musico': '+1 Persuasão musical',
  'esp-mula-carga': '+2 limite de carga',
  'esp-saque-rapido': 'Saca sem ação',
  'esp-imprudente': 'Força Agilidade 2×',
  'esp-segundo-folego': 'Recupera ao quebrar',
  'esp-atirador-elite': '+1 Pontaria tiro único',
  'esp-resistente': '+1 Saúde máx.',
  'esp-garra-verdadeira': 'Força Força 2×',
  'esp-especialista-armas': '+1 em arma específica',
};

export function getShortTalentSummary(talent: AcquiredTalent): string {
  if (talent.catalogId && SHORT_TALENT_SUMMARIES[talent.catalogId]) {
    return SHORT_TALENT_SUMMARIES[talent.catalogId];
  }
  const words = talent.description.trim().split(/\s+/).filter(Boolean);
  if (words.length <= 5) return words.join(' ');
  return `${words.slice(0, 4).join(' ')}…`;
}

export function parseEquipmentBonus(bonusStr?: string): number {
  if (!bonusStr) return 0;
  const match = bonusStr.match(/[+-]?\d+/);
  return match ? Math.max(0, Number(match[0])) : 0;
}

export function parseArmorRating(armorStr?: string): number {
  if (!armorStr) return 1;
  const match = armorStr.match(/\d+/);
  return match ? Math.max(0, Number(match[0])) : 1;
}

export function isWeaponMelee(item: EquipmentItem): boolean {
  const range = (item.stats.range ?? '').toLowerCase();
  const name = item.name.toLowerCase();
  if (
    name.includes('revólver') ||
    name.includes('revolver') ||
    name.includes('pistola') ||
    name.includes('escopeta') ||
    name.includes('rifle') ||
    name.includes('submetralhadora') ||
    name.includes('granada')
  ) {
    return false;
  }
  return range.includes('engajado');
}

export const STORAGE_KEY = 'argus_yze_character_sheet_v1';

export const DEFAULT_ATTRIBUTES: AttributesMap = {
  FOR: 3,
  AGI: 3,
  INT: 5,
  PRE: 3,
};

export const DEFAULT_EMPTY_SKILLS: Record<string, number> = Object.fromEntries(
  SKILL_DEFINITIONS.map((s) => [s.id, 0])
);

export const DEFAULT_SKILLS: Record<string, number> = {
  ...DEFAULT_EMPTY_SKILLS,
  observation: 2,
  investigation: 2,
  occult: 2,
  marksmanship: 2,
  persuasion: 2,
};

export function sumAttributePoints(attributes: AttributesMap): number {
  return attributes.FOR + attributes.AGI + attributes.INT + attributes.PRE;
}

/** Chaves antigas remapeadas para a lista oficial de 15 perícias. */
const LEGACY_SKILL_REMAP: Record<string, string> = {
  technology: 'sleight',
  command: 'persuasion',
};
const OFFICIAL_SKILL_IDS = new Set(SKILL_DEFINITIONS.map((s) => s.id));

/**
 * Migra perícias antigas do localStorage: remapeia chaves legadas e ignora
 * chaves desconhecidas, devolvendo apenas as 15 perícias oficiais.
 */
export function migrateSkillKeys(
  raw: Record<string, number> | null | undefined
): Record<string, number> {
  const out: Record<string, number> = Object.fromEntries(
    SKILL_DEFINITIONS.map((s) => [s.id, 0])
  );
  if (!raw || typeof raw !== 'object') return out;
  for (const [key, value] of Object.entries(raw)) {
    const level = Math.max(0, Math.floor(Number(value) || 0));
    if (level <= 0) continue;
    const target = OFFICIAL_SKILL_IDS.has(key)
      ? key
      : LEGACY_SKILL_REMAP[key];
    if (!target) continue;
    out[target] = Math.max(out[target] ?? 0, level);
  }
  return out;
}

/** Normaliza o custo de um Dom para um único valor fixo de Estresse. */
export function normalizeTalentFixedCost<T extends AcquiredTalent | CatalogTalent>(
  talent: T
): T {
  if (talent.category !== 'dom') return talent;
  const base = Math.max(1, Math.round(Number(talent.minCost) || 1));
  const label = talent.costLabel ?? '';
  const suffix = (label.match(/•.*$/) ?? [''])[0];
  const needsFixed =
    !label ||
    /\d+\s*a\s+\d+/i.test(label) ||
    /personalizado/i.test(label);
  const costLabel = needsFixed
    ? `${base} Estresse${suffix ? ` ${suffix}` : ''}`
    : label;
  return {
    ...talent,
    minCost: base,
    maxCost: base,
    costLabel,
  };
}

export function sumSkillPoints(skills: Record<string, number>): number {
  return SKILL_DEFINITIONS.reduce(
    (sum, skill) => sum + (skills[skill.id] || 0),
    0
  );
}

export function getAttributeMaxForKey(
  key: AttributeKey,
  keyAttribute: AttributeKey
): number {
  return key === keyAttribute
    ? campaignConfig.MAX_BASE_ATTRIBUTE
    : campaignConfig.MAX_NORMAL_ATTRIBUTE;
}

export function getMaxTalentsLimit(attributes: AttributesMap): number {
  return Math.floor((attributes.INT + attributes.PRE) / 2);
}

export function getAttributeScaleTier(level: number): AttributeScaleTier {
  return (
    ATTRIBUTE_SCALE_TIERS.find((tier) => tier.level === level) ??
    ATTRIBUTE_SCALE_TIERS[1]
  );
}

export function calculateDerivedMaximums(
  attributes: AttributesMap
): DerivedMaximums {
  const { FOR, AGI, INT, PRE } = attributes;

  const maxHealth = Math.max(1, Math.ceil((FOR + AGI) / 2) + 1);
  const maxStress = campaignConfig.MAX_STRESS_DEFAULT;
  const maxSanity = Math.max(4, campaignConfig.MAX_SANITY_DEFAULT + (INT - 4));

  const highestAttr = Math.max(FOR, AGI, INT, PRE);
  const baseDicePoolReference = Math.min(
    campaignConfig.MAX_DICE_POOL_CAP,
    highestAttr
  );

  const physicalResistance = Math.ceil((FOR + AGI) / 2);
  const mentalResistance = Math.ceil((INT + PRE) / 2);

  return {
    maxHealth,
    maxStress,
    maxSanity,
    baseDicePoolReference,
    physicalResistance,
    mentalResistance,
  };
}

export function clampCurrentState(
  current: CurrentSessionState,
  derived: DerivedMaximums
): CurrentSessionState {
  return {
    health: Math.min(Math.max(0, current.health), derived.maxHealth),
    stress: Math.min(Math.max(0, current.stress), derived.maxStress),
    sanity: Math.min(Math.max(0, current.sanity), derived.maxSanity),
  };
}

export function createBlankSheetForOnboarding(): CharacterSheetState {
  const attrs: AttributesMap = { FOR: 2, AGI: 2, INT: 2, PRE: 2 };
  const derived = calculateDerivedMaximums(attrs);
  return {
    identity: {
      firstName: '',
      lastName: '',
      archetype: 'Investigador de Campo',
      appearance: '',
      portraitUrl: '',
      portraitFilter: 'sepia',
      pride: '',
      prideUsedInSession: false,
      flaw: '',
      darkSecret: '',
      darkSecretHidden: false,
      bigDream: '',
      notes: '',
    },
    attributes: attrs,
    keyAttribute: 'INT',
    skills: { ...DEFAULT_EMPTY_SKILLS },
    talents: [],
    customEquipment: [],
    inventory: [],
    armorRatings: {},
    moneyBalance: campaignConfig.STARTING_MONEY,
    moneySpent: 0,
    current: {
      health: derived.maxHealth,
      stress: 0,
      sanity: derived.maxSanity,
    },
    lastSavedAt: new Date().toISOString(),
  };
}

export function createInitialSheetState(): CharacterSheetState {
  const derived = calculateDerivedMaximums(DEFAULT_ATTRIBUTES);
  return {
    identity: {
      firstName: 'Clara',
      lastName: 'Vance',
      archetype: 'Investigadora de Campo',
      appearance:
        'Sobretudo de lã grafite, chapéu clochê discreto, olhar atento e cicatriz fina na mão esquerda.',
      portraitUrl: '',
      portraitFilter: 'sepia',
      pride: 'Nunca deixo uma pista para trás, custe o que custar.',
      prideUsedInSession: false,
      flaw: 'Obsessão perigosa por respostas mesmo sob fogo cruzado.',
      darkSecret:
        'Testemunhei o desaparecimento do vagão 7 em 1931 e ocultei o relatório real da Agência.',
      darkSecretHidden: true,
      bigDream:
        'Descobrir quem opera os desvios ferroviários clandestinos antes que o Expresso chegue ao fim da linha.',
      notes:
        'Verificar o manifesto de carga da estação de Linz e comparar com o carimbo da Agência Argus.',
    },
    attributes: { ...DEFAULT_ATTRIBUTES },
    keyAttribute: 'INT',
    skills: { ...DEFAULT_SKILLS },
    talents: [
      {
        instanceId: 'init-inquisitivo',
        catalogId: 'esp-inquisitivo',
        name: 'Inquisitivo',
        category: 'especialidade',
        minCost: 0,
        maxCost: 0,
        selectedPotency: 0,
        description:
          'Você pode forçar qualquer rolagem baseada em Intelecto duas vezes, em vez de apenas uma.',
      },
    ],
    customEquipment: [],
    inventory: [
      { itemId: 'eq-revolver-38', quantity: 1 },
      { itemId: 'eq-sobretudo-couro', quantity: 1 },
      { itemId: 'eq-racao-viagem', quantity: 1 },
    ],
    armorRatings: {
      'eq-sobretudo-couro': 2,
    },
    moneyBalance: 760,
    moneySpent: 240,
    current: {
      health: derived.maxHealth,
      stress: 0,
      sanity: derived.maxSanity,
    },
    lastSavedAt: new Date().toISOString(),
  };
}

export function getFullName(firstName: string, lastName: string): string {
  const full = `${firstName} ${lastName}`.trim();
  return full || 'Investigador Sem Nome';
}

export function getInitials(firstName: string, lastName: string): string {
  const a = firstName.trim().charAt(0).toUpperCase();
  const b = lastName.trim().charAt(0).toUpperCase();
  return `${a}${b}` || 'EA';
}

export function getHealthStatus(current: number, max: number): HealthStatus {
  if (current <= 0) return 'Crítico / Quebrado';
  if (current <= Math.max(1, Math.floor(max / 2))) return 'Ferido';
  return 'Saudável';
}

export function getStressStatus(current: number): StressStatus {
  if (current >= 6) return 'No Limite';
  if (current >= 4) return 'Tenso';
  return 'Estável';
}

export function getSanityStatus(current: number, max: number): SanityStatus {
  if (current <= Math.max(2, Math.floor(max * 0.3))) return 'À Beira do Colapso';
  if (current < Math.ceil(max * 0.7)) return 'Abalado';
  return 'Lúcido';
}

export function getAnomalyExposure(currentSanity: number, maxSanity: number): {
  level: string;
  label: string;
  loss: number;
  tone: 'neutral' | 'amber' | 'danger';
} {
  const loss = Math.max(0, maxSanity - currentSanity);
  if (loss === 0) {
    return {
      level: 'Nível 0',
      label: 'Íntegro (Sem vestígios)',
      loss,
      tone: 'neutral',
    };
  }
  if (loss <= 2) {
    return {
      level: 'Nível I',
      label: 'Ressonância Sutil',
      loss,
      tone: 'amber',
    };
  }
  if (loss <= 5 && currentSanity > 2) {
    return {
      level: 'Nível II',
      label: 'Contaminação Ativa',
      loss,
      tone: 'amber',
    };
  }
  return {
    level: 'Nível III',
    label: 'Ruptura Anômala',
    loss,
    tone: 'danger',
  };
}

export interface IdentityCompletionSummary {
  percent: number;
  filledCount: number;
  totalCount: number;
  missingIdentification: string[];
  missingTraits: string[];
  missingAll: string[];
  targetSubTab: 'identificacao' | 'tracos';
}

export function getIdentityCompletion(
  identity: CharacterSheetState['identity']
): IdentityCompletionSummary {
  const idFields: Array<{ value: string; label: string }> = [
    { value: identity.firstName, label: 'Nome' },
    { value: identity.lastName, label: 'Sobrenome' },
    { value: identity.archetype, label: 'Arquétipo' },
    { value: identity.appearance, label: 'Aparência' },
  ];

  const traitFields: Array<{ value: string; label: string }> = [
    { value: identity.pride, label: 'Orgulho' },
    { value: identity.flaw, label: 'Fraqueza' },
    { value: identity.darkSecret, label: 'Segredo Sombrio' },
    { value: identity.bigDream, label: 'Grande Sonho' },
  ];

  const missingIdentification = idFields
    .filter((f) => !f.value?.trim())
    .map((f) => f.label);
  const missingTraits = traitFields
    .filter((f) => !f.value?.trim())
    .map((f) => f.label);
  const missingAll = [...missingIdentification, ...missingTraits];

  const totalCount = idFields.length + traitFields.length;
  const filledCount = totalCount - missingAll.length;
  const percent = Math.round((filledCount / totalCount) * 100);
  const targetSubTab =
    missingIdentification.length > 0 ? 'identificacao' : 'tracos';

  return {
    percent,
    filledCount,
    totalCount,
    missingIdentification,
    missingTraits,
    missingAll,
    targetSubTab,
  };
}
