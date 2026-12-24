-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "CampaignStatus" AS ENUM ('LOBBY', 'ACTIVE');

-- CreateEnum
CREATE TYPE "CampaignRole" AS ENUM ('MASTER', 'PLAYER');

-- CreateEnum
CREATE TYPE "EvidenceDocKind" AS ENUM ('IMAGE', 'PDF', 'TEXT');

-- CreateEnum
CREATE TYPE "EvidenceNodeKind" AS ENUM ('DOCUMENT', 'NOTE', 'SUSPECT', 'LOCATION');

-- CreateEnum
CREATE TYPE "EvidenceCreatorRole" AS ENUM ('MASTER', 'PLAYER');

-- CreateEnum
CREATE TYPE "MusicCategory" AS ENUM ('THEME', 'INVESTIGATION', 'TENSION', 'COMBAT', 'OTHER');

-- CreateEnum
CREATE TYPE "ActiveMusicMode" AS ENUM ('DEFAULT', 'TRACK', 'NONE');

-- CreateEnum
CREATE TYPE "SceneMusicMode" AS ENUM ('KEEP', 'DEFAULT', 'TRACK', 'NONE');

-- CreateEnum
CREATE TYPE "SceneTokenKind" AS ENUM ('PLAYER', 'NPC', 'OBJECT');

