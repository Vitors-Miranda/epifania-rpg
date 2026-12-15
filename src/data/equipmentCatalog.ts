import type { EquipmentItem } from '../types/character';

export const EQUIPMENT_CATALOG: EquipmentItem[] = [
  // Armas (9)
  {
    id: 'eq-soco-ingles',
    name: 'Soco Inglês / Porrete',
    category: 'Armas',
    price: 15,
    weight: 0.5,
    summary: 'Bônus +1 • Dano 1 • Engajado',
    description:
      'Arma discreta para combate próximo em becos ou corredores estreitos de trem.',
    stats: {
      bonus: '+1',
      damage: '1',
      range: 'Engajado',
    },
  },
  {
    id: 'eq-faca-trincheira',
    name: 'Faca de Trincheira / Punhal',
    category: 'Armas',
    price: 25,
    weight: 0.5,
    summary: 'Bônus +1 • Dano 2 • Engajado/Curto',
    description:
      'Lâmina militar balanceada da Grande Guerra, letal em curta distância ou arremesso breve.',
    stats: {
      bonus: '+1',
      damage: '2',
      range: 'Engajado / Curto',
    },
  },
  {
    id: 'eq-bengala-estoque',
    name: 'Bengala-Estoque / Sabre',
    category: 'Armas',
    price: 60,
    weight: 1,
    summary: 'Bônus +2 • Dano 2 • Engajado',
    description:
      'Lâmina fina disfarçada como acessório civil elegante dos anos 1930.',
    stats: {
      bonus: '+2',
      damage: '2',
      range: 'Engajado',
    },
  },
  {
    id: 'eq-revolver-38',
    name: 'Revólver .38 Colt / S&W',
    category: 'Armas',
    price: 120,
    weight: 0.5,
    summary: 'Bônus +1 • Dano 2 • Médio',
    description:
      'Arma de serviço padrão dos investigadores da Argus. Robusto e não engasga.',
    stats: {
      bonus: '+1',
      damage: '2',
      range: 'Médio',
    },
  },
  {
    id: 'eq-pistola-1911',
    name: 'Pistola Automática Luger / 1911',
    category: 'Armas',
    price: 180,
    weight: 0.5,
    summary: 'Bônus +2 • Dano 2 • Médio',
    description:
      'Pistola semiautomática de alta precisão equipada com carregador rápido.',
    stats: {
      bonus: '+2',
      damage: '2',
      range: 'Médio',
    },
  },
  {
    id: 'eq-escopeta-12',
    name: 'Escopeta Calibre 12',
    category: 'Armas',
    price: 220,
    weight: 1,
    summary: 'Bônus +1 • Dano 3 • Curto',
    description:
      'Potência devastadora de curto alcance; concede +2 de bônus adicional em alcance Engajado.',
    stats: {
      bonus: '+1 (+2 Engajado)',
      damage: '3',
      range: 'Curto',
    },
  },
  {
    id: 'eq-rifle-mauser',
    name: 'Rifle de Ferrolho Mauser / Lee-Enfield',
    category: 'Armas',
    price: 280,
    weight: 1,
    summary: 'Bônus +2 • Dano 2 • Longo',
    description:
      'Fuzil de precisão com ação por ferrolho e penetração pesada em longa distância.',
    stats: {
      bonus: '+2',
      damage: '2',
      range: 'Longo',
    },
  },
  {
    id: 'eq-thompson-45',
    name: 'Submetralhadora Thompson .45',
    category: 'Armas',
    price: 450,
    weight: 2,
    summary: 'Bônus +2 • Dano 2 • CdT 4',
    description:
      'Submetralhadora icônica da década de 1930 com modo Fogo Automático (CdT 4).',
    stats: {
      bonus: '+2',
      damage: '2 (CdT 4)',
      range: 'Médio',
    },
  },
  {
    id: 'eq-granada-mk2',
    name: 'Granada de Mão Mk II',
    category: 'Armas',
    price: 90,
    weight: 0.25,
    summary: 'Dano 3 • Explosão 7 • Médio',
    description:
      'Artefato explosivo fragmentado com Poder de Explosão 7 em toda a zona atingida.',
    stats: {
      damage: '3 (Explosão 7)',
      range: 'Médio',
    },
  },

  // Armaduras (3)
  {
    id: 'eq-sobretudo-couro',
    name: 'Sobretudo de Couro Reforçado',
    category: 'Armaduras',
    price: 110,
    weight: 1,
    summary: 'Armadura 2 • Discreto',
    description:
      'Sobretudo pesado com forro reforçado; discreto em público e protege contra intempéries.',
    stats: {
      armor: '2',
    },
  },
  {
    id: 'eq-colete-argus',
    name: 'Colete Balístico Experimental da Argus',
    category: 'Armaduras',
    price: 350,
    weight: 2,
    summary: 'Armadura 4 • -1 Mobilidade',
    description:
      'Protótipo da Agência com placas de aço e seda tratada. Impõe -1 em testes de Mobilidade.',
    stats: {
      armor: '4 (-1 Mobilidade)',
    },
  },
  {
    id: 'eq-capacete-brodie',
    name: 'Capacete Militar de Aço Brodie',
    category: 'Armaduras',
    price: 75,
    weight: 1,
    summary: 'Armadura +1 cumulativa',
    description:
      'Capacete de aço estanhado com Classificação +1 cumulativa; protege contra críticos letais na cabeça.',
    stats: {
      armor: '+1 (cumulativa)',
    },
  },

  // Investigação e Sobrevivência (8)
  {
    id: 'eq-maleta-medica',
    name: 'Maleta Médica Profissional',
    category: 'Investigação e Sobrevivência',
    price: 150,
    weight: 1,
    summary: '+2 em Medicina / Prim. Socorros',
    description:
      'Conjunto completo de suturas, antissépticos, morfina e ataduras de campo.',
    stats: {
      bonus: '+2 Medicina',
    },
  },
  {
    id: 'eq-lanterna-eletrica',
    name: 'Lanterna Elétrica a Pilhas',
    category: 'Investigação e Sobrevivência',
    price: 35,
    weight: 0.5,
    summary: 'Ilumina até alcance Médio',
    description:
      'Lanterna de corpo metálico que ilumina até alcance Médio e anula penalidades de escuridão.',
    stats: {
      range: 'Médio',
    },
  },
  {
    id: 'eq-camera-portatil',
    name: 'Câmera Fotográfica Portátil',
    category: 'Investigação e Sobrevivência',
    price: 140,
    weight: 1,
    summary: '+1 em Investigação',
    description:
      'Câmera dobrável de fole para registrar cenas de crime, documentos e evidências anômalas.',
    stats: {
      bonus: '+1 Investigação',
    },
  },
  {
    id: 'eq-kit-arrombamento',
    name: 'Kit de Arrombamento com Gazuas',
    category: 'Investigação e Sobrevivência',
    price: 50,
    weight: 0.25,
    summary: '+1 em Ofícios (Trancas)',
    description:
      'Estojo de couro enrolável com gazuas e tensionadores de precisão para abrir trancas sem chave.',
    stats: {
      bonus: '+1 Ofícios',
    },
  },
  {
    id: 'eq-grimorio-ocultista',
    name: 'Grimório / Anotações Ocultistas',
    category: 'Investigação e Sobrevivência',
    price: 200,
    weight: 1,
    summary: '+1 em Ocultismo',
    description:
      'Compêndio encadernado com selos, traduções e rituais para identificação anômala.',
    stats: {
      bonus: '+1 Ocultismo',
    },
  },
  {
    id: 'eq-racao-viagem',
    name: 'Ração de Viagem 1 dia',
    category: 'Investigação e Sobrevivência',
    price: 10,
    weight: 0.25,
    summary: 'Previne Fome (1 dia)',
    description:
      'Alimento enlatado, carne curada e biscoitos secos para viagens longas.',
    stats: {},
  },
  {
    id: 'eq-cantil-agua',
    name: 'Cantil de Água 1 litro',
    category: 'Investigação e Sobrevivência',
    price: 15,
    weight: 0.5,
    summary: 'Previne Desidratação (1 dia)',
    description:
      'Cantil metálico revestido em feltro com hidratação suficiente para um dia completo.',
    stats: {},
  },
  {
    id: 'eq-caixa-municao',
    name: 'Caixa de Munição 20 cartuchos',
    category: 'Investigação e Sobrevivência',
    price: 20,
    weight: 0.25,
    summary: 'Recarrega armas de fogo',
    description:
      'Caixa de papelão reforçado com 20 cartuchos para pistolas, revólveres ou rifles.',
    stats: {},
  },
];
