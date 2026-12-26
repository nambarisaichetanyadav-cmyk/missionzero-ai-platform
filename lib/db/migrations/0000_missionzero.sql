-- MissionZero storage schema for Postgres (Neon).
-- Apply once per database, in filename order.

CREATE TABLE IF NOT EXISTS "mission_runs" (
  "id" text PRIMARY KEY NOT NULL,
  "prompt" text NOT NULL,
  "language" text DEFAULT 'auto' NOT NULL,
  "status" text DEFAULT 'received' NOT NULL,
  "progress" integer DEFAULT 0 NOT NULL,
  "title" text DEFAULT '' NOT NULL,
  "summary" text DEFAULT '' NOT NULL,
  "model" text DEFAULT '' NOT NULL,
  "plan" jsonb,
  "research" jsonb,
  "creation" jsonb,
  "verification" jsonb,
  "verification_history" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "revisions" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "events" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "attempts" integer DEFAULT 0 NOT NULL,
  "error_code" text,
  "error_message" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "started_at" timestamp with time zone,
  "finished_at" timestamp with time zone,
  "duration_ms" integer
);

CREATE TABLE IF NOT EXISTS "mission_files" (
  "id" text PRIMARY KEY NOT NULL,
  "run_id" text NOT NULL,
  "position" integer DEFAULT 0 NOT NULL,
  "name" text NOT NULL,
  "kind" text NOT NULL,
  "format" text NOT NULL,
  "mime_type" text NOT NULL,
  "size_bytes" integer NOT NULL,
  "content_base64" text NOT NULL,
  "preview_text" text DEFAULT '' NOT NULL,
  "summary" text DEFAULT '' NOT NULL,
  "tags" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "mission_title" text DEFAULT '' NOT NULL,
  "agent_id" text DEFAULT 'document' NOT NULL,
  "revision" integer DEFAULT 1 NOT NULL,
  "verified" boolean DEFAULT false NOT NULL,
  "inspection" jsonb,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "mission_files_run_id_idx" ON "mission_files" ("run_id");
