-- Persist Tavily web grounding sources and AI response latency on MissionZero Chat messages.
-- Safe and idempotent; `ensureChatSchema()` also applies this automatically on cold start.

ALTER TABLE "chat_messages" ADD COLUMN IF NOT EXISTS "sources" jsonb;
ALTER TABLE "chat_messages" ADD COLUMN IF NOT EXISTS "latency_ms" integer;
