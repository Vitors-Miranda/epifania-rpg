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
  CharacterSheetState,
  CurrentSessionState,
  DerivedMaximums,
  EquipmentItem,
  HealthStatus,
  InventoryEntry,
  RelationshipEntry,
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
  INT: 4,
  PRE: 3,
};

export const DEFAULT_SKILLS: Record<string, number> = {
  observation: 2,
  marksmanship: 2,
  persuasion: 1,
  occult: 1,
  stealth: 0,
  brawl: 0,
  endurance: 0,
  medicine: 0,
};

export function sumAttributePoints(attributes: AttributesMap): number {
  return attributes.FOR + attributes.AGI + attributes.INT + attributes.PRE;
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

  // Vida Máxima: base física Math.ceil((FOR + AGI) / 2) + 1
  const maxHealth = Math.max(1, Math.ceil((FOR + AGI) / 2) + 1);

  // Estresse Máximo fixo em 6 (escala 0 a 6)
  const maxStress = campaignConfig.MAX_STRESS_DEFAULT;

  // Sanidade / Lucidez Máxima: base da campanha (10) modulada por Intelecto (INT - 4)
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
      affiliation: 'agente',
      hasGift: false,
      pride: 'Nunca deixo uma pista para trás, custe o que custar.',
      prideUsedInSession: false,
      flaw: 'Obsessão perigosa por respostas mesmo sob fogo cruzado.',
      darkSecret:
        'Testemunhei o desaparecimento do vagão 7 em 1931 e ocultei o relatório real da Agência.',
      darkSecretHidden: true,
      bigDream:
        'Descobrir quem opera os desvios ferroviários clandestinos antes que o Expresso chegue ao fim da linha.',
      companion: 'Arthur Pendelton (Fotógrafo Forense)',
      relationships: [
        {
          id: 'rel-1',
          characterName: 'Arthur Pendelton',
          bond: 'Confia minha retaguarda, mas sabe que escondo páginas do meu caderno.',
        },
      ],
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
  return full || 'Agente Sem Nome';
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

export function loadSheetFromStorage(): CharacterSheetState {
  const fallback = createInitialSheetState();
  if (typeof window === 'undefined') return fallback;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;

    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const parsedAttrs = (parsed.attributes ?? {}) as Record<string, unknown>;

    const clampAttr = (val: unknown, def: number) => {
      if (typeof val !== 'number' || Number.isNaN(val)) return def;
      return Math.min(
        campaignConfig.MAX_BASE_ATTRIBUTE,
        Math.max(campaignConfig.MIN_BASE_ATTRIBUTE, Math.round(val))
      );
    };

    const attributes: AttributesMap = {
      FOR: clampAttr(parsedAttrs.FOR, DEFAULT_ATTRIBUTES.FOR),
      AGI: clampAttr(parsedAttrs.AGI, DEFAULT_ATTRIBUTES.AGI),
      INT: clampAttr(
        parsedAttrs.INT ?? parsedAttrs.RAZ,
        DEFAULT_ATTRIBUTES.INT
      ),
      PRE: clampAttr(parsedAttrs.PRE, DEFAULT_ATTRIBUTES.PRE),
    };

    if (sumAttributePoints(attributes) > campaignConfig.STARTING_ATTRIBUTE_POINTS) {
      return fallback;
    }

    const derived = calculateDerivedMaximums(attributes);
    const parsedCurrent = (parsed.current ?? {}) as Record<string, unknown>;

    const rawCurrent: CurrentSessionState = {
      health:
        typeof parsedCurrent.health === 'number'
          ? parsedCurrent.health
          : derived.maxHealth,
      stress:
        typeof parsedCurrent.stress === 'number' ? parsedCurrent.stress : 0,
      sanity:
        typeof parsedCurrent.sanity === 'number'
          ? parsedCurrent.sanity
          : derived.maxSanity,
    };

    const parsedIdentity = (parsed.identity ?? {}) as Record<string, unknown>;
    let firstName = fallback.identity.firstName;
    let lastName = fallback.identity.lastName;
    if (typeof parsedIdentity.firstName === 'string') {
      firstName = parsedIdentity.firstName;
      lastName =
        typeof parsedIdentity.lastName === 'string'
          ? parsedIdentity.lastName
          : '';
    } else if (
      typeof parsedIdentity.name === 'string' &&
      parsedIdentity.name.trim()
    ) {
      const parts = parsedIdentity.name.trim().split(/\s+/);
      firstName = parts[0] ?? fallback.identity.firstName;
      lastName = parts.slice(1).join(' ');
    }

    const parsedKeyAttr = parsed.keyAttribute;
    const validKeyAttr: AttributeKey =
      parsedKeyAttr === 'FOR' ||
      parsedKeyAttr === 'AGI' ||
      parsedKeyAttr === 'INT' ||
      parsedKeyAttr === 'PRE'
        ? parsedKeyAttr
        : parsedKeyAttr === 'RAZ'
        ? 'INT'
        : fallback.keyAttribute;

    const parsedSkills = (parsed.skills ?? {}) as Record<string, unknown>;
    const skills: Record<string, number> = { ...DEFAULT_SKILLS };
    for (const def of SKILL_DEFINITIONS) {
      const v = parsedSkills[def.id];
      if (typeof v === 'number' && !Number.isNaN(v)) {
        skills[def.id] = Math.min(5, Math.max(0, Math.round(v)));
      }
    }

    const relationships: RelationshipEntry[] = Array.isArray(
      parsedIdentity.relationships
    )
      ? parsedIdentity.relationships
          .filter(
            (item): item is Record<string, unknown> =>
              typeof item === 'object' && item !== null
          )
          .map((item, idx) => ({
            id: typeof item.id === 'string' ? item.id : `rel-migrated-${idx}`,
            characterName:
              typeof item.characterName === 'string' ? item.characterName : '',
            bond: typeof item.bond === 'string' ? item.bond : '',
          }))
      : fallback.identity.relationships;

    const talents: AcquiredTalent[] = Array.isArray(parsed.talents)
      ? parsed.talents
          .filter(
            (item): item is Record<string, unknown> =>
              typeof item === 'object' && item !== null
          )
          .map((item, idx) => {
            const category = item.category === 'dom' ? 'dom' : 'especialidade';
            const minCost =
              typeof item.minCost === 'number'
                ? Math.min(3, Math.max(category === 'dom' ? 1 : 0, item.minCost))
                : category === 'dom'
                ? 1
                : 0;
            const maxCost =
              typeof item.maxCost === 'number'
                ? Math.min(3, Math.max(minCost, item.maxCost))
                : category === 'dom'
                ? 3
                : 0;
            const selectedPotency =
              typeof item.selectedPotency === 'number'
                ? Math.min(maxCost, Math.max(minCost, item.selectedPotency))
                : minCost;

            return {
              instanceId:
                typeof item.instanceId === 'string'
                  ? item.instanceId
                  : `talent-migrated-${idx}`,
              catalogId:
                typeof item.catalogId === 'string' ? item.catalogId : undefined,
              name:
                typeof item.name === 'string' && item.name.trim()
                  ? item.name
                  : 'Talento',
              category,
              discipline:
                typeof item.discipline === 'string'
                  ? item.discipline
                  : undefined,
              costLabel:
                typeof item.costLabel === 'string'
                  ? item.costLabel.replace(/PVo/g, 'Estresse')
                  : undefined,
              minCost,
              maxCost,
              selectedPotency,
              description:
                typeof item.description === 'string'
                  ? item.description.replace(/PVo/g, 'Estresse')
                  : '',
              isCustom: Boolean(item.isCustom),
            };
          })
      : fallback.talents;

    const customEquipment: EquipmentItem[] = Array.isArray(
      parsed.customEquipment
    )
      ? parsed.customEquipment
          .filter(
            (item): item is Record<string, unknown> =>
              typeof item === 'object' && item !== null
          )
          .map((item, idx) => {
            const cat =
              item.category === 'Armas' ||
              item.category === 'Armaduras' ||
              item.category === 'Investigação e Sobrevivência'
                ? item.category
                : 'Investigação e Sobrevivência';
            const statsObj = (
              typeof item.stats === 'object' && item.stats !== null
                ? item.stats
                : {}
            ) as Record<string, unknown>;
            return {
              id:
                typeof item.id === 'string'
                  ? item.id
                  : `custom-eq-${idx}`,
              name:
                typeof item.name === 'string' && item.name.trim()
                  ? item.name
                  : 'Item Personalizado',
              category: cat,
              price:
                typeof item.price === 'number' && !Number.isNaN(item.price)
                  ? Math.max(0, item.price)
                  : 0,
              weight:
                typeof item.weight === 'number' && !Number.isNaN(item.weight)
                  ? Math.max(0, item.weight)
                  : 0.5,
              description:
                typeof item.description === 'string' ? item.description : '',
              summary:
                typeof item.summary === 'string' ? item.summary : cat,
              stats: {
                bonus:
                  typeof statsObj.bonus === 'string'
                    ? statsObj.bonus
                    : undefined,
                damage:
                  typeof statsObj.damage === 'string'
                    ? statsObj.damage
                    : undefined,
                range:
                  typeof statsObj.range === 'string'
                    ? statsObj.range
                    : undefined,
                armor:
                  typeof statsObj.armor === 'string'
                    ? statsObj.armor
                    : undefined,
              },
              imageUrl:
                typeof item.imageUrl === 'string' ? item.imageUrl : undefined,
              isCustom: true,
            };
          })
      : fallback.customEquipment;

    const inventory: InventoryEntry[] = Array.isArray(parsed.inventory)
      ? parsed.inventory
          .filter(
            (entry): entry is Record<string, unknown> =>
              typeof entry === 'object' && entry !== null
          )
          .map((entry) => ({
            itemId: typeof entry.itemId === 'string' ? entry.itemId : '',
            quantity:
              typeof entry.quantity === 'number' && entry.quantity > 0
                ? Math.round(entry.quantity)
                : 1,
          }))
          .filter((entry) => Boolean(entry.itemId))
      : fallback.inventory;

    const rawArmorRatings = (
      typeof parsed.armorRatings === 'object' && parsed.armorRatings !== null
        ? parsed.armorRatings
        : {}
    ) as Record<string, unknown>;
    const armorRatings: Record<string, number> = { ...fallback.armorRatings };
    for (const [k, v] of Object.entries(rawArmorRatings)) {
      if (typeof v === 'number' && !Number.isNaN(v)) {
        armorRatings[k] = Math.max(0, Math.min(10, Math.round(v)));
      }
    }

    const moneyBalance =
      typeof parsed.moneyBalance === 'number' &&
      !Number.isNaN(parsed.moneyBalance)
        ? Math.max(0, parsed.moneyBalance)
        : fallback.moneyBalance;

    const moneySpent =
      typeof parsed.moneySpent === 'number' && !Number.isNaN(parsed.moneySpent)
        ? Math.max(0, parsed.moneySpent)
        : fallback.moneySpent;

    return {
      identity: {
        firstName,
        lastName,
        archetype:
          typeof parsedIdentity.archetype === 'string' &&
          parsedIdentity.archetype.trim()
            ? parsedIdentity.archetype
            : fallback.identity.archetype,
        appearance:
          typeof parsedIdentity.appearance === 'string'
            ? parsedIdentity.appearance
            : fallback.identity.appearance,
        portraitUrl:
          typeof parsedIdentity.portraitUrl === 'string'
            ? parsedIdentity.portraitUrl
            : '',
        portraitFilter:
          parsedIdentity.portraitFilter === 'bw' ? 'bw' : 'sepia',
        affiliation:
          parsedIdentity.affiliation === 'civil' ? 'civil' : 'agente',
        hasGift: Boolean(parsedIdentity.hasGift),
        pride:
          typeof parsedIdentity.pride === 'string'
            ? parsedIdentity.pride
            : fallback.identity.pride,
        prideUsedInSession: Boolean(parsedIdentity.prideUsedInSession),
        flaw:
          typeof parsedIdentity.flaw === 'string'
            ? parsedIdentity.flaw
            : fallback.identity.flaw,
        darkSecret:
          typeof parsedIdentity.darkSecret === 'string'
            ? parsedIdentity.darkSecret
            : fallback.identity.darkSecret,
        darkSecretHidden:
          typeof parsedIdentity.darkSecretHidden === 'boolean'
            ? parsedIdentity.darkSecretHidden
            : true,
        bigDream:
          typeof parsedIdentity.bigDream === 'string'
            ? parsedIdentity.bigDream
            : fallback.identity.bigDream,
        companion:
          typeof parsedIdentity.companion === 'string'
            ? parsedIdentity.companion
            : fallback.identity.companion,
        relationships,
        notes:
          typeof parsedIdentity.notes === 'string'
            ? parsedIdentity.notes
            : fallback.identity.notes,
      },
      attributes,
      keyAttribute: validKeyAttr,
      skills,
      talents,
      customEquipment,
      inventory,
      armorRatings,
      moneyBalance,
      moneySpent,
      current: clampCurrentState(rawCurrent, derived),
      lastSavedAt:
        typeof parsed.lastSavedAt === 'string'
          ? parsed.lastSavedAt
          : fallback.lastSavedAt,
    };
  } catch {
    return fallback;
  }
}

export function saveSheetToStorage(sheet: CharacterSheetState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sheet));
  } catch {
    // Ignore storage quota errors gracefully
  }
}
