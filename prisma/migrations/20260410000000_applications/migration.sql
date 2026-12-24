-- Applications feature

CREATE TABLE "ApplicationSettings" (
    "id" UUID NOT NULL,
    "workspaceGroupId" INTEGER NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "discordWebhookUrl" TEXT,
    "autoRankOnAccept" BOOLEAN NOT NULL DEFAULT false,
    "defaultCooldownDays" INTEGER NOT NULL DEFAULT 0,
    "publicApiKeyHash" TEXT,
    "publicApiKeyPrefix" TEXT,
    "publicApiKeyCreatedAt" TIMESTAMP(3),
    "publicApiKeyLastUsedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ApplicationSettings_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ApplicationPosition" (
    "id" UUID NOT NULL,
    "workspaceGroupId" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "requirements" TEXT,
    "status" TEXT NOT NULL DEFAULT 'closed',
    "department" TEXT,
    "minGroupRank" INTEGER,
    "minAccountAgeDays" INTEGER,
    "cooldownDays" INTEGER NOT NULL DEFAULT 0,
    "maxOpenApplications" INTEGER NOT NULL DEFAULT 1,
    "autoRankTargetRoleId" INTEGER,
    "closeDate" TIMESTAMP(3),
    "createdById" BIGINT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ApplicationPosition_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ApplicationQuestion" (
    "id" UUID NOT NULL,
    "positionId" UUID NOT NULL,
    "label" TEXT NOT NULL,
    "helpText" TEXT,
    "type" TEXT NOT NULL,
    "options" JSONB,
    "required" BOOLEAN NOT NULL DEFAULT false,
    "minLength" INTEGER,
    "maxLength" INTEGER,
    "order" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ApplicationQuestion_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ApplicationSubmission" (
    "id" UUID NOT NULL,
    "workspaceGroupId" INTEGER NOT NULL,
    "positionId" UUID NOT NULL,
    "applicantUserId" BIGINT,
    "applicantRobloxId" BIGINT NOT NULL,
    "applicantUsername" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "reviewerId" BIGINT,
    "decisionReason" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "rankApplied" BOOLEAN NOT NULL DEFAULT false,
    "rankError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ApplicationSubmission_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ApplicationAnswer" (
    "id" UUID NOT NULL,
    "applicationId" UUID NOT NULL,
    "questionId" UUID NOT NULL,
    "value" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ApplicationAnswer_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ApplicationComment" (
    "id" UUID NOT NULL,
    "applicationId" UUID NOT NULL,
    "authorId" BIGINT,
    "content" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ApplicationComment_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ApplicationSettings_workspaceGroupId_key" ON "ApplicationSettings"("workspaceGroupId");
CREATE INDEX "ApplicationSettings_workspaceGroupId_idx" ON "ApplicationSettings"("workspaceGroupId");

CREATE INDEX "ApplicationPosition_workspaceGroupId_status_idx" ON "ApplicationPosition"("workspaceGroupId", "status");
CREATE INDEX "ApplicationPosition_workspaceGroupId_createdAt_idx" ON "ApplicationPosition"("workspaceGroupId", "createdAt" DESC);
CREATE INDEX "ApplicationPosition_createdById_idx" ON "ApplicationPosition"("createdById");

CREATE INDEX "ApplicationQuestion_positionId_order_idx" ON "ApplicationQuestion"("positionId", "order");

CREATE INDEX "ApplicationSubmission_workspaceGroupId_status_createdAt_idx" ON "ApplicationSubmission"("workspaceGroupId", "status", "createdAt" DESC);
CREATE INDEX "ApplicationSubmission_workspaceGroupId_positionId_status_idx" ON "ApplicationSubmission"("workspaceGroupId", "positionId", "status");
CREATE INDEX "ApplicationSubmission_positionId_createdAt_idx" ON "ApplicationSubmission"("positionId", "createdAt" DESC);
CREATE INDEX "ApplicationSubmission_applicantRobloxId_workspaceGroupId_idx" ON "ApplicationSubmission"("applicantRobloxId", "workspaceGroupId");
CREATE INDEX "ApplicationSubmission_applicantUserId_idx" ON "ApplicationSubmission"("applicantUserId");
CREATE INDEX "ApplicationSubmission_reviewerId_idx" ON "ApplicationSubmission"("reviewerId");

CREATE UNIQUE INDEX "ApplicationAnswer_applicationId_questionId_key" ON "ApplicationAnswer"("applicationId", "questionId");
CREATE INDEX "ApplicationAnswer_questionId_idx" ON "ApplicationAnswer"("questionId");

CREATE INDEX "ApplicationComment_applicationId_createdAt_idx" ON "ApplicationComment"("applicationId", "createdAt" DESC);
CREATE INDEX "ApplicationComment_authorId_idx" ON "ApplicationComment"("authorId");

ALTER TABLE "ApplicationSettings" ADD CONSTRAINT "ApplicationSettings_workspaceGroupId_fkey" FOREIGN KEY ("workspaceGroupId") REFERENCES "workspace"("groupId") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ApplicationPosition" ADD CONSTRAINT "ApplicationPosition_workspaceGroupId_fkey" FOREIGN KEY ("workspaceGroupId") REFERENCES "workspace"("groupId") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ApplicationPosition" ADD CONSTRAINT "ApplicationPosition_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("userid") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ApplicationQuestion" ADD CONSTRAINT "ApplicationQuestion_positionId_fkey" FOREIGN KEY ("positionId") REFERENCES "ApplicationPosition"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ApplicationSubmission" ADD CONSTRAINT "ApplicationSubmission_workspaceGroupId_fkey" FOREIGN KEY ("workspaceGroupId") REFERENCES "workspace"("groupId") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ApplicationSubmission" ADD CONSTRAINT "ApplicationSubmission_positionId_fkey" FOREIGN KEY ("positionId") REFERENCES "ApplicationPosition"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ApplicationSubmission" ADD CONSTRAINT "ApplicationSubmission_applicantUserId_fkey" FOREIGN KEY ("applicantUserId") REFERENCES "user"("userid") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ApplicationSubmission" ADD CONSTRAINT "ApplicationSubmission_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "user"("userid") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ApplicationAnswer" ADD CONSTRAINT "ApplicationAnswer_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "ApplicationSubmission"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ApplicationAnswer" ADD CONSTRAINT "ApplicationAnswer_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "ApplicationQuestion"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ApplicationComment" ADD CONSTRAINT "ApplicationComment_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "ApplicationSubmission"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ApplicationComment" ADD CONSTRAINT "ApplicationComment_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "user"("userid") ON DELETE SET NULL ON UPDATE CASCADE;
