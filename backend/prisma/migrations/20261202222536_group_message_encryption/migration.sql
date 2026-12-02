-- CreateTable
CREATE TABLE "MessageRecipientKey" (
    "messageId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "wrappedSessionKey" TEXT NOT NULL,

    CONSTRAINT "MessageRecipientKey_pkey" PRIMARY KEY ("messageId","userId")
);

-- CreateIndex
CREATE INDEX "MessageRecipientKey_userId_idx" ON "MessageRecipientKey"("userId");

-- AddForeignKey
ALTER TABLE "MessageRecipientKey" ADD CONSTRAINT "MessageRecipientKey_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "Message"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessageRecipientKey" ADD CONSTRAINT "MessageRecipientKey_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
