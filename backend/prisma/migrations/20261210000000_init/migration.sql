-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Category" AS ENUM ('BugTechnicalIssue', 'Billing', 'FeatureRequest', 'GeneralInquiry');

-- CreateEnum
CREATE TYPE "Sentiment" AS ENUM ('Positive', 'Neutral', 'Negative');

-- CreateEnum
CREATE TYPE "Urgency" AS ENUM ('Low', 'Medium', 'High', 'Critical');

-- CreateEnum
CREATE TYPE "TriageStatus" AS ENUM ('pending', 'completed', 'failed');

-- CreateEnum
CREATE TYPE "TriageSource" AS ENUM ('llm', 'fallback', 'manual');

-- CreateEnum
CREATE TYPE "SyncTarget" AS ENUM ('notion', 'whatsapp');

-- CreateEnum
CREATE TYPE "SyncStatus" AS ENUM ('pending', 'success', 'failed', 'skipped');

-- CreateTable
CREATE TABLE "messages" (
    "id" UUID NOT NULL,
    "external_message_id" VARCHAR(100) NOT NULL,
    "sender_phone" VARCHAR(20) NOT NULL,
    "customer_name" VARCHAR(150) NOT NULL,
    "message_text" TEXT NOT NULL,
    "sent_at" TIMESTAMPTZ(3) NOT NULL,
    "raw_payload" JSONB NOT NULL,
    "received_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "triage_results" (
    "message_id" UUID NOT NULL,
    "status" "TriageStatus" NOT NULL DEFAULT 'pending',
    "category" "Category",
    "sentiment" "Sentiment",
    "urgency" "Urgency",
    "summary" TEXT,
    "source" "TriageSource",
    "model" VARCHAR(100),
    "raw_output" TEXT,
    "error" TEXT,
    "overridden_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "triage_results_pkey" PRIMARY KEY ("message_id")
);

-- CreateTable
CREATE TABLE "integration_syncs" (
    "id" UUID NOT NULL,
    "message_id" UUID NOT NULL,
    "target" "SyncTarget" NOT NULL,
    "status" "SyncStatus" NOT NULL DEFAULT 'pending',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "last_error" TEXT,
    "external_ref" VARCHAR(200),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "integration_syncs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "messages_external_message_id_key" ON "messages"("external_message_id");

-- CreateIndex
CREATE INDEX "messages_received_at_idx" ON "messages"("received_at" DESC);

-- CreateIndex
CREATE INDEX "triage_results_urgency_idx" ON "triage_results"("urgency");

-- CreateIndex
CREATE INDEX "triage_results_category_idx" ON "triage_results"("category");

-- CreateIndex
CREATE INDEX "triage_results_status_idx" ON "triage_results"("status");

-- CreateIndex
CREATE INDEX "integration_syncs_status_idx" ON "integration_syncs"("status");

-- CreateIndex
CREATE UNIQUE INDEX "integration_syncs_message_id_target_key" ON "integration_syncs"("message_id", "target");

-- AddForeignKey
ALTER TABLE "triage_results" ADD CONSTRAINT "triage_results_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "integration_syncs" ADD CONSTRAINT "integration_syncs_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;
