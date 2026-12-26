-- Barras sutis de Vida e Estresse em tokens vinculados a personagens.
-- A relacao scene_tokens.character_id -> characters.id ja existe (ON DELETE SET NULL).
-- Migration aditiva e segura para dados existentes.

ALTER TABLE "scene_tokens"
  ADD COLUMN IF NOT EXISTS "show_vitals_to_players" BOOLEAN NOT NULL DEFAULT true;

CREATE INDEX IF NOT EXISTS "scene_tokens_character_id_idx" ON "scene_tokens"("character_id");
CREATE INDEX IF NOT EXISTS "scene_tokens_campaign_character_id_idx" ON "scene_tokens"("campaign_character_id");
