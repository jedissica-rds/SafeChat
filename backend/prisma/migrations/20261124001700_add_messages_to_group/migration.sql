/*
  Warnings:

  - A unique constraint covering the columns `[groupId,seq]` on the table `Message` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "Group" ADD COLUMN     "lastSeq" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Message" ADD COLUMN     "groupId" TEXT,
ALTER COLUMN "chatId" DROP NOT NULL,
ALTER COLUMN "toId" DROP NOT NULL,
ALTER COLUMN "wrappedSessionKeyFrom" DROP NOT NULL,
ALTER COLUMN "wrappedSessionKeyTo" DROP NOT NULL,
ALTER COLUMN "iv" DROP NOT NULL,
ALTER COLUMN "hmac" DROP NOT NULL,
ALTER COLUMN "keyDerivationSalt" DROP NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "Message_groupId_seq_key" ON "Message"("groupId", "seq");

-- AddForeignKey
ALTER TABLE "Message" ADD CONSTRAINT "Message_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;
