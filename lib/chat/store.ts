import { randomUUID } from 'node:crypto'
import { and, asc, desc, eq, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { chatMessages, chatThreads, type ChatMessageRow, type ChatMessageSource, type ChatThreadRow } from '@/lib/db/schema'

export const CHAT_ID_PATTERN = /^chat_[a-z0-9]{6,32}$/

let chatSchemaReady: Promise<void> | null = null

export function resetChatSchemaCache(): void {
  chatSchemaReady = null
}

/**
 * Ensures the `chat_threads` and `chat_messages` tables exist (idempotent).
 * Keeps MissionZero Chat working immediately after deploy while matching
 * `lib/db/migrations/0003_missionzero_chat.sql`.
 */
export async function ensureChatSchema(): Promise<void> {
  if (!chatSchemaReady) {
    chatSchemaReady = (async () => {
      // Fast path: 2 lightweight probes in parallel instead of 16 sequential DDL statements on every cold start.
      try {
        await Promise.all([
          db.execute(sql`SELECT "id", "user_id", "title", "created_at", "updated_at" FROM "chat_threads" LIMIT 0`),
          db.execute(sql`SELECT "id", "thread_id", "user_id", "role", "content", "model", "sources", "latency_ms", "created_at" FROM "chat_messages" LIMIT 0`),
        ])
        return
      } catch {
        // Schema missing or outdated — fall through to idempotent self-heal below.
      }
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS "chat_threads" (
          "id" text PRIMARY KEY NOT NULL,
          "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "title" text DEFAULT 'New chat' NOT NULL,
          "created_at" timestamp with time zone DEFAULT now() NOT NULL,
          "updated_at" timestamp with time zone DEFAULT now() NOT NULL
        )
      `)
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS "chat_messages" (
          "id" text PRIMARY KEY NOT NULL,
          "thread_id" text NOT NULL REFERENCES "chat_threads"("id") ON DELETE CASCADE,
          "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "role" text NOT NULL,
          "content" text NOT NULL,
          "model" text,
          "created_at" timestamp with time zone DEFAULT now() NOT NULL
        )
      `)
      // Self-heal any pre-existing tables created without these columns (PG 42703).
      await db.execute(sql`ALTER TABLE "chat_threads" ADD COLUMN IF NOT EXISTS "user_id" text REFERENCES "users"("id") ON DELETE CASCADE`)
      await db.execute(sql`ALTER TABLE "chat_threads" ADD COLUMN IF NOT EXISTS "title" text DEFAULT 'New chat' NOT NULL`)
      await db.execute(sql`ALTER TABLE "chat_threads" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL`)
      await db.execute(sql`ALTER TABLE "chat_threads" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL`)
      await db.execute(sql`ALTER TABLE "chat_messages" ADD COLUMN IF NOT EXISTS "thread_id" text REFERENCES "chat_threads"("id") ON DELETE CASCADE`)
      await db.execute(sql`ALTER TABLE "chat_messages" ADD COLUMN IF NOT EXISTS "user_id" text REFERENCES "users"("id") ON DELETE CASCADE`)
      await db.execute(sql`ALTER TABLE "chat_messages" ADD COLUMN IF NOT EXISTS "role" text DEFAULT 'user' NOT NULL`)
      await db.execute(sql`ALTER TABLE "chat_messages" ADD COLUMN IF NOT EXISTS "content" text DEFAULT '' NOT NULL`)
      await db.execute(sql`ALTER TABLE "chat_messages" ADD COLUMN IF NOT EXISTS "model" text`)
      await db.execute(sql`ALTER TABLE "chat_messages" ADD COLUMN IF NOT EXISTS "sources" jsonb`)
      await db.execute(sql`ALTER TABLE "chat_messages" ADD COLUMN IF NOT EXISTS "latency_ms" integer`)
      await db.execute(sql`ALTER TABLE "chat_messages" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL`)
      // Relax NOT NULL on any legacy columns (e.g. old `conversation_id`) without deleting data.
      await db.execute(sql`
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
                (table_name = 'chat_messages' AND column_name NOT IN ('id', 'thread_id', 'user_id', 'role', 'content', 'model', 'sources', 'latency_ms', 'created_at'))
              )
          LOOP
            EXECUTE format('ALTER TABLE %I.%I ALTER COLUMN %I DROP NOT NULL', 'public', rec.table_name, rec.column_name);
          END LOOP;
        END $$;
      `)
      // Create indexes only after all columns exist.
      await db.execute(sql`CREATE INDEX IF NOT EXISTS "chat_threads_user_updated_idx" ON "chat_threads" ("user_id", "updated_at" DESC)`)
      await db.execute(sql`CREATE INDEX IF NOT EXISTS "chat_messages_thread_created_idx" ON "chat_messages" ("thread_id", "created_at" ASC)`)
      await db.execute(sql`CREATE INDEX IF NOT EXISTS "chat_messages_user_id_idx" ON "chat_messages" ("user_id")`)
    })().catch((err) => {
      chatSchemaReady = null
      throw err
    })
  }
  await chatSchemaReady
}

export interface ChatThreadSummary {
  id: string
  title: string
  createdAt: string
  updatedAt: string
  messageCount?: number
}

export type { ChatMessageSource }

export interface ChatMessageDTO {
  id: string
  threadId: string
  role: 'user' | 'assistant'
  content: string
  model: string | null
  sources?: ChatMessageSource[]
  latencyMs?: number | null
  createdAt: string
}

