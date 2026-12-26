/**
 * Seed OPCIONAL e idempotente da Arvore de Habilidades.
 * Só cria exemplos se a tabela skill_tree_nodes estiver vazia.
 * Executar manualmente: npx tsx scripts/seed-skill-tree.ts
 */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const count = await prisma.skillTreeNode.count();
  if (count > 0) {
    console.log('Arvore de Habilidades ja possui nos; seed ignorado.');
    return;
  }
  const esp1 = await prisma.skillTreeNode.create({
    data: {
      branch: 'especialidades',
      title: 'Olho Atento',
      description:
        'Voce aprende a ler detalhes que outros deixam escapar: digitais apagadas, tinta fresca e mentiras ditas com pressa.',
      icon: 'search',
      maxRank: 2,
      defaultCost: 1,
      posX: 120,
      posY: 200,
      isStarter: true,
      rankDescriptions: [
        {
          rank: 1,
          description:
            'Ao examinar uma cena, voce sempre encontra um detalhe fora do lugar que os demais ignoram.',
          cost: 1,
        },
        {
          rank: 2,
          description:
            'Sua memoria fotografica permite reconstruir mentalmente uma cena depois de deixa-la.',
          cost: 1,
        },
      ],
    },
  });
  const esp2 = await prisma.skillTreeNode.create({
    data: {
      branch: 'especialidades',
      title: 'Punho Firme',
      description:
        'Seu treino de rua ensina a manter a calma quando a conversa vira confronto.',
      icon: 'shield',
      maxRank: 2,
      defaultCost: 1,
      posX: 400,
      posY: 110,
    },
  });
  const esp3 = await prisma.skillTreeNode.create({
    data: {
      branch: 'especialidades',
      title: 'Rastro de Cinzas',
      description:
        'Voce conhece os sinais discretos de quem passou por um lugar pouco antes de voce.',
      icon: 'compass',
      maxRank: 2,
      defaultCost: 1,
      posX: 400,
      posY: 300,
    },
  });
  const dom1 = await prisma.skillTreeNode.create({
    data: {
      branch: 'dons',
      title: 'Sonho Preto',
      description:
        'Voce sonha com corredores que ainda nao visitou, e as vezes reconhece um lugar antes de entrar nele.',
      icon: 'moon',
      maxRank: 3,
      defaultCost: 1,
      posX: 880,
      posY: 200,
      isStarter: true,
      rankDescriptions: [
        {
          rank: 1,
          description:
            'Uma vez por cena, voce sente que ja esteve em um lugar novo e sabe por onde comecar a procurar.',
          cost: 1,
        },
        {
          rank: 2,
          description:
            'Seus sonhos mostram rostos familiares em situacoes de perigo, dando pistas vagas sobre o futuro.',
          cost: 1,
        },
        {
          rank: 3,
          description:
            'Voce consegue distinguir memoria verdadeira de visao onirica com um instante de concentracao.',
          cost: 2,
        },
      ],
    },
  });
  const dom2 = await prisma.skillTreeNode.create({
    data: {
      branch: 'dons',
      title: 'Voz que Chama',
      description:
        'Quando sussurra para o escuro, algo distante responde com um eco que nao deveria existir.',
      icon: 'flame',
      maxRank: 2,
      defaultCost: 1,
      posX: 1160,
      posY: 130,
    },
  });
  const dom3 = await prisma.skillTreeNode.create({
    data: {
      branch: 'dons',
      title: 'Sino Rachado',
      description:
        'Voce escuta o badalar de um sino quebrado quando o paranormal se aproxima.',
      icon: 'clock',
      maxRank: 2,
      defaultCost: 1,
      posX: 1160,
      posY: 310,
    },
  });
  await prisma.skillTreeEdge.createMany({
    data: [
      { sourceId: esp1.id, targetId: esp2.id },
      { sourceId: esp1.id, targetId: esp3.id },
      { sourceId: dom1.id, targetId: dom2.id },
      { sourceId: dom1.id, targetId: dom3.id },
    ],
  });
  console.log('Seed da Arvore de Habilidades criado (2 ramos, 6 nos).');
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
