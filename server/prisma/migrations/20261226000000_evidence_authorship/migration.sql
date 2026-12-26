-- Autoria nos cards do Quadro de Evidências + proteção de documentos do Mestre.
-- Migration segura: ADD COLUMN IF NOT EXISTS, sem apagar dados existentes.

ALTER TABLE "evidence_nodes"
  ADD COLUMN IF NOT EXISTS "created_by_character_id" TEXT;
ALTER TABLE "evidence_nodes"
  ADD COLUMN IF NOT EXISTS "is_gm_document" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "evidence_nodes"
  ADD COLUMN IF NOT EXISTS "updated_by_name" TEXT;
ALTER TABLE "evidence_nodes"
  ADD COLUMN IF NOT EXISTS "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Documentos já existentes no quadro são tratados como oficiais do Mestre.
UPDATE "evidence_nodes"
  SET "is_gm_document" = true
  WHERE "kind" = 'DOCUMENT' OR "document_id" IS NOT NULL;

-- Preserva uma data de criação aproximada para cards antigos.
UPDATE "evidence_nodes"
  SET "created_at" = "updated_at"
  WHERE "created_at" > "updated_at";