export interface ChatThreadDetail extends ChatThreadSummary {
  messages: ChatMessageDTO[]
}

function toIso(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString()
}

function rowToThread(row: ChatThreadRow): ChatThreadSummary {
  return {
    id: row.id,
    title: row.title || 'New chat',
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  }
}

function rowToMessage(row: ChatMessageRow): ChatMessageDTO {
  const sources = Array.isArray(row.sources)
    ? row.sources.filter(
        (s): s is ChatMessageSource =>
          Boolean(s && typeof s.url === 'string' && s.url.length > 0 && typeof s.title === 'string'),
      )
    : []
  return {
    id: row.id,
    threadId: row.threadId,
    role: row.role,
    content: row.content,
    model: row.model ?? null,
    ...(sources.length > 0 ? { sources } : {}),
    latencyMs: typeof row.latencyMs === 'number' ? row.latencyMs : null,
    createdAt: toIso(row.createdAt),
  }
}

export function deriveThreadTitle(firstPrompt: string): string {
  const cleaned = firstPrompt.replace(/\s+/g, ' ').trim()
  if (!cleaned) return 'New chat'
  return cleaned.length > 60 ? `${cleaned.slice(0, 57).trimEnd()}…` : cleaned
}

export async function listChatThreads(userId: string, limit = 60): Promise<ChatThreadSummary[]> {
  await ensureChatSchema()
  const [rows, countRows] = await Promise.all([
    db
      .select({
        id: chatThreads.id,
        title: chatThreads.title,
        createdAt: chatThreads.createdAt,
        updatedAt: chatThreads.updatedAt,
      })
      .from(chatThreads)
      .where(eq(chatThreads.userId, userId))
      .orderBy(desc(chatThreads.updatedAt))
      .limit(limit),
    db
      .select({
        threadId: chatMessages.threadId,
        count: sql<number>`count(*)::int`,
      })
      .from(chatMessages)
      .where(eq(chatMessages.userId, userId))
      .groupBy(chatMessages.threadId),
  ])
  const counts = new Map<string, number>()
  for (const entry of countRows) {
    counts.set(entry.threadId, Number(entry.count ?? 0))
  }
  return rows.map((row) => ({
    id: row.id,
    title: row.title || 'New chat',
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
    messageCount: counts.get(row.id) ?? 0,
  }))
}

export async function createChatThread(userId: string, title = 'New chat'): Promise<ChatThreadSummary> {
  await ensureChatSchema()
  const id = `chat_${randomUUID().replace(/-/g, '').slice(0, 16)}`
  const now = new Date().toISOString()
  const [row] = await db
    .insert(chatThreads)
    .values({ id, userId, title: title.slice(0, 80) || 'New chat', createdAt: now, updatedAt: now })
    .returning()
  return rowToThread(row)
}

export async function loadChatThread(threadId: string, userId: string): Promise<ChatThreadDetail | null> {
  await ensureChatSchema()
  // Fetch thread metadata and messages in parallel to cut latency in half.
  const [threadRows, messages] = await Promise.all([
    db
      .select()
      .from(chatThreads)
      .where(and(eq(chatThreads.id, threadId), eq(chatThreads.userId, userId)))
      .limit(1),
    db
      .select()
      .from(chatMessages)
      .where(and(eq(chatMessages.threadId, threadId), eq(chatMessages.userId, userId)))
      .orderBy(asc(chatMessages.createdAt)),
  ])
  const thread = threadRows[0]
  if (!thread) return null

  return {
    ...rowToThread(thread),
    messages: messages.map(rowToMessage),
  }
}

export async function appendChatMessage(input: {
  threadId: string
  userId: string
  role: 'user' | 'assistant'
  content: string
  model?: string | null
  sources?: ChatMessageSource[]
  latencyMs?: number | null
  updateTitle?: string
}): Promise<ChatMessageDTO> {
  await ensureChatSchema()
  const id = `msg_${randomUUID().replace(/-/g, '').slice(0, 16)}`
  // Ensure ordering is strictly deterministic even when both turns save in the same ms.
  const now = new Date(Date.now() + (input.role === 'assistant' ? 1 : 0)).toISOString()

  const [msg] = await db
    .insert(chatMessages)
    .values({
      id,
      threadId: input.threadId,
      userId: input.userId,
      role: input.role,
      content: input.content,
      model: input.model ?? null,
      sources: input.sources && input.sources.length > 0 ? input.sources : null,
      latencyMs: typeof input.latencyMs === 'number' ? Math.max(0, Math.round(input.latencyMs)) : null,
      createdAt: now,
    })
    .returning()

  await db
    .update(chatThreads)
    .set({
      updatedAt: now,
      ...(input.updateTitle ? { title: input.updateTitle.slice(0, 80) } : {}),
    })
    .where(and(eq(chatThreads.id, input.threadId), eq(chatThreads.userId, input.userId)))

  return rowToMessage(msg)
}

export async function deleteChatThread(threadId: string, userId: string): Promise<boolean> {
  await ensureChatSchema()
  const deleted = await db
    .delete(chatThreads)
    .where(and(eq(chatThreads.id, threadId), eq(chatThreads.userId, userId)))
    .returning({ id: chatThreads.id })
  return deleted.length > 0
}
