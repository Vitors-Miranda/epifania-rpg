import type { CatalogTalent } from '../types/character';

export const SPECIALTIES_CATALOG: CatalogTalent[] = [
  // 23 Especialidades Comuns
  {
    id: 'esp-guarda-costas',
    name: 'Guarda-Costas',
    category: 'especialidade',
    description:
      'Se alguém em alcance Curto for atingido por um ataque, você pode se jogar na frente (não conta como ação). Role Mobilidade (pode forçar); com 1+ sucessos, você sofre o dano no lugar do aliado.',
  },
  {
    id: 'esp-compaixao',
    name: 'Compaixão',
    category: 'especialidade',
    description:
      'Você pode forçar qualquer rolagem baseada em Presença duas vezes, em vez de apenas uma.',
  },
  {
    id: 'esp-reflexos-rapidos',
    name: 'Reflexos Rápidos',
    category: 'especialidade',
    description:
      'Você compra duas cartas de iniciativa em vez de uma e escolhe qual usar.',
  },
  {
    id: 'esp-cirurgiao-campo',
    name: 'Cirurgião de Campo',
    category: 'especialidade',
    description:
      'Você recebe +1 em Medicina / Primeiros Socorros ao tratar alguém prestes a morrer de um ferimento crítico.',
  },
  {
    id: 'esp-peso-pena',
    name: 'Peso-Pena',
    category: 'especialidade',
    description:
      'Ao bloquear em combate corpo a corpo, você pode usar Agilidade em vez de Força.',
  },
  {
    id: 'esp-sexto-sentido',
    name: 'Sexto Sentido',
    category: 'especialidade',
    description:
      'Você pode rolar Observação usando Presença em vez de Intelecto para detectar ameaças se aproximando.',
  },
  {
    id: 'esp-calejado',
    name: 'Calejado',
    category: 'especialidade',
    maxStacks: 3,
    description:
      'Sua Determinação máxima aumenta em +1 (pode ser escolhida até três vezes).',
  },
  {
    id: 'esp-golpe-pesado',
    name: 'Golpe Pesado',
    category: 'especialidade',
    description:
      'Você recebe +1 em Combate Corpo a Corpo se sacrificar sua ação rápida na rodada.',
  },
  {
    id: 'esp-curandeiro',
    name: 'Curandeiro',
    category: 'especialidade',
    description:
      'O tempo de recuperação de ferimentos críticos é reduzido pela metade para você.',
  },
  {
    id: 'esp-inquisitivo',
    name: 'Inquisitivo',
    category: 'especialidade',
    description:
      'Você pode forçar qualquer rolagem baseada em Intelecto duas vezes, em vez de apenas uma.',
  },
  {
    id: 'esp-assassino',
    name: 'Assassino',
    category: 'especialidade',
    description:
      'Quando seu inimigo sofre um ferimento crítico, você rola duas vezes na tabela e escolhe o resultado.',
  },
  {
    id: 'esp-sortudo',
    name: 'Sortudo',
    category: 'especialidade',
    description:
      'Quando você sofre um ferimento crítico, pode rolar os dados novamente e escolher o resultado que preferir.',
  },
  {
    id: 'esp-ameacador',
    name: 'Ameaçador',
    category: 'especialidade',
    description:
      'Você pode rolar Persuasão usando Força em vez de Presença ao intimidar alguém.',
  },
  {
    id: 'esp-impiedoso',
    name: 'Impiedoso',
    category: 'especialidade',
    description:
      'Você pode executar um golpe de misericórdia sem precisar rolar Presença.',
  },
  {
    id: 'esp-musico',
    name: 'Músico',
    category: 'especialidade',
    description:
      'Você recebe +1 em rolagens de Persuasão quando cantar ou tocar um instrumento for útil.',
  },
  {
    id: 'esp-mula-carga',
    name: 'Mula de Carga',
    category: 'especialidade',
    description: 'Seu limite de carga aumenta em +2.',
  },
  {
    id: 'esp-saque-rapido',
    name: 'Saque Rápido',
    category: 'especialidade',
    description: 'Você saca sua arma tão rápido que não consome uma ação.',
  },
  {
    id: 'esp-imprudente',
    name: 'Imprudente',
    category: 'especialidade',
    description:
      'Você pode forçar qualquer rolagem baseada em Agilidade duas vezes, em vez de apenas uma.',
  },
  {
    id: 'esp-segundo-folego',
    name: 'Segundo Fôlego',
    category: 'especialidade',
    description:
      'Quando ficar quebrado, role Vigor imediatamente (não pode forçar). Para cada sucesso, recupera 1 ponto de Saúde ou Determinação (uma vez por estado quebrado; não cura ferimentos críticos).',
  },
  {
    id: 'esp-atirador-elite',
    name: 'Atirador de Elite',
    category: 'especialidade',
    description:
      'Você recebe +1 em Pontaria ao disparar um tiro único (não automático) em alcance Longo ou superior, a partir de uma posição oculta.',
  },
  {
    id: 'esp-resistente',
    name: 'Resistente',
    category: 'especialidade',
    maxStacks: 3,
    description:
      'Sua Saúde máxima aumenta em +1 (pode ser escolhida até três vezes).',
  },
  {
    id: 'esp-garra-verdadeira',
    name: 'Garra Verdadeira',
    category: 'especialidade',
    description:
      'Você pode forçar qualquer rolagem baseada em Força duas vezes, em vez de apenas uma.',
  },
  {
    id: 'esp-especialista-armas',
    name: 'Especialista em Armas',
    category: 'especialidade',
    maxStacks: 99,
    description:
      'Você recebe +1 ao usar um tipo específico de arma (ou combate desarmado). Pode ser escolhido várias vezes para armas diferentes.',
  },

  // 15 Dons / Paranormal organizados por Disciplina Mística
  {
    id: 'dom-sexto-sentido-agudo',
    name: 'Sexto Sentido Agudo',
    category: 'dom',
    discipline: 'Clarividência',
    costLabel: '1 a 3 Estresse',
    minCost: 1,
    maxCost: 3,
    description:
      'Detecta presenças ocultas e anomalias por uma cena (alcance Médio em Potência 1, Longo em Potência 2 ou através de paredes em Potência 3) e concede +1 por ponto de Estresse investido em Observação e Intuição.',
  },
  {
    id: 'dom-visao-retrospectiva',
    name: 'Visão Retrospectiva / Psicometria',
    category: 'dom',
    discipline: 'Clarividência',
    costLabel: '1 a 3 Estresse',
    minCost: 1,
    maxCost: 3,
    description:
      'Ao tocar um objeto ou local, vislumbra ecos emocionais e eventos passados (últimas horas em Potência 1, últimos dias em Potência 2 ou décadas em Potência 3).',
  },
  {
    id: 'dom-premonicao-efemera',
    name: 'Premonição Efêmera',
    category: 'dom',
    discipline: 'Clarividência',
    costLabel: '2 Estresse • Ação Rápida',
    minCost: 2,
    maxCost: 2,
    description:
      'Antecipa frações de segundo no futuro, concedendo +2 em Mobilidade para esquivar ou permitindo rerrolar uma tentativa falha de defesa/bloqueio na mesma rodada.',
  },
  {
    id: 'dom-impulso-cinetico',
    name: 'Impulso Cinético',
    category: 'dom',
    discipline: 'Telecinese',
    costLabel: '1 a 3 Estresse',
    minCost: 1,
    maxCost: 3,
    description:
      'Onda de impacto invisível em alcance Curto/Médio. Teste oposto contra Força Bruta do alvo; cada sucesso líquido arremessa 1 zona para trás e causa dano igual à Potência ao colidir com obstáculos.',
  },
  {
    id: 'dom-barreira-invisivel',
    name: 'Barreira Invisível',
    category: 'dom',
    discipline: 'Telecinese',
    costLabel: '1 a 3 Estresse • Ação Rápida',
    minCost: 1,
    maxCost: 3,
    description:
      'Redoma protetora que concede Classificação de Armadura temporária igual ao dobro da Potência (2, 4 ou 6) até o início do próximo turno, sem degradar.',
  },
  {
    id: 'dom-levitacao-teletransporte',
    name: 'Levitação e Teletransporte Breve',
    category: 'dom',
    discipline: 'Telecinese',
    costLabel: '2 a 3 Estresse',
    minCost: 2,
    maxCost: 3,
    description:
      'Com 2 de Estresse, levita a si mesmo ou objetos pesados (até 4 itens de carga) por uma cena. Com 3 de Estresse, teletransporta-se instantaneamente para um ponto visível em alcance Médio.',
  },
  {
    id: 'dom-sussurro-mental',
    name: 'Sussurro Mental / Telepatia',
    category: 'dom',
    discipline: 'Manipulação Mental',
    costLabel: '1 a 3 Estresse',
    minCost: 1,
    maxCost: 3,
    description:
      'Elo psíquico em alcance Médio para ler sentimentos superficiais (Potência 1), memórias recentes (Potência 2) ou segredos profundos (Potência 3), resistido por Intuição.',
  },
  {
    id: 'dom-veu-ilusao',
    name: 'Véu de Ilusão',
    category: 'dom',
    discipline: 'Manipulação Mental',
    costLabel: '1 a 3 Estresse',
    minCost: 1,
    maxCost: 3,
    description:
      'Cria miragens na zona por uma cena: sons e passos (Potência 1), imagens estáticas (Potência 2) ou cena complexa em movimento (Potência 3), discernida com Observação ou Intuição.',
  },
  {
    id: 'dom-comando-hipnotico',
    name: 'Comando Hipnótico',
    category: 'dom',
    discipline: 'Manipulação Mental',
    costLabel: '2 a 3 Estresse',
    minCost: 2,
    maxCost: 3,
    description:
      'Implanta uma ordem curta na mente de um alvo que possa ouvi-lo (resistido por Intuição). Dura 1 turno com 2 de Estresse ou uma cena inteira com 3 de Estresse, desde que não seja autodestrutiva.',
  },
  {
    id: 'dom-centelha-incendiaria',
    name: 'Centelha Incendiária',
    category: 'dom',
    discipline: 'Piromancia',
    costLabel: '1 a 3 Estresse',
    minCost: 1,
    maxCost: 3,
    description:
      'Inflama objetos ou alvos em alcance Médio, iniciando fogo ativo com Intensidade igual ao dobro da Potência investida (2, 4 ou 6).',
  },
  {
    id: 'dom-arco-voltaico',
    name: 'Arco Voltaico',
    category: 'dom',
    discipline: 'Piromancia',
    costLabel: '1 a 3 Estresse',
    minCost: 1,
    maxCost: 3,
    description:
      'Descarga bioelétrica em alcance Curto/Médio que causa dano igual à Potência + 1 por sucesso extra, ignorando armaduras metálicas e saltando para alvos extras na mesma zona com sucessos adicionais.',
  },
  {
    id: 'dom-absorcao-termica',
    name: 'Absorção Térmica',
    category: 'dom',
    discipline: 'Piromancia',
    costLabel: '1 a 2 Estresse • Ação Rápida',
    minCost: 1,
    maxCost: 2,
    description:
      'Drena calor ou eletricidade da zona, apagando chamas mundanas com 1 de Estresse ou reduzindo em 2 pontos por Estresse investido o dano de fogo, explosões e descargas.',
  },
  {
    id: 'dom-manto-penumbra',
    name: 'Manto de Penumbra',
    category: 'dom',
    discipline: 'Necromancia e Sombras',
    costLabel: '1 a 3 Estresse',
    minCost: 1,
    maxCost: 3,
    description:
      'Dobra as sombras ao redor por uma cena: +2 em Furtividade (Potência 1), invisibilidade na penumbra (Potência 2) ou camuflagem estendida para até 3 aliados próximos (Potência 3).',
  },
  {
    id: 'dom-toque-entropico',
    name: 'Toque Entrópico',
    category: 'dom',
    discipline: 'Necromancia e Sombras',
    costLabel: '1 a 3 Estresse',
    minCost: 1,
    maxCost: 3,
    description:
      'Ataque em alcance Engajado que causa 1 de dano direto por ponto de Estresse gasto (ignorando armadura regular) e cura 1 ponto de Saúde do conjurador a cada 2 pontos de dano causados.',
  },
  {
    id: 'dom-comunhao-mortos',
    name: 'Comunhão com os Mortos',
    category: 'dom',
    discipline: 'Necromancia e Sombras',
    costLabel: '2 a 3 Estresse',
    minCost: 2,
    maxCost: 3,
    description:
      'Interroga resquícios espirituais de um cadáver (morto há até 7 dias com 2 de Estresse, ou até 1 ano com 3 de Estresse), obtendo resposta sincera a uma pergunta objetiva por sucesso.',
  },
];
