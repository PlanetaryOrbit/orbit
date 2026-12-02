/*
  Warnings:

  - You are about to drop the `StickyAnnouncement` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "QuotaDepartment" DROP CONSTRAINT "QuotaDepartment_departmentId_fkey";

-- DropForeignKey
ALTER TABLE "QuotaDepartment" DROP CONSTRAINT "QuotaDepartment_quotaId_fkey";

-- DropForeignKey
ALTER TABLE "QuotaRole" DROP CONSTRAINT "QuotaRole_quotaId_fkey";

-- DropForeignKey
ALTER TABLE "QuotaRole" DROP CONSTRAINT "QuotaRole_roleId_fkey";

-- DropForeignKey
ALTER TABLE "StickyAnnouncement" DROP CONSTRAINT "StickyAnnouncement_workspaceGroupId_fkey";

-- DropTable
DROP TABLE "StickyAnnouncement";

-- CreateTable
CREATE TABLE "mailMessage" (
    "id" TEXT NOT NULL,
    "userId" BIGINT NOT NULL,
    "direction" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "messageId" TEXT,
    "fromAddress" TEXT NOT NULL,
    "toAddresses" JSONB NOT NULL,
    "ccAddresses" JSONB NOT NULL,
    "subject" TEXT NOT NULL,
    "text" TEXT,
    "html" TEXT,
    "attachments" JSONB NOT NULL,
    "read" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mailMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "mailMessage_userId_direction_createdAt_idx" ON "mailMessage"("userId", "direction", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "mailMessage_userId_direction_providerId_key" ON "mailMessage"("userId", "direction", "providerId");

-- AddForeignKey
ALTER TABLE "mailMessage" ADD CONSTRAINT "mailMessage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("userid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuotaRole" ADD CONSTRAINT "QuotaRole_quotaId_fkey" FOREIGN KEY ("quotaId") REFERENCES "Quota"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuotaRole" ADD CONSTRAINT "QuotaRole_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "role"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuotaDepartment" ADD CONSTRAINT "QuotaDepartment_quotaId_fkey" FOREIGN KEY ("quotaId") REFERENCES "Quota"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuotaDepartment" ADD CONSTRAINT "QuotaDepartment_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "department"("id") ON DELETE CASCADE ON UPDATE CASCADE;
