-- Preserva o custo em vagas dos Dons/Especialidades no catalogo de habilidades.
-- Migration aditiva e segura para dados existentes (padrao 1 vaga).

ALTER TABLE "catalog_abilities"
  ADD COLUMN IF NOT EXISTS "slot_cost" INTEGER NOT NULL DEFAULT 1;