-- CreateTable
CREATE TABLE "characters" (
    "id" TEXT NOT NULL,
    "first_name" TEXT NOT NULL,
    "last_name" TEXT NOT NULL,
    "archetype" TEXT NOT NULL DEFAULT 'Investigador',
    "appearance" TEXT NOT NULL DEFAULT '',
    "portrait_url" TEXT NOT NULL DEFAULT '',
    "portrait_filter" TEXT NOT NULL DEFAULT 'sepia',
    "key_attribute" TEXT NOT NULL DEFAULT 'INT',
    "attr_for" INTEGER NOT NULL DEFAULT 3,
    "attr_agi" INTEGER NOT NULL DEFAULT 3,
    "attr_int" INTEGER NOT NULL DEFAULT 4,
    "attr_pre" INTEGER NOT NULL DEFAULT 3,
    "current_health" INTEGER NOT NULL DEFAULT 4,
    "max_health" INTEGER NOT NULL DEFAULT 4,
    "current_stress" INTEGER NOT NULL DEFAULT 0,
    "current_sanity" INTEGER NOT NULL DEFAULT 10,
    "max_sanity" INTEGER NOT NULL DEFAULT 10,
    "money_balance" INTEGER NOT NULL DEFAULT 1000,
    "money_spent" INTEGER NOT NULL DEFAULT 0,
    "notes" TEXT NOT NULL DEFAULT '',
    "pride" TEXT NOT NULL DEFAULT '',
    "pride_used_in_session" BOOLEAN NOT NULL DEFAULT false,
    "flaw" TEXT NOT NULL DEFAULT '',
    "dark_secret" TEXT NOT NULL DEFAULT '',
    "dark_secret_hidden" BOOLEAN NOT NULL DEFAULT true,
    "big_dream" TEXT NOT NULL DEFAULT '',
    "equipped_json" TEXT NOT NULL DEFAULT '{}',
    "owner_session_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "characters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "campaigns" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "status" "CampaignStatus" NOT NULL DEFAULT 'ACTIVE',
    "gm_pass_hash" TEXT NOT NULL DEFAULT '',
    "gm_token_hash" TEXT,
    "gm_token_issued_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "active_scene_id" TEXT,

    CONSTRAINT "campaigns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "evidence_documents" (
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

-- CreateTable
CREATE TABLE "evidence_nodes" (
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

-- CreateTable
CREATE TABLE "evidence_edges" (
    "id" TEXT NOT NULL,
    "campaign_id" TEXT NOT NULL,
    "source_node_id" TEXT NOT NULL,
    "target_node_id" TEXT NOT NULL,
    "label" TEXT,
    "color" TEXT NOT NULL DEFAULT '#b83232',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "evidence_edges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "campaign_characters" (
    "id" TEXT NOT NULL,
    "campaign_id" TEXT NOT NULL,
    "source_character_id" TEXT,
    "first_name" TEXT NOT NULL,
    "last_name" TEXT NOT NULL DEFAULT '',
    "archetype" TEXT NOT NULL DEFAULT 'Investigador',
    "portrait_url" TEXT NOT NULL DEFAULT '',
    "portrait_filter" TEXT NOT NULL DEFAULT 'sepia',
    "is_npc" BOOLEAN NOT NULL DEFAULT false,
    "snapshot_json" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "campaign_characters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "campaign_members" (
    "id" TEXT NOT NULL,
    "campaign_id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "display_name" TEXT NOT NULL,
    "role" "CampaignRole" NOT NULL,
    "slot_index" INTEGER NOT NULL,
    "is_ready" BOOLEAN NOT NULL DEFAULT false,
    "character_id" TEXT,
    "campaign_character_id" TEXT,
    "last_seen_at" TIMESTAMP(3),
    "joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "campaign_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "campaign_sessions" (
    "id" TEXT NOT NULL,
    "campaign_id" TEXT NOT NULL,
    "campaign_character_id" TEXT NOT NULL,
    "member_id" TEXT NOT NULL,
    "session_token" TEXT NOT NULL,
    "client_id" TEXT NOT NULL,
    "last_heartbeat_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "campaign_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pending_grants" (
    "id" TEXT NOT NULL,
    "campaign_id" TEXT NOT NULL,
    "campaign_character_id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "payload_json" TEXT NOT NULL DEFAULT '{}',
    "status" TEXT NOT NULL DEFAULT 'pending',
    "message" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolved_at" TIMESTAMP(3),

    CONSTRAINT "pending_grants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "campaign_gm_notes" (
    "id" TEXT NOT NULL,
    "campaign_id" TEXT NOT NULL,
    "content" TEXT NOT NULL DEFAULT '',
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "campaign_gm_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "campaign_notes" (
    "id" TEXT NOT NULL,
    "campaign_id" TEXT NOT NULL,
    "member_id" TEXT NOT NULL,
    "character_id" TEXT,
    "content" TEXT NOT NULL DEFAULT '',
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "campaign_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tactical_map_states" (
    "id" TEXT NOT NULL,
    "campaign_id" TEXT NOT NULL,
    "state_json" JSONB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tactical_map_states_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "character_skills" (
    "id" TEXT NOT NULL,
    "character_id" TEXT NOT NULL,
    "skill_id" TEXT NOT NULL,
    "level" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "character_skills_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "catalog_items" (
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
    "is_custom" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "catalog_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "character_items" (
    "id" TEXT NOT NULL,
    "character_id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "current_armor_rating" INTEGER,

    CONSTRAINT "character_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "catalog_abilities" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "discipline" TEXT,
    "cost_label" TEXT,
    "min_cost" INTEGER NOT NULL DEFAULT 0,
    "max_cost" INTEGER NOT NULL DEFAULT 0,
    "max_stacks" INTEGER NOT NULL DEFAULT 1,
    "description" TEXT NOT NULL,
    "is_custom" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "catalog_abilities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "music_tracks" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category" "MusicCategory" NOT NULL DEFAULT 'THEME',
    "duration_sec" INTEGER,
    "storage_path" TEXT NOT NULL,
    "original_name" TEXT,
    "mime_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "music_tracks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "system_audio_state" (
    "id" TEXT NOT NULL DEFAULT 'global',
    "active_mode" "ActiveMusicMode" NOT NULL DEFAULT 'DEFAULT',
    "active_track_id" TEXT,
    "table_volume" DOUBLE PRECISION NOT NULL DEFAULT 0.8,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "system_audio_state_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tactical_scenes" (
    "id" TEXT NOT NULL,
    "campaign_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "group_name" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "background_url" TEXT,
    "background_width" INTEGER,
    "background_height" INTEGER,
    "background_name" TEXT,
    "thumbnail_url" TEXT,
    "grid_size" INTEGER NOT NULL DEFAULT 64,
    "grid_color" TEXT NOT NULL DEFAULT 'light',
    "grid_opacity" DOUBLE PRECISION NOT NULL DEFAULT 0.35,
    "grid_snap" BOOLEAN NOT NULL DEFAULT true,
    "grid_visible" BOOLEAN NOT NULL DEFAULT true,
    "grid_meters_per_cell" DOUBLE PRECISION NOT NULL DEFAULT 1.5,
    "fog_data" JSONB,
    "starts_with_full_fog" BOOLEAN NOT NULL DEFAULT false,
    "drawings_data" JSONB,
    "texts_data" JSONB,
    "default_music_mode" "SceneMusicMode" NOT NULL DEFAULT 'KEEP',
    "default_track_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tactical_scenes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scene_tokens" (
    "id" TEXT NOT NULL,
    "scene_id" TEXT NOT NULL,
    "character_id" TEXT,
    "campaign_character_id" TEXT,
    "kind" "SceneTokenKind" NOT NULL DEFAULT 'NPC',
    "label" TEXT NOT NULL,
    "image_url" TEXT,
    "x" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "y" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "rotation" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "size" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "is_hidden" BOOLEAN NOT NULL DEFAULT false,
    "is_locked" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "scene_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "character_abilities" (
    "id" TEXT NOT NULL,
    "character_id" TEXT NOT NULL,
    "ability_id" TEXT NOT NULL,
    "selected_potency" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "character_abilities_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "campaigns_code_key" ON "campaigns"("code");

-- CreateIndex
CREATE INDEX "evidence_documents_campaign_id_idx" ON "evidence_documents"("campaign_id");

-- CreateIndex
CREATE INDEX "evidence_nodes_campaign_id_idx" ON "evidence_nodes"("campaign_id");

-- CreateIndex
CREATE INDEX "evidence_nodes_document_id_idx" ON "evidence_nodes"("document_id");

-- CreateIndex
CREATE INDEX "evidence_edges_campaign_id_idx" ON "evidence_edges"("campaign_id");

-- CreateIndex
CREATE INDEX "campaign_characters_campaign_id_idx" ON "campaign_characters"("campaign_id");

-- CreateIndex
CREATE INDEX "campaign_members_campaign_character_id_idx" ON "campaign_members"("campaign_character_id");

-- CreateIndex
CREATE UNIQUE INDEX "campaign_members_campaign_id_role_slot_index_key" ON "campaign_members"("campaign_id", "role", "slot_index");

-- CreateIndex
CREATE UNIQUE INDEX "campaign_members_campaign_id_session_id_key" ON "campaign_members"("campaign_id", "session_id");

-- CreateIndex
CREATE INDEX "campaign_sessions_expires_at_idx" ON "campaign_sessions"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "campaign_sessions_campaign_id_campaign_character_id_key" ON "campaign_sessions"("campaign_id", "campaign_character_id");

-- CreateIndex
CREATE INDEX "pending_grants_campaign_id_status_idx" ON "pending_grants"("campaign_id", "status");

-- CreateIndex
CREATE INDEX "pending_grants_campaign_character_id_status_idx" ON "pending_grants"("campaign_character_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "campaign_gm_notes_campaign_id_key" ON "campaign_gm_notes"("campaign_id");

-- CreateIndex
CREATE UNIQUE INDEX "campaign_notes_campaign_id_member_id_key" ON "campaign_notes"("campaign_id", "member_id");

-- CreateIndex
CREATE UNIQUE INDEX "tactical_map_states_campaign_id_key" ON "tactical_map_states"("campaign_id");

-- CreateIndex
CREATE UNIQUE INDEX "character_skills_character_id_skill_id_key" ON "character_skills"("character_id", "skill_id");

-- CreateIndex
CREATE UNIQUE INDEX "character_items_character_id_item_id_key" ON "character_items"("character_id", "item_id");

-- CreateIndex
CREATE INDEX "tactical_scenes_campaign_id_idx" ON "tactical_scenes"("campaign_id");

-- CreateIndex
CREATE INDEX "scene_tokens_scene_id_idx" ON "scene_tokens"("scene_id");

-- AddForeignKey
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_active_scene_id_fkey" FOREIGN KEY ("active_scene_id") REFERENCES "tactical_scenes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidence_documents" ADD CONSTRAINT "evidence_documents_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidence_nodes" ADD CONSTRAINT "evidence_nodes_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidence_nodes" ADD CONSTRAINT "evidence_nodes_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "evidence_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidence_edges" ADD CONSTRAINT "evidence_edges_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidence_edges" ADD CONSTRAINT "evidence_edges_source_node_id_fkey" FOREIGN KEY ("source_node_id") REFERENCES "evidence_nodes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidence_edges" ADD CONSTRAINT "evidence_edges_target_node_id_fkey" FOREIGN KEY ("target_node_id") REFERENCES "evidence_nodes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaign_characters" ADD CONSTRAINT "campaign_characters_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaign_characters" ADD CONSTRAINT "campaign_characters_source_character_id_fkey" FOREIGN KEY ("source_character_id") REFERENCES "characters"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaign_members" ADD CONSTRAINT "campaign_members_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaign_members" ADD CONSTRAINT "campaign_members_character_id_fkey" FOREIGN KEY ("character_id") REFERENCES "characters"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaign_members" ADD CONSTRAINT "campaign_members_campaign_character_id_fkey" FOREIGN KEY ("campaign_character_id") REFERENCES "campaign_characters"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaign_sessions" ADD CONSTRAINT "campaign_sessions_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaign_sessions" ADD CONSTRAINT "campaign_sessions_campaign_character_id_fkey" FOREIGN KEY ("campaign_character_id") REFERENCES "campaign_characters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaign_sessions" ADD CONSTRAINT "campaign_sessions_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "campaign_members"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pending_grants" ADD CONSTRAINT "pending_grants_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pending_grants" ADD CONSTRAINT "pending_grants_campaign_character_id_fkey" FOREIGN KEY ("campaign_character_id") REFERENCES "campaign_characters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaign_gm_notes" ADD CONSTRAINT "campaign_gm_notes_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaign_notes" ADD CONSTRAINT "campaign_notes_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaign_notes" ADD CONSTRAINT "campaign_notes_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "campaign_members"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaign_notes" ADD CONSTRAINT "campaign_notes_character_id_fkey" FOREIGN KEY ("character_id") REFERENCES "characters"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tactical_map_states" ADD CONSTRAINT "tactical_map_states_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "character_skills" ADD CONSTRAINT "character_skills_character_id_fkey" FOREIGN KEY ("character_id") REFERENCES "characters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "character_items" ADD CONSTRAINT "character_items_character_id_fkey" FOREIGN KEY ("character_id") REFERENCES "characters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "character_items" ADD CONSTRAINT "character_items_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "catalog_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "system_audio_state" ADD CONSTRAINT "system_audio_state_active_track_id_fkey" FOREIGN KEY ("active_track_id") REFERENCES "music_tracks"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tactical_scenes" ADD CONSTRAINT "tactical_scenes_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tactical_scenes" ADD CONSTRAINT "tactical_scenes_default_track_id_fkey" FOREIGN KEY ("default_track_id") REFERENCES "music_tracks"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scene_tokens" ADD CONSTRAINT "scene_tokens_scene_id_fkey" FOREIGN KEY ("scene_id") REFERENCES "tactical_scenes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scene_tokens" ADD CONSTRAINT "scene_tokens_character_id_fkey" FOREIGN KEY ("character_id") REFERENCES "characters"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scene_tokens" ADD CONSTRAINT "scene_tokens_campaign_character_id_fkey" FOREIGN KEY ("campaign_character_id") REFERENCES "campaign_characters"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "character_abilities" ADD CONSTRAINT "character_abilities_character_id_fkey" FOREIGN KEY ("character_id") REFERENCES "characters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "character_abilities" ADD CONSTRAINT "character_abilities_ability_id_fkey" FOREIGN KEY ("ability_id") REFERENCES "catalog_abilities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

