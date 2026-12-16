import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const SEED_ITEMS = [
  {
    id: 'eq-soco-ingles',
    name: 'Soco Inglês / Porrete',
    category: 'Armas',
    price: 15,
    weight: 0.5,
    summary: 'Bônus +1 • Dano 1 • Engajado',
    description:
      'Arma discreta para combate próximo em becos ou corredores estreitos de trem.',
    bonus: '+1',
    damage: '1',
    range: 'Engajado',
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
    bonus: '+1',
    damage: '2',
    range: 'Engajado / Curto',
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
    bonus: '+2',
    damage: '2',
    range: 'Engajado',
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
    bonus: '+1',
    damage: '2',
    range: 'Médio',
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
    bonus: '+2',
    damage: '2',
    range: 'Médio',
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
    bonus: '+1 (+2 Engajado)',
    damage: '3',
    range: 'Curto',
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
    bonus: '+2',
    damage: '2',
    range: 'Longo',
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
    bonus: '+2',
    damage: '2 (CdT 4)',
    range: 'Médio',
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
    damage: '3 (Explosão 7)',
    range: 'Médio',
  },
  {
    id: 'eq-sobretudo-couro',
    name: 'Sobretudo de Couro Reforçado',
    category: 'Armaduras',
    price: 110,
    weight: 1,
    summary: 'Armadura 2 • Discreto',
    description:
      'Sobretudo pesado com forro reforçado; discreto em público e protege contra intempéries.',
    armor: '2',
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
    armor: '4 (-1 Mobilidade)',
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
    armor: '+1 (cumulativa)',
  },
  {
    id: 'eq-maleta-medica',
    name: 'Maleta Médica Profissional',
    category: 'Investigação e Sobrevivência',
    price: 150,
    weight: 1,
    summary: '+2 em Medicina / Prim. Socorros',
    description:
      'Conjunto completo de suturas, antissépticos, morfina e ataduras de campo.',
    bonus: '+2 Medicina',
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
    range: 'Médio',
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
    bonus: '+1 Investigação',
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
    bonus: '+1 Ofícios',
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
    bonus: '+1 Ocultismo',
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
  },
];

