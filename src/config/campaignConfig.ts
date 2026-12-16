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
  MAX_NORMAL_ATTRIBUTE: number;
  MAX_BASE_ATTRIBUTE: number;
  STARTING_SKILL_POINTS: number;
  MAX_SKILL_CREATION_LEVEL: number;
  STARTING_MONEY: number;
  STRESS_PUSH_MODE: StressPushMode;
  MAX_STRESS_DEFAULT: number;
  MAX_SANITY_DEFAULT: number;
}

/**
 * Parâmetros globais da campanha ajustáveis pelo Mestre.
 */
export const campaignConfig: CampaignConfig = {
  SETTING_NAME: 'Epifania',
  CAMPAIGN_TITLE: 'Expresso',
  ERA: 'Anos 1930',
  DICE_MODE: 'd6_pool',
  MAX_DICE_POOL_CAP: 6,
  STARTING_ATTRIBUTE_POINTS: 14,
  MIN_BASE_ATTRIBUTE: 2,
  MAX_NORMAL_ATTRIBUTE: 4,
  MAX_BASE_ATTRIBUTE: 5,
  STARTING_SKILL_POINTS: 10,
  MAX_SKILL_CREATION_LEVEL: 3,
  STARTING_MONEY: 1000,
  STRESS_PUSH_MODE: 'stress_dice',
  MAX_STRESS_DEFAULT: 6,
  MAX_SANITY_DEFAULT: 10,
};

export const STRESS_PUSH_MODE_LABELS: Record<
  StressPushMode,
  { title: string; badge: string; description: string }
> = {
  stress_dice: {
    title: 'Dados de Estresse',
    badge: 'Dados de Estresse',
    description:
      'Forçar uma rolagem re-rola dados sem 6; se algum dado tirar 1 após forçar, soma +1 Estresse.',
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
    summary: 'Teto padrão para atributos comuns; talento notável.',
  },
  {
    level: 5,
    label: 'Extraordinário',
    summary: 'Ápice humano; permitido exclusivamente no Atributo-Chave.',
  },
];

export const ATTRIBUTE_DEFINITIONS: AttributeDefinition[] = [
  {
    key: 'FOR',
    name: 'Força',
    englishRef: 'Strength',
    description: 'Potência física, carga e impacto corpo a corpo.',
    derivedFocus: 'Vida Máx. & Carga',
    mechanicalSummary:
      'Compõe diretamente a Vida Máxima (⌈(FOR+AGI)/2⌉+1) e o Limite de Carga (FOR×2). Governa combate corpo a corpo, vigor e força bruta.',
    governedExamples: ['Combate Corpo a Corpo', 'Vigor', 'Força Bruta'],
  },
  {
    key: 'AGI',
    name: 'Agilidade',
    englishRef: 'Agility',
    description: 'Reflexos, mobilidade, furtividade e pontaria.',
    derivedFocus: 'Vida Máx. & Iniciativa',
    mechanicalSummary:
      'Contribui para a Vida Máxima e Resistência Física. Base principal para disparos, esquiva, infiltração e destreza manual.',
    governedExamples: ['Pontaria', 'Furtividade', 'Mobilidade'],
  },
  {
    key: 'INT',
    name: 'Intelecto',
    englishRef: 'Wits / Intellect',
    description: 'Análise, investigação, leitura do ambiente e lucidez.',
    derivedFocus: 'Sanidade Máx. & Dons',
    mechanicalSummary:
      'Define o ajuste da Sanidade Máxima (10 + INT − 4) e compõe o teto inicial de Especialidades e Dons ⌊(INT+PRE)/2⌋.',
    governedExamples: ['Observação', 'Investigação', 'Ocultismo'],
  },
  {
    key: 'PRE',
    name: 'Presença',
    englishRef: 'Empathy / Presence',
    description: 'Influência, leitura de intenções, firmeza emocional e cuidados.',
    derivedFocus: 'Dons & Resistência Mental',
    mechanicalSummary:
      'Compõe a Resistência Mental e o teto inicial de Especialidades e Dons ⌊(INT+PRE)/2⌋. Sustenta persuasão, intuição e medicina.',
    governedExamples: ['Persuasão', 'Intuição', 'Medicina / Prim. Socorros'],
  },
];

// 15 Perícias Oficiais de Epifania (Anos 1930)
export const SKILL_DEFINITIONS: SkillDefinition[] = [
  {
    id: 'brawl',
    name: 'Combate Corpo a Corpo',
    attribute: 'FOR',
    specialty: 'Briga, bloqueios e golpes próximos',
  },
  {
    id: 'endurance',
    name: 'Vigor',
    attribute: 'FOR',
    specialty: 'Resistência física, fôlego e esforço',
  },
  {
    id: 'force',
    name: 'Força Bruta',
    attribute: 'FOR',
    specialty: 'Arrombar, erguer e empurrar cargas',
  },
  {
    id: 'marksmanship',
    name: 'Pontaria',
    attribute: 'AGI',
    specialty: 'Revólver .38, pistola e carabina',
  },
  {
    id: 'stealth',
    name: 'Furtividade',
    attribute: 'AGI',
    specialty: 'Infiltração em cabines e vigilância',
  },
  {
    id: 'mobility',
    name: 'Mobilidade',
    attribute: 'AGI',
    specialty: 'Esquiva, corrida, saltos e reflexos',
  },
  {
    id: 'sleight',
    name: 'Ofícios & Mãos Leves',
    attribute: 'AGI',
    specialty: 'Gazuas, sabotagem e destreza fina',
  },
  {
    id: 'observation',
    name: 'Observação',
    attribute: 'INT',
    specialty: 'Pistas, vagões e rastros anômalos',
  },
  {
    id: 'investigation',
    name: 'Investigação',
    attribute: 'INT',
    specialty: 'Análise forense, arquivos e dedução',
  },
  {
    id: 'occult',
    name: 'Ocultismo',
    attribute: 'INT',
    specialty: 'Rituais, o Véu e invocação de Dons',
  },
  {
    id: 'technology',
    name: 'Tecnologia & Mecânica',
    attribute: 'INT',
    specialty: 'Motores, rádios e reparos dos anos 1930',
  },
  {
    id: 'persuasion',
    name: 'Persuasão',
    attribute: 'PRE',
    specialty: 'Interrogatório, etiqueta, intimidação e música',
  },
  {
    id: 'empathy',
    name: 'Intuição',
    attribute: 'PRE',
    specialty: 'Leitura de intenções e resistência mental',
  },
  {
    id: 'medicine',
    name: 'Medicina / Prim. Socorros',
    attribute: 'PRE',
    specialty: 'Estabilizar feridos e tratar choque',
  },
  {
    id: 'command',
    name: 'Liderança & Sangue-Frio',
    attribute: 'PRE',
    specialty: 'Manter a calma do grupo sob pânico',
  },
];
