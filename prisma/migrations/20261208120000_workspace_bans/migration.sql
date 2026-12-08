-- CreateTable
CREATE TABLE "workspaceBan" (
    "id" TEXT NOT NULL,
    "workspaceGroupId" INTEGER NOT NULL,
    "userId" BIGINT NOT NULL,
    "bannedById" BIGINT,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "workspaceBan_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "workspaceBan_workspaceGroupId_userId_key" ON "workspaceBan"("workspaceGroupId", "userId");

-- CreateIndex
CREATE INDEX "workspaceBan_workspaceGroupId_createdAt_idx" ON "workspaceBan"("workspaceGroupId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "workspaceBan_userId_idx" ON "workspaceBan"("userId");

-- AddForeignKey
ALTER TABLE "workspaceBan" ADD CONSTRAINT "workspaceBan_workspaceGroupId_fkey" FOREIGN KEY ("workspaceGroupId") REFERENCES "workspace"("groupId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspaceBan" ADD CONSTRAINT "workspaceBan_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("userid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspaceBan" ADD CONSTRAINT "workspaceBan_bannedById_fkey" FOREIGN KEY ("bannedById") REFERENCES "user"("userid") ON DELETE SET NULL ON UPDATE CASCADE;
