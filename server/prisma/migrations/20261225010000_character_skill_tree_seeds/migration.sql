-- Nodos iniciais da Arvore de Habilidades por personagem, vinculados ao Dom/Especialidade
-- de origem (source_talent_id). Nodos globais continuam com character_id nulo.

ALTER TABLE "skill_tree_nodes"
  ADD COLUMN IF NOT EXISTS "character_id" TEXT;
ALTER TABLE "skill_tree_nodes"
  ADD COLUMN IF NOT EXISTS "source_talent_id" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "skill_tree_nodes_character_id_source_talent_id_key"
  ON "skill_tree_nodes"("character_id", "source_talent_id");
CREATE INDEX IF NOT EXISTS "skill_tree_nodes_character_id_idx"
  ON "skill_tree_nodes"("character_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'skill_tree_nodes_character_id_fkey'
  ) THEN
    ALTER TABLE "skill_tree_nodes"
      ADD CONSTRAINT "skill_tree_nodes_character_id_fkey"
      FOREIGN KEY ("character_id") REFERENCES "characters"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
