-- Rascunhos de personagem (Onboarding) e catalogos persistentes globais.
ALTER TABLE "characters"
  ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'complete';

CREATE TABLE IF NOT EXISTS "catalog_gifts" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "category" TEXT NOT NULL DEFAULT 'especialidade',
  "discipline" TEXT,
  "cost_label" TEXT,
  "min_cost" INTEGER NOT NULL DEFAULT 0,
  "max_cost" INTEGER NOT NULL DEFAULT 0,
  "max_stacks" INTEGER NOT NULL DEFAULT 1,
  "slot_cost" INTEGER NOT NULL DEFAULT 1,
  "description" TEXT NOT NULL,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "catalog_gifts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "catalog_equipment" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "price" INTEGER NOT NULL,
  "weight" DOUBLE PRECISION NOT NULL,
  "description" TEXT NOT NULL,
  "summary" TEXT NOT NULL DEFAULT '',
  "bonus" TEXT,
  "damage" TEXT,
  "range" TEXT,
  "armor" TEXT,
  "image_url" TEXT,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "catalog_equipment_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "characters_status_idx" ON "characters"("status");
CREATE INDEX IF NOT EXISTS "catalog_gifts_is_active_idx" ON "catalog_gifts"("is_active");
CREATE INDEX IF NOT EXISTS "catalog_equipment_is_active_idx" ON "catalog_equipment"("is_active");
