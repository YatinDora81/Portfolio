-- Adds a per-answer counter used to detect two editors saving over each other.
ALTER TABLE "NoteAnswer" ADD COLUMN IF NOT EXISTS "revision" INTEGER NOT NULL DEFAULT 0;
