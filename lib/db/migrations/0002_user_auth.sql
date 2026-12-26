-- Multi-user authentication & ownership schema (Clerk + Neon Postgres).
-- Apply after 0000_missionzero.sql and 0001_tasks.sql.
-- Existing rows keep user_id = NULL so they remain preserved and hidden from all users.

CREATE TABLE IF NOT EXISTS "users" (
  "id" text PRIMARY KEY NOT NULL,
  "email" text,
  "name" text,
  "image_url" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE "mission_runs"
  ADD COLUMN IF NOT EXISTS "user_id" text REFERENCES "users"("id") ON DELETE CASCADE;

ALTER TABLE "mission_files"
  ADD COLUMN IF NOT EXISTS "user_id" text REFERENCES "users"("id") ON DELETE CASCADE;

ALTER TABLE "tasks"
  ADD COLUMN IF NOT EXISTS "user_id" text REFERENCES "users"("id") ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS "mission_runs_user_id_idx" ON "mission_runs" ("user_id");
CREATE INDEX IF NOT EXISTS "mission_files_user_id_idx" ON "mission_files" ("user_id");
CREATE INDEX IF NOT EXISTS "tasks_user_id_idx" ON "tasks" ("user_id");
