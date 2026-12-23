/**
 * Migração segura: converte o mapa legado (TacticalMapState) de cada campanha
 * em uma cena "Cena 01 — Principal" (com tokens) e a vincula como activeSceneId.
 * Idempotente: campanhas que já têm cenas são ignoradas.
 *
 * Uso: cd server && npx tsx scripts/migrate-scenes.ts
 */
import 'dotenv/config';
import { PrismaClient, SceneTokenKind } from '@prisma/client';

const prisma = new PrismaClient();

const DEFAULT_STATE = {
  background: null as null | Record<string, unknown>,
  grid: { cellSize: 64, color: 'light', opacity: 0.35, snapToGrid: true, visible: true, metersPerCell: 1.5 },
  tokens: [] as Array<Record<string, unknown>>,
  textAnnotations: [] as unknown[],
  freehandStrokes: [] as unknown[],
  drawConfig: null as unknown,
  textToolConfig: null as unknown,
  fog: { baseState: 'clear', brushMode: 'hide', brushRadius: 72, strokes: [] as unknown[] },
};

async function main() {
  const campaigns = await prisma.campaign.findMany({
    include: {
      tacticalMap: true,
      scenes: { select: { id: true } },
    },
  });
  let migrated = 0;
  let skipped = 0;
  for (const campaign of campaigns) {
    if (campaign.scenes.length > 0) {
      skipped++;
      continue;
    }
    const raw = (campaign.tacticalMap?.stateJson ?? DEFAULT_STATE) as Record<string, unknown>;
    const state = raw && typeof raw === 'object' ? raw : {};
    const bg = (state.background ?? null) as Record<string, unknown> | null;
    const grid = ((state.grid ?? {}) as Record<string, unknown>) || {};
    const num = (v: unknown, fallback: number) =>
      typeof v === 'number' && Number.isFinite(v) ? v : fallback;
    const fog = (state.fog && typeof state.fog === 'object'
      ? state.fog
      : DEFAULT_STATE.fog) as Record<string, unknown>;
    const tokens = Array.isArray(state.tokens) ? state.tokens : [];

    const scene = await prisma.tacticalScene.create({
      data: {
        campaignId: campaign.id,
        title: 'Cena 01 — Principal',
        groupName: 'Ato I',
        sortOrder: 0,
        backgroundUrl: typeof bg?.imageUrl === 'string' ? bg.imageUrl : null,
        backgroundWidth: typeof bg?.width === 'number' ? Math.round(bg.width) : null,
        backgroundHeight: typeof bg?.height === 'number' ? Math.round(bg.height) : null,
        backgroundName: typeof bg?.fileName === 'string' ? bg.fileName : null,
        gridSize: Math.max(16, Math.round(num(grid.cellSize, 64))),
        gridColor: grid.color === 'dark' ? 'dark' : 'light',
        gridOpacity: Math.min(1, Math.max(0, num(grid.opacity, 0.35))),
        gridSnap: typeof grid.snapToGrid === 'boolean' ? grid.snapToGrid : true,
        gridVisible: typeof grid.visible === 'boolean' ? grid.visible : true,
        gridMetersPerCell: Math.max(0.1, num(grid.metersPerCell, 1.5)),
        fogData: fog as object,
        startsWithFullFog: fog.baseState === 'covered',
        drawingsData: {
          strokes: Array.isArray(state.freehandStrokes) ? state.freehandStrokes : [],
          config: state.drawConfig ?? null,
        } as object,
        textsData: {
          annotations: Array.isArray(state.textAnnotations) ? state.textAnnotations : [],
          config: state.textToolConfig ?? null,
        } as object,
        defaultMusicMode: 'KEEP',
        tokens: {
          create: tokens
            .filter((t): t is Record<string, unknown> => Boolean(t) && typeof t === 'object')
            .map((t, index) => ({
              kind: 'NPC' as SceneTokenKind,
              label: String(t.name ?? t.label ?? `Token ${index + 1}`),
              imageUrl: typeof t.imageUrl === 'string' && t.imageUrl ? t.imageUrl : null,
              x: num(t.x, 0),
              y: num(t.y, 0),
              rotation: num(t.rotation, 0),
              size: Math.max(0.25, num(t.sizeInCells, 1)),
              isHidden: Boolean(t.isHidden),
              isLocked: Boolean(t.isLocked),
              sortOrder: index,
            })),
        },
      },
    });
    await prisma.campaign.update({
      where: { id: campaign.id },
      data: { activeSceneId: scene.id },
    });
    migrated++;
    console.log(
      `Campanha "${campaign.name}" (${campaign.id}): cena "${scene.title}" criada com ${tokens.length} token(s).`
    );
  }
  console.log(`Migração concluída: ${migrated} campanha(s) migrada(s), ${skipped} já possuíam cenas.`);
}

main()
  .catch((err) => {
    console.error('Erro na migração de cenas:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
