-- Admin universal (Mestre): status padrão ACTIVE, campanhas antigas em LOBBY
-- passam a ACTIVE, e CampaignMember ganha lastSeenAt para presença online.

ALTER TABLE "campaigns" ALTER COLUMN "status" SET DEFAULT 'ACTIVE';

UPDATE "campaigns" SET "status" = 'ACTIVE' WHERE "status" = 'LOBBY';

ALTER TABLE "campaign_members" ADD COLUMN IF NOT EXISTS "last_seen_at" TIMESTAMP(3);
