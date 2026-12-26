-- Quadro de Evidências compartilhado em tempo real (colaboração Mestre + jogadores)
-- Migration segura: ADD COLUMN IF NOT EXISTS e defaults para linhas existentes.

ALTER TABLE "campaigns"
  ADD COLUMN IF NOT EXISTS "players_can_edit_evidence_board" BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE "evidence_nodes"
  ADD COLUMN IF NOT EXISTS "is_master_only" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "evidence_nodes"
  ADD COLUMN IF NOT EXISTS "created_by_name" TEXT;
ALTER TABLE "evidence_nodes"
  ALTER COLUMN "created_by_role" SET DEFAULT 'MASTER';

ALTER TABLE "evidence_edges"
  ADD COLUMN IF NOT EXISTS "is_master_only" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "evidence_edges"
  ADD COLUMN IF NOT EXISTS "created_by_role" "EvidenceCreatorRole" NOT NULL DEFAULT 'MASTER';
ALTER TABLE "evidence_edges"
  ADD COLUMN IF NOT EXISTS "created_by_session_id" TEXT;
ALTER TABLE "evidence_edges"
  ADD COLUMN IF NOT EXISTS "created_by_name" TEXT;
ALTER TABLE "evidence_edges"
  ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