const SEED_ABILITIES = [
  // 23 Especialidades Comuns
  {
    id: 'esp-guarda-costas',
    name: 'Guarda-Costas',
    category: 'especialidade',
    maxStacks: 1,
    description:
      'Se alguém em alcance Curto for atingido por um ataque, você pode se jogar na frente (não conta como ação). Role Mobilidade (pode forçar); com 1+ sucessos, você sofre o dano no lugar do aliado.',
  },
  {
    id: 'esp-compaixao',
    name: 'Compaixão',
    category: 'especialidade',
    maxStacks: 1,
    description:
      'Você pode forçar qualquer rolagem baseada em Presença duas vezes, em vez de apenas uma.',
  },
  {
    id: 'esp-reflexos-rapidos',
    name: 'Reflexos Rápidos',
    category: 'especialidade',
    maxStacks: 1,
    description:
      'Você compra duas cartas de iniciativa em vez de uma e escolhe qual usar.',
  },
  {
    id: 'esp-cirurgiao-campo',
    name: 'Cirurgião de Campo',
    category: 'especialidade',
    maxStacks: 1,
    description:
      'Você recebe +1 em Medicina / Primeiros Socorros ao tratar alguém prestes a morrer de um ferimento crítico.',
  },
  {
    id: 'esp-peso-pena',
    name: 'Peso-Pena',
    category: 'especialidade',
    maxStacks: 1,
    description:
      'Ao bloquear em combate corpo a corpo, você pode usar Agilidade em vez de Força.',
  },
  {
    id: 'esp-sexto-sentido',
    name: 'Sexto Sentido',
    category: 'especialidade',
    maxStacks: 1,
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
    maxStacks: 1,
    description:
      'Você recebe +1 em Combate Corpo a Corpo se sacrificar sua ação rápida na rodada.',
  },
  {
    id: 'esp-curandeiro',
    name: 'Curandeiro',
    category: 'especialidade',
    maxStacks: 1,
    description:
      'O tempo de recuperação de ferimentos críticos é reduzido pela metade para você.',
  },
  {
    id: 'esp-inquisitivo',
    name: 'Inquisitivo',
    category: 'especialidade',
    maxStacks: 1,
    description:
      'Você pode forçar qualquer rolagem baseada em Intelecto duas vezes, em vez de apenas uma.',
  },
  {
    id: 'esp-assassino',
    name: 'Assassino',
    category: 'especialidade',
    maxStacks: 1,
    description:
      'Quando seu inimigo sofre um ferimento crítico, você rola duas vezes na tabela e escolhe o resultado.',
  },
  {
    id: 'esp-sortudo',
    name: 'Sortudo',
    category: 'especialidade',
    maxStacks: 1,
    description:
      'Quando você sofre um ferimento crítico, pode rolar os dados novamente e escolher o resultado que preferir.',
  },
  {
    id: 'esp-ameacador',
    name: 'Ameaçador',
    category: 'especialidade',
    maxStacks: 1,
    description:
      'Você pode rolar Persuasão usando Força em vez de Presença ao intimidar alguém.',
  },
  {
    id: 'esp-impiedoso',
    name: 'Impiedoso',
    category: 'especialidade',
    maxStacks: 1,
    description:
      'Você pode executar um golpe de misericórdia sem precisar rolar Presença.',
  },
  {
    id: 'esp-musico',
    name: 'Músico',
    category: 'especialidade',
    maxStacks: 1,
    description:
      'Você recebe +1 em rolagens de Persuasão quando cantar ou tocar um instrumento for útil.',
  },
  {
    id: 'esp-mula-carga',
    name: 'Mula de Carga',
    category: 'especialidade',
    maxStacks: 1,
    description: 'Seu limite de carga aumenta em +2.',
  },
  {
    id: 'esp-saque-rapido',
    name: 'Saque Rápido',
    category: 'especialidade',
    maxStacks: 1,
    description: 'Você saca sua arma tão rápido que não consome uma ação.',
  },
  {
    id: 'esp-imprudente',
    name: 'Imprudente',
    category: 'especialidade',
    maxStacks: 1,
    description:
      'Você pode forçar qualquer rolagem baseada em Agilidade duas vezes, em vez de apenas uma.',
  },
  {
    id: 'esp-segundo-folego',
    name: 'Segundo Fôlego',
    category: 'especialidade',
    maxStacks: 1,
    description:
      'Quando ficar quebrado, role Vigor imediatamente (não pode forçar). Para cada sucesso, recupera 1 ponto de Saúde ou Determinação (uma vez por estado quebrado; não cura ferimentos críticos).',
  },
  {
    id: 'esp-atirador-elite',
    name: 'Atirador de Elite',
    category: 'especialidade',
    maxStacks: 1,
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
    maxStacks: 1,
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

  // 15 Dons / Paranormal
  {
    id: 'dom-sexto-sentido-agudo',
    name: 'Sexto Sentido Agudo',
    category: 'dom',
    discipline: 'Clarividência',
    costLabel: '1 a 3 Estresse',
    minCost: 1,
    maxCost: 3,
    maxStacks: 1,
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
    maxStacks: 1,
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
    maxStacks: 1,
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
    maxStacks: 1,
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
    maxStacks: 1,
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
    maxStacks: 1,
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
    maxStacks: 1,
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
    maxStacks: 1,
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
    maxStacks: 1,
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
    maxStacks: 1,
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
    maxStacks: 1,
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
    maxStacks: 1,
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
    maxStacks: 1,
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
    maxStacks: 1,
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
    maxStacks: 1,
    description:
      'Interroga resquícios espirituais de um cadáver (morto há até 7 dias com 2 de Estresse, ou até 1 ano com 3 de Estresse), obtendo resposta sincera a uma pergunta objetiva por sucesso.',
  },
];

async function main() {
  for (const item of SEED_ITEMS) {
    await prisma.catalogItem.upsert({
      where: { id: item.id },
      update: item,
      create: item,
    });
  }

  for (const ability of SEED_ABILITIES) {
    await prisma.catalogAbility.upsert({
      where: { id: ability.id },
      update: ability,
      create: ability,
    });
  }

  const count = await prisma.character.count();
  if (count === 0) {
    await prisma.character.create({
      data: {
        firstName: 'Clara',
        lastName: 'Vance',
        archetype: 'Investigadora de Campo',
        appearance:
          'Sobretudo de lã grafite, chapéu clochê discreto, olhar atento e cicatriz fina na mão esquerda.',
        portraitUrl: '',
        portraitFilter: 'sepia',
        keyAttribute: 'INT',
        attrFor: 3,
        attrAgi: 3,
        attrInt: 5,
        attrPre: 3,
        currentHealth: 4,
        maxHealth: 4,
        currentStress: 0,
        currentSanity: 11,
        maxSanity: 11,
        moneyBalance: 760,
        moneySpent: 240,
        notes:
          'Verificar o manifesto de carga da estação de Linz e comparar com o carimbo da Agência Argus.',
        pride: 'Nunca deixo uma pista para trás, custe o que custar.',
        prideUsedInSession: false,
        flaw: 'Obsessão perigosa por respostas mesmo sob fogo cruzado.',
        darkSecret:
          'Testemunhei o desaparecimento do vagão 7 em 1931 e ocultei o relatório real da Agência.',
        darkSecretHidden: true,
        bigDream:
          'Descobrir quem opera os desvios ferroviários clandestinos antes que o Expresso chegue ao fim da linha.',
        skills: {
          create: [
            { skillId: 'observation', level: 2 },
            { skillId: 'investigation', level: 2 },
            { skillId: 'occult', level: 2 },
            { skillId: 'marksmanship', level: 2 },
            { skillId: 'persuasion', level: 2 },
          ],
        },
        items: {
          create: [
            { itemId: 'eq-revolver-38', quantity: 1 },
            { itemId: 'eq-sobretudo-couro', quantity: 1, currentArmorRating: 2 },
            { itemId: 'eq-racao-viagem', quantity: 1 },
          ],
        },
        abilities: {
          create: [
            { abilityId: 'esp-inquisitivo', selectedPotency: 0 },
            { abilityId: 'dom-sexto-sentido-agudo', selectedPotency: 1 },
          ],
        },
      },
    });
  }

  console.log('Seed concluído: catálogo e investigador inicial garantidos.');
}

main()
  .catch((err) => {
    console.error('Erro ao executar seed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
