-- ============================================================
-- Migration 003: Make follow_ups.client_id nullable
-- Sprint 3 fix: Allow follow-ups without a linked client
-- (e.g., general reminders created from Dashboard / Calendar)
-- ============================================================

-- Drop the existing foreign key constraint
ALTER TABLE follow_ups
  DROP CONSTRAINT follow_ups_client_id_fkey;

-- Make the column nullable
ALTER TABLE follow_ups
  ALTER COLUMN client_id DROP NOT NULL;

-- Re-add the foreign key with ON DELETE SET NULL
-- (so deleting a client clears the link, not the follow-up)
ALTER TABLE follow_ups
  ADD CONSTRAINT follow_ups_client_id_fkey
  FOREIGN KEY (client_id)
  REFERENCES clients(id)
  ON DELETE SET NULL;
