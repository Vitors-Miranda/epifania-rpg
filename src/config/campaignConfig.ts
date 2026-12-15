export type DiceMode = 'd6_pool';

export type StressPushMode = 'stress_dice' | 'damage_stress' | 'conditions';

export type AttributeKey = 'FOR' | 'AGI' | 'INT' | 'PRE';

export interface AttributeDefinition {
  key: AttributeKey;
  name: string;
  englishRef: string;
  description: string;
  derivedFocus: string;
  mechanicalSummary: string;
  governedExamples: string[];
}

export interface AttributeScaleTier {
  level: number;
  label: string;
  summary: string;
}

export interface SkillDefinition {
  id: string;
  name: string;
  attribute: AttributeKey;
  specialty: string;
}

export interface CampaignConfig {
  SETTING_NAME: string;
  CAMPAIGN_TITLE: string;
  ERA: string;
  DICE_MODE: DiceMode;
  MAX_DICE_POOL_CAP: number;
  STARTING_ATTRIBUTE_POINTS: number;
  MIN_BASE_ATTRIBUTE: number;
  MAX_BASE_ATTRIBUTE: number;
  STRESS_PUSH_MODE: StressPushMode;
  MAX_STRESS_DEFAULT: number;
  MAX_SANITY_DEFAULT: number;
  MAX_WILLPOWER_DEFAULT: number;
}

/**
 * Parâmetros globais da campanha ajustáveis pelo Mestre.
 */
export const campaignConfig: CampaignConfig = {
  SETTING_NAME: 'Agência / Expresso Argus',
  CAMPAIGN_TITLE: 'O Protocolo do Expresso (1934)',
  ERA: 'Anos 1930',
  DICE_MODE: 'd6_pool',
  MAX_DICE_POOL_CAP: 6,
  STARTING_ATTRIBUTE_POINTS: 14,
  MIN_BASE_ATTRIBUTE: 2,
  MAX_BASE_ATTRIBUTE: 5,
  STRESS_PUSH_MODE: 'stress_dice',
  MAX_STRESS_DEFAULT: 6,
  MAX_SANITY_DEFAULT: 10,
  MAX_WILLPOWER_DEFAULT: 10,
};

export const STRESS_PUSH_MODE_LABELS: Record<
  StressPushMode,
  { title: string; badge: string; description: string }
> = {
  stress_dice: {
    title: 'Dados de Estresse',
    badge: 'Dados de Estresse',
    description:
      'Forçar uma rolagem adiciona +1 Estresse; dados de Estresse entram na pool, mas qualquer resultado 1 dispara Pânico/Falha.',
  },
  damage_stress: {
    title: 'Dano & Estresse',
    badge: 'Dano & Estresse',
    description:
      'Forçar uma rolagem exige absorver desgaste físico ou mental imediato na cena.',
  },
  conditions: {
    title: 'Condições',
    badge: 'Condições',
    description:
      'Forçar uma rolagem impõe uma Condição narrativa ou penalidade persistente ao agente.',
  },
};

export const ATTRIBUTE_SCALE_TIERS: AttributeScaleTier[] = [
  {
    level: 1,
    label: 'Fraco',
    summary: 'Abaixo da média humana; vulnerável sob pressão direta.',
  },
  {
    level: 2,
    label: 'Mediano',
    summary: 'Padrão civil dos anos 1930; piso inicial na criação.',
  },
  {
    level: 3,
    label: 'Capaz',
    summary: 'Treinamento sólido de campo; base confiável em testes.',
  },
  {
    level: 4,
    label: 'Excepcional',
    summary: 'Talento notável acima da média da Agência Argus.',
  },
  {
    level: 5,
    label: 'Extraordinário',
    summary: 'Ápice humano; limite máximo inicial (ideal para Atributo-Chave).',
  },
];

export const ATTRIBUTE_DEFINITIONS: AttributeDefinition[] = [
  {
    key: 'FOR',
    name: 'Força',
    englishRef: 'Strength',
    description: 'Potência física, carga e impacto corpo a corpo.',
    derivedFocus: 'Vida Máx. & Resistência Física',
    mechanicalSummary:
      'Compõe diretamente a Vida Máxima (⌈(FOR+AGI)/2⌉+1) e a Resistência Física, além de governar testes de força bruta, arrombamentos e combate próximo.',
    governedExamples: ['Briga', 'Vigor / Atletismo', 'Combate Corpo a Corpo'],
  },
  {
    key: 'AGI',
    name: 'Agilidade',
    englishRef: 'Agility',
    description: 'Reflexos, mobilidade, furtividade e pontaria.',
    derivedFocus: 'Vida Máx. & Iniciativa',
    mechanicalSummary:
      'Contribui para a Vida Máxima e Resistência Física. Base principal para disparos com armas de fogo dos anos 1930, esquiva, perseguições e infiltração.',
    governedExamples: ['Pontaria', 'Furtividade', 'Mobilidade / Esquiva'],
  },
  {
    key: 'INT',
    name: 'Intelecto',
    englishRef: 'Wits / Intellect',
    description: 'Análise, investigação, leitura do ambiente e lucidez.',
    derivedFocus: 'Sanidade Máx. & Dedução',
    mechanicalSummary:
      'Define o ajuste da Sanidade Máxima (Base 10 + INT − 4) e compõe a Resistência Mental. Sustenta perícia investigativa, decifração e estudo do Véu.',
    governedExamples: ['Observação', 'Ocultismo & Arquivos', 'Tecnologia / Mecânica'],
  },
  {
    key: 'PRE',
    name: 'Presença',
    englishRef: 'Empathy / Presence',
    description: 'Influência, leitura de intenções, firmeza emocional e cuidados.',
    derivedFocus: 'Estresse Máx. & Controle',
    mechanicalSummary:
      'Modula o teto de Estresse Máximo (Base 6 ± PRE) e a Resistência Mental. Essencial em interrogatórios, diplomacia, primeiros socorros e contenção emocional.',
    governedExamples: ['Persuasão', 'Intuição / Manipulação', 'Primeiros Socorros'],
  },
];

export const SKILL_DEFINITIONS: SkillDefinition[] = [
  {
    id: 'observation',
    name: 'Observação',
    attribute: 'INT',
    specialty: 'Pistas, vagões e rastros anômalos',
  },
  {
    id: 'marksmanship',
    name: 'Pontaria',
    attribute: 'AGI',
    specialty: 'Revólver .38 & carabina',
  },
  {
    id: 'persuasion',
    name: 'Persuasão',
    attribute: 'PRE',
    specialty: 'Interrogatório, etiqueta e barganha',
  },
  {
    id: 'occult',
    name: 'Ocultismo & Arquivos',
    attribute: 'INT',
    specialty: 'Dossiês proibidos da Argus e o Véu',
  },
  {
    id: 'stealth',
    name: 'Furtividade',
    attribute: 'AGI',
    specialty: 'Infiltração em cabines e vigilância',
  },
  {
    id: 'brawl',
    name: 'Briga',
    attribute: 'FOR',
    specialty: 'Luta corporal e contenção',
  },
  {
    id: 'endurance',
    name: 'Vigor',
    attribute: 'FOR',
    specialty: 'Esforço físico e resistência ao frio',
  },
  {
    id: 'medicine',
    name: 'Primeiros Socorros',
    attribute: 'PRE',
    specialty: 'Estabilizar feridos e acalmar choque',
  },
];
