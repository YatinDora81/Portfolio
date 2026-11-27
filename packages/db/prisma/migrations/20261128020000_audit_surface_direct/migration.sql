-- Adds a surface value for admin writes that go live immediately (Blog and Project
-- actions) so they can be recorded in the audit log alongside staged saves.
-- AuditEvent.surface is a TEXT column with no CHECK constraint, so on a database built
-- from the migration history there is nothing to change. The block below only acts on a
-- database that was created with `db push` and therefore has a native enum type.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'AuditSurface') THEN
    ALTER TYPE "AuditSurface" ADD VALUE IF NOT EXISTS 'direct';
  END IF;
END
$$;
