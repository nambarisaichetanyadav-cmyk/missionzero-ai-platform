-- MissionZero Chat tables (multi-user, private per Clerk user_id).
-- Apply after 0000_missionzero.sql, 0001_tasks.sql, and 0002_user_auth.sql.

CREATE TABLE IF NOT EXISTS "chat_threads" (
  "id" text PRIMARY KEY NOT NULL,
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "title" text DEFAULT 'New chat' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "chat_messages" (
  "id" text PRIMARY KEY NOT NULL,
  "thread_id" text NOT NULL REFERENCES "chat_threads"("id") ON DELETE CASCADE,
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "role" text NOT NULL,
  "content" text NOT NULL,
  "model" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE "chat_threads" ADD COLUMN IF NOT EXISTS "user_id" text REFERENCES "users"("id") ON DELETE CASCADE;
ALTER TABLE "chat_threads" ADD COLUMN IF NOT EXISTS "title" text DEFAULT 'New chat' NOT NULL;
ALTER TABLE "chat_threads" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;
ALTER TABLE "chat_threads" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

ALTER TABLE "chat_messages" ADD COLUMN IF NOT EXISTS "thread_id" text REFERENCES "chat_threads"("id") ON DELETE CASCADE;
ALTER TABLE "chat_messages" ADD COLUMN IF NOT EXISTS "user_id" text REFERENCES "users"("id") ON DELETE CASCADE;
ALTER TABLE "chat_messages" ADD COLUMN IF NOT EXISTS "role" text DEFAULT 'user' NOT NULL;
ALTER TABLE "chat_messages" ADD COLUMN IF NOT EXISTS "content" text DEFAULT '' NOT NULL;
ALTER TABLE "chat_messages" ADD COLUMN IF NOT EXISTS "model" text;
ALTER TABLE "chat_messages" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;

-- Relax NOT NULL on any legacy columns (e.g. old `conversation_id`) without deleting data.
DO $$
DECLARE
  rec record;
BEGIN
  FOR rec IN
    SELECT table_name, column_name
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND is_nullable = 'NO'
      AND (
        (table_name = 'chat_threads' AND column_name NOT IN ('id', 'user_id', 'title', 'created_at', 'updated_at'))
        OR
        (table_name = 'chat_messages' AND column_name NOT IN ('id', 'thread_id', 'user_id', 'role', 'content', 'model', 'created_at'))
      )
  LOOP
    EXECUTE format('ALTER TABLE %I.%I ALTER COLUMN %I DROP NOT NULL', 'public', rec.table_name, rec.column_name);
  END LOOP;
END $$;

CREATE INDEX IF NOT EXISTS "chat_threads_user_updated_idx" ON "chat_threads" ("user_id", "updated_at" DESC);
CREATE INDEX IF NOT EXISTS "chat_messages_thread_created_idx" ON "chat_messages" ("thread_id", "created_at" ASC);
CREATE INDEX IF NOT EXISTS "chat_messages_user_id_idx" ON "chat_messages" ("user_id");
