-- AlterTable
ALTER TABLE "department" ADD COLUMN "leadUserId" BIGINT;

-- CreateIndex
CREATE INDEX "department_leadUserId_idx" ON "department"("leadUserId");

-- AddForeignKey
ALTER TABLE "department" ADD CONSTRAINT "department_leadUserId_fkey" FOREIGN KEY ("leadUserId") REFERENCES "user"("userid") ON DELETE SET NULL ON UPDATE CASCADE;
