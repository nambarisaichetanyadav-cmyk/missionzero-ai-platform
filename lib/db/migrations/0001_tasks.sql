CREATE TABLE IF NOT EXISTS "tasks" (
  "id" text PRIMARY KEY NOT NULL,
  "title" text NOT NULL,
  "summary" text NOT NULL,
  "status" text DEFAULT 'pending' NOT NULL,
  "priority" text DEFAULT 'medium' NOT NULL,
  "agent_id" text NOT NULL,
  "due_at" text NOT NULL,
  "progress" integer DEFAULT 0 NOT NULL,
  "subtasks" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "tags" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "source" text DEFAULT 'user' NOT NULL,
  "outcome" text,
  "approval_id" text,
  "mission_id" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
