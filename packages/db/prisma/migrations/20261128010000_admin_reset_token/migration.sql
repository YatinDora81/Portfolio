-- Stores hashed single-use password-reset tokens on AdminUser (plaintext never persisted).
ALTER TABLE "AdminUser" ADD COLUMN IF NOT EXISTS "resetTokenHash" TEXT;
ALTER TABLE "AdminUser" ADD COLUMN IF NOT EXISTS "resetTokenExpiresAt" TIMESTAMP(3);
