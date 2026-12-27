-- Shared serverless rate-limiting buckets backed by existing Neon PostgreSQL.
-- Compatible with Vercel Hobby + multi-instance serverless functions (no paid Redis required).
-- Safe to run multiple times (idempotent).
CREATE TABLE IF NOT EXISTS "rate_limits" (
  "key" text PRIMARY KEY NOT NULL,
  "count" integer NOT NULL DEFAULT 1,
  "reset_at" timestamp with time zone NOT NULL
);

CREATE INDEX IF NOT EXISTS "rate_limits_reset_at_idx"
  ON "rate_limits" ("reset_at" ASC);
