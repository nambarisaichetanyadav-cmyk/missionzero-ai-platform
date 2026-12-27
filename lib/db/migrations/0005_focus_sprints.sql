-- Focus Sprint persistence for Stop Procrastinating mode (multi-user, private per Clerk user_id).
-- Safe and idempotent; `ensureFocusSchema()` also creates this automatically on first use.

CREATE TABLE IF NOT EXISTS "focus_sprints" (
  "id" text PRIMARY KEY NOT NULL,
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "goal" text NOT NULL,
  "duration_minutes" integer NOT NULL,
  "task_id" text,
  "completed_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "focus_sprints_user_completed_idx" ON "focus_sprints" ("user_id", "completed_at" DESC);
