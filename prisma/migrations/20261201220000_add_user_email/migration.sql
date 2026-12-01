-- AlterTable
ALTER TABLE "user" ADD COLUMN "email" TEXT,
ADD COLUMN "emailVerified" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "emailVerification" (
    "id" TEXT NOT NULL,
    "userId" BIGINT NOT NULL,
    "email" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "emailVerification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "user_email_key" ON "user"("email");

-- CreateIndex
CREATE INDEX "emailVerification_userId_idx" ON "emailVerification"("userId");

-- CreateIndex
CREATE INDEX "emailVerification_email_idx" ON "emailVerification"("email");

-- AddForeignKey
ALTER TABLE "emailVerification" ADD CONSTRAINT "emailVerification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("userid") ON DELETE CASCADE ON UPDATE CASCADE;
