-- Persistent human approval requests and decisions, strictly scoped per Clerk user.
-- Safe to run multiple times (idempotent).
CREATE TABLE IF NOT EXISTS "approvals" (
  "id" text PRIMARY KEY NOT NULL,
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "title" text NOT NULL,
  "category" text NOT NULL DEFAULT 'data',
  "risk" text NOT NULL DEFAULT 'medium',
  "agent_id" text NOT NULL DEFAULT 'verification',
  "related_task" text NOT NULL DEFAULT '',
  "what_happens" text NOT NULL,
  "details" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "if_approved" text NOT NULL DEFAULT 'The action is marked approved for execution.',
  "if_rejected" text NOT NULL DEFAULT 'The action is blocked and will not proceed.',
  "status" text NOT NULL DEFAULT 'pending',
  "outcome" text,
  "requested_at" timestamp with time zone DEFAULT now() NOT NULL,
  "resolved_at" timestamp with time zone
);

CREATE INDEX IF NOT EXISTS "approvals_user_requested_idx"
  ON "approvals" ("user_id", "requested_at" DESC);
