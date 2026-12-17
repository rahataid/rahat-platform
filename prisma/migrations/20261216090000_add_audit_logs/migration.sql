-- CreateEnum
CREATE TYPE "AuditActorType" AS ENUM ('USER', 'SERVICE', 'APP', 'ANONYMOUS');

-- CreateEnum
CREATE TYPE "AuditOutcome" AS ENUM ('SUCCESS', 'FAILED', 'DENIED');

-- CreateEnum
CREATE TYPE "AuditKind" AS ENUM ('READ', 'WRITE');

-- CreateTable
CREATE TABLE "tbl_audit_logs" (
    "id" SERIAL NOT NULL,
    "uuid" UUID NOT NULL,
    "requestId" TEXT NOT NULL,
    "actorType" "AuditActorType" NOT NULL,
    "actorId" TEXT,
    "actorName" TEXT,
    "actorRoles" TEXT[],
    "sessionId" TEXT,
    "impersonatedBy" TEXT,
    "method" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "kind" "AuditKind" NOT NULL,
    "action" TEXT NOT NULL,
    "actionKey" TEXT,
    "actionLabel" TEXT NOT NULL,
    "module" TEXT,
    "summary" TEXT,
    "entityType" TEXT,
    "entityId" TEXT,
    "resultRef" TEXT,
    "projectId" TEXT,
    "projectName" TEXT,
    "projectType" TEXT,
    "params" JSONB,
    "query" JSONB,
    "body" JSONB,
    "bodyTruncated" BOOLEAN NOT NULL DEFAULT false,
    "file" JSONB,
    "outcome" "AuditOutcome" NOT NULL,
    "statusCode" INTEGER NOT NULL,
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "ip" TEXT,
    "userAgent" TEXT,
    "durationMs" INTEGER NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tbl_audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "tbl_audit_logs_uuid_key" ON "tbl_audit_logs"("uuid");

-- CreateIndex
CREATE INDEX "tbl_audit_logs_occurredAt_idx" ON "tbl_audit_logs"("occurredAt");

-- CreateIndex
CREATE INDEX "tbl_audit_logs_kind_occurredAt_idx" ON "tbl_audit_logs"("kind", "occurredAt");

-- CreateIndex
CREATE INDEX "tbl_audit_logs_actorId_occurredAt_idx" ON "tbl_audit_logs"("actorId", "occurredAt");

-- CreateIndex
CREATE INDEX "tbl_audit_logs_entityType_entityId_occurredAt_idx" ON "tbl_audit_logs"("entityType", "entityId", "occurredAt");

-- CreateIndex
CREATE INDEX "tbl_audit_logs_projectId_kind_occurredAt_idx" ON "tbl_audit_logs"("projectId", "kind", "occurredAt");

-- CreateIndex
CREATE INDEX "tbl_audit_logs_action_occurredAt_idx" ON "tbl_audit_logs"("action", "occurredAt");

-- CreateIndex
CREATE INDEX "tbl_audit_logs_outcome_occurredAt_idx" ON "tbl_audit_logs"("outcome", "occurredAt");

-- CreateIndex
CREATE INDEX "tbl_audit_logs_requestId_idx" ON "tbl_audit_logs"("requestId");


-- Append-only: block every UPDATE, and every DELETE except of READ rows
-- (READ rows are removed by the retention cron). TRUNCATE is not affected.
CREATE OR REPLACE FUNCTION tbl_audit_logs_guard() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'tbl_audit_logs is append-only: UPDATE is not allowed';
  END IF;
  IF TG_OP = 'DELETE' AND OLD."kind" <> 'READ' THEN
    RAISE EXCEPTION 'tbl_audit_logs is append-only: only READ entries can be deleted';
  END IF;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER tbl_audit_logs_append_only
BEFORE UPDATE OR DELETE ON "tbl_audit_logs"
FOR EACH ROW EXECUTE FUNCTION tbl_audit_logs_guard();
