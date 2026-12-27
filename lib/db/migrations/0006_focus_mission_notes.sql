-- Optional mission link and session result note for Focus Mode sprints.
-- Safe to run multiple times (idempotent).
ALTER TABLE "focus_sprints"
  ADD COLUMN IF NOT EXISTS "mission_id" text;

ALTER TABLE "focus_sprints"
  ADD COLUMN IF NOT EXISTS "result_note" text;
