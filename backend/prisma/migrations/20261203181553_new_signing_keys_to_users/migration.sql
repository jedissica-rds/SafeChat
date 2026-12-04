-- AlterTable
ALTER TABLE "Message" ADD COLUMN     "signature" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "encryptedSigningPrivateKey" TEXT,
ADD COLUMN     "signingPublicKey" TEXT;
