-- Arvore de Habilidades narrativa (estilo Dying Light 2)
-- Migration segura e aditiva: nao altera nem apaga dados existentes.

ALTER TABLE "characters"
  ADD COLUMN IF NOT EXISTS "skill_points" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS "skill_tree_nodes" (
    "id" TEXT NOT NULL,
    "campaign_id" TEXT,
    "branch" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "rank_descriptions" JSONB,
    "icon" TEXT NOT NULL DEFAULT 'sparkles',
    "max_rank" INTEGER NOT NULL DEFAULT 1,
    "default_cost" INTEGER NOT NULL DEFAULT 1,
    "pos_x" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "pos_y" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "is_starter" BOOLEAN NOT NULL DEFAULT false,
    "is_hidden" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "skill_tree_nodes_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "skill_tree_nodes_campaign_id_idx" ON "skill_tree_nodes"("campaign_id");
CREATE INDEX IF NOT EXISTS "skill_tree_nodes_branch_idx" ON "skill_tree_nodes"("branch");

CREATE TABLE IF NOT EXISTS "skill_tree_edges" (
    "id" TEXT NOT NULL,
    "source_id" TEXT NOT NULL,
    "target_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "skill_tree_edges_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "skill_tree_edges_source_id_target_id_key" ON "skill_tree_edges"("source_id", "target_id");
CREATE INDEX IF NOT EXISTS "skill_tree_edges_target_id_idx" ON "skill_tree_edges"("target_id");

ALTER TABLE "skill_tree_edges" DROP CONSTRAINT IF EXISTS "skill_tree_edges_source_id_fkey";
ALTER TABLE "skill_tree_edges" ADD CONSTRAINT "skill_tree_edges_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "skill_tree_nodes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "skill_tree_edges" DROP CONSTRAINT IF EXISTS "skill_tree_edges_target_id_fkey";
ALTER TABLE "skill_tree_edges" ADD CONSTRAINT "skill_tree_edges_target_id_fkey" FOREIGN KEY ("target_id") REFERENCES "skill_tree_nodes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "character_skill_nodes" (
    "id" TEXT NOT NULL,
    "character_id" TEXT NOT NULL,
    "node_id" TEXT NOT NULL,
    "rank" INTEGER NOT NULL DEFAULT 1,
    "unlocked_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "character_skill_nodes_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "character_skill_nodes_character_id_node_id_key" ON "character_skill_nodes"("character_id", "node_id");
CREATE INDEX IF NOT EXISTS "character_skill_nodes_node_id_idx" ON "character_skill_nodes"("node_id");

ALTER TABLE "character_skill_nodes" DROP CONSTRAINT IF EXISTS "character_skill_nodes_character_id_fkey";
ALTER TABLE "character_skill_nodes" ADD CONSTRAINT "character_skill_nodes_character_id_fkey" FOREIGN KEY ("character_id") REFERENCES "characters"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "character_skill_nodes" DROP CONSTRAINT IF EXISTS "character_skill_nodes_node_id_fkey";
ALTER TABLE "character_skill_nodes" ADD CONSTRAINT "character_skill_nodes_node_id_fkey" FOREIGN KEY ("node_id") REFERENCES "skill_tree_nodes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "character_skill_logs" (
    "id" TEXT NOT NULL,
    "character_id" TEXT NOT NULL,
    "delta" INTEGER NOT NULL,
    "reason" TEXT NOT NULL DEFAULT '',
    "node_title" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "character_skill_logs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "character_skill_logs_character_id_created_at_idx" ON "character_skill_logs"("character_id", "created_at");

ALTER TABLE "character_skill_logs" DROP CONSTRAINT IF EXISTS "character_skill_logs_character_id_fkey";
ALTER TABLE "character_skill_logs" ADD CONSTRAINT "character_skill_logs_character_id_fkey" FOREIGN KEY ("character_id") REFERENCES "characters"("id") ON DELETE CASCADE ON UPDATE CASCADE;
