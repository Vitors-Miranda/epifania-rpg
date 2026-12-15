import {
  ATTRIBUTE_SCALE_TIERS,
  campaignConfig,
  SKILL_DEFINITIONS,
  type AttributeKey,
  type AttributeScaleTier,
} from '../config/campaignConfig';
import type {
  AttributesMap,
  CharacterSheetState,
  CurrentSessionState,
  DerivedMaximums,
  HealthStatus,
  RelationshipEntry,
  SanityStatus,
  StressStatus,
} from '../types/character';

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

  // Estresse Máximo: base da campanha (6) modulada por Presença (-1 em PRE 2, +1 em PRE 4-5)
  const presenceStressShift = PRE >= 4 ? 1 : PRE <= 2 ? -1 : 0;
  const maxStress = Math.max(
    3,
    campaignConfig.MAX_STRESS_DEFAULT + presenceStressShift
  );

  // Sanidade / Lucidez Máxima: base da campanha (10) modulada por Intelecto (INT - 4)
  const maxSanity = Math.max(4, campaignConfig.MAX_SANITY_DEFAULT + (INT - 4));

  const maxWillpower = campaignConfig.MAX_WILLPOWER_DEFAULT;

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
    maxWillpower,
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
    willpower: Math.min(Math.max(0, current.willpower), derived.maxWillpower),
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
    current: {
      health: derived.maxHealth,
      stress: 0,
      sanity: derived.maxSanity,
      willpower: 2,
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

export function getStressStatus(current: number, max: number): StressStatus {
  if (current >= max) return 'No Limite / Colapso';
  if (current >= Math.ceil(max / 2)) return 'Sob Tensão';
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
      willpower:
        typeof parsedCurrent.willpower === 'number'
          ? parsedCurrent.willpower
          : fallback.current.willpower,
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
