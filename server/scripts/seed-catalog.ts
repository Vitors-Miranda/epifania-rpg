import { PrismaClient } from '@prisma/client';
import { EQUIPMENT_CATALOG } from '../../src/data/equipmentCatalog';
import { SPECIALTIES_CATALOG } from '../../src/data/specialtiesCatalog';

const prisma = new PrismaClient();

/**
 * Seed idempotente do catalogo global:
 * - cria apenas registros ausentes (nunca sobrescreve edicoes do Mestre);
 * - importa tambem itens/habilidades nao-customizados ja existentes no banco.
 */
async function main() {
  let giftsCreated = 0;
  let equipmentCreated = 0;

  const existingAbilities = await prisma.catalogAbility.findMany({
    where: { isCustom: false },
  });
  const existingItems = await prisma.catalogItem.findMany({
    where: { isCustom: false },
  });

  const giftCandidates = [
    ...SPECIALTIES_CATALOG.map((g) => ({
      id: g.id,
      name: g.name,
      category: g.category === 'dom' ? 'dom' : 'especialidade',
      discipline: g.discipline ?? null,
      costLabel: g.costLabel ?? null,
      minCost: g.minCost ?? (g.category === 'dom' ? 1 : 0),
      maxCost: g.maxCost ?? (g.category === 'dom' ? 1 : 0),
      maxStacks: g.maxStacks ?? 1,
      slotCost: 1,
      description: g.description,
      isActive: true,
    })),
    ...existingAbilities.map((g) => ({
      id: g.id,
      name: g.name,
      category: g.category === 'dom' ? 'dom' : 'especialidade',
      discipline: g.discipline ?? null,
      costLabel: g.costLabel ?? null,
      minCost: g.minCost,
      maxCost: g.maxCost,
      maxStacks: g.maxStacks,
      slotCost: 1,
      description: g.description,
      isActive: true,
    })),
  ];

  const equipmentCandidates = [
    ...EQUIPMENT_CATALOG.map((i) => ({
      id: i.id,
      name: i.name,
      category: i.category,
      price: i.price,
      weight: i.weight,
      description: i.description,
      summary: i.summary,
      bonus: i.stats?.bonus ?? null,
      damage: i.stats?.damage ?? null,
      range: i.stats?.range ?? null,
      armor: i.stats?.armor ?? null,
      imageUrl: i.imageUrl ?? null,
      isActive: true,
    })),
    ...existingItems.map((i) => ({
      id: i.id,
      name: i.name,
      category: i.category,
      price: i.price,
      weight: i.weight,
      description: i.description,
      summary: i.summary,
      bonus: i.bonus,
      damage: i.damage,
      range: i.range,
      armor: i.armor,
      imageUrl: i.imageUrl,
      isActive: true,
    })),
  ];

  const seenGiftIds = new Set<string>();
  for (const gift of giftCandidates) {
    if (seenGiftIds.has(gift.id)) continue;
    seenGiftIds.add(gift.id);
    const result = await prisma.catalogGift.createMany({
      data: [gift],
      skipDuplicates: true,
    });
    giftsCreated += result.count;
  }

  const seenItemIds = new Set<string>();
  for (const item of equipmentCandidates) {
    if (seenItemIds.has(item.id)) continue;
    seenItemIds.add(item.id);
    const result = await prisma.catalogEquipment.createMany({
      data: [item],
      skipDuplicates: true,
    });
    equipmentCreated += result.count;
  }

  const [giftsTotal, equipmentTotal] = await Promise.all([
    prisma.catalogGift.count(),
    prisma.catalogEquipment.count(),
  ]);
  console.log(
    `Catalogo: +${giftsCreated} dons (total ${giftsTotal}), +${equipmentCreated} itens (total ${equipmentTotal}).`
  );
}

main()
  .catch((error) => {
    console.error('Falha no seed do catalogo:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
