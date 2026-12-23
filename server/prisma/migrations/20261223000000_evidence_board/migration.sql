-- Quadro de Evidências + Acervo de Documentos (idempotente)

DO $$ BEGIN
  CREATE TYPE "EvidenceDocKind" AS ENUM ('IMAGE', 'PDF', 'TEXT');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "EvidenceNodeKind" AS ENUM ('DOCUMENT', 'NOTE', 'SUSPECT', 'LOCATION');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "EvidenceCreatorRole" AS ENUM ('MASTER', 'PLAYER');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "evidence_documents" (
  "id" TEXT NOT NULL,
  "campaign_id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "kind" "EvidenceDocKind" NOT NULL,
  "storage_path" TEXT,
  "original_name" TEXT,
  "mime_type" TEXT,
  "size_bytes" INTEGER,
  "text_content" TEXT,
  "is_revealed" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "evidence_documents_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "evidence_nodes" (
  "id" TEXT NOT NULL,
  "campaign_id" TEXT NOT NULL,
  "document_id" TEXT,
  "kind" "EvidenceNodeKind" NOT NULL,
  "title" TEXT NOT NULL,
  "content" TEXT,
  "x" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "y" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "rotation" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "color" TEXT NOT NULL DEFAULT 'parchment',
  "is_locked" BOOLEAN NOT NULL DEFAULT false,
  "z_index" INTEGER NOT NULL DEFAULT 1,
  "created_by_role" "EvidenceCreatorRole" NOT NULL DEFAULT 'PLAYER',
  "created_by_session_id" TEXT,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "evidence_nodes_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "evidence_edges" (
  "id" TEXT NOT NULL,
  "campaign_id" TEXT NOT NULL,
  "source_node_id" TEXT NOT NULL,
  "target_node_id" TEXT NOT NULL,
  "label" TEXT,
  "color" TEXT NOT NULL DEFAULT '#b83232',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "evidence_edges_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "evidence_documents_campaign_id_idx" ON "evidence_documents"("campaign_id");
CREATE INDEX IF NOT EXISTS "evidence_nodes_campaign_id_idx" ON "evidence_nodes"("campaign_id");
CREATE INDEX IF NOT EXISTS "evidence_nodes_document_id_idx" ON "evidence_nodes"("document_id");
CREATE INDEX IF NOT EXISTS "evidence_edges_campaign_id_idx" ON "evidence_edges"("campaign_id");

DO $$ BEGIN
  ALTER TABLE "evidence_documents" ADD CONSTRAINT "evidence_documents_campaign_id_fkey"
    FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "evidence_nodes" ADD CONSTRAINT "evidence_nodes_campaign_id_fkey"
    FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "evidence_nodes" ADD CONSTRAINT "evidence_nodes_document_id_fkey"
    FOREIGN KEY ("document_id") REFERENCES "evidence_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "evidence_edges" ADD CONSTRAINT "evidence_edges_campaign_id_fkey"
    FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "evidence_edges" ADD CONSTRAINT "evidence_edges_source_node_id_fkey"
    FOREIGN KEY ("source_node_id") REFERENCES "evidence_nodes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "evidence_edges" ADD CONSTRAINT "evidence_edges_target_node_id_fkey"
    FOREIGN KEY ("target_node_id") REFERENCES "evidence_nodes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
