-- Adds a counter used to invalidate existing admin sessions after auth-sensitive changes.
ALTER TABLE "AdminUser"
ADD COLUMN IF NOT EXISTS "sessionVersion" INTEGER NOT NULL DEFAULT 0;
