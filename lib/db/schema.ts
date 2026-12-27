import { sql } from 'drizzle-orm'
import { boolean, index, integer, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core'
import type {
  CreationResult,
  DeliverableKind,
  FileInspection,
  MissionRunRecord,
  ResearchResult,
  RevisionRound,
  RunEvent,
  RunPlan,
  VerificationResult,
} from '@/lib/agents/types'
import type { Subtask, Task } from '@/lib/types'

const createdAtColumn = () =>
  timestamp('created_at', { withTimezone: true, mode: 'string' }).notNull().defaultNow()

export const users = pgTable('users', {
  id: text('id').primaryKey(),
  email: text('email'),
  name: text('name'),
  imageUrl: text('image_url'),
  createdAt: createdAtColumn(),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).notNull().defaultNow(),
})

export const missionRuns = pgTable(
  'mission_runs',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').references(() => users.id, { onDelete: 'cascade' }),
    prompt: text('prompt').notNull(),
    language: text('language').notNull().default('auto'),
    status: text('status').$type<MissionRunRecord['status']>().notNull().default('received'),
    progress: integer('progress').notNull().default(0),
    title: text('title').notNull().default(''),
    summary: text('summary').notNull().default(''),
    model: text('model').notNull().default(''),
    plan: jsonb('plan').$type<RunPlan | null>(),
    research: jsonb('research').$type<ResearchResult | null>(),
    creation: jsonb('creation').$type<CreationResult | null>(),
    verification: jsonb('verification').$type<VerificationResult | null>(),
    verificationHistory: jsonb('verification_history')
      .$type<VerificationResult[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    revisions: jsonb('revisions').$type<RevisionRound[]>().notNull().default(sql`'[]'::jsonb`),
    events: jsonb('events').$type<RunEvent[]>().notNull().default(sql`'[]'::jsonb`),
    attempts: integer('attempts').notNull().default(0),
    errorCode: text('error_code'),
    errorMessage: text('error_message'),
    createdAt: createdAtColumn(),
    startedAt: timestamp('started_at', { withTimezone: true, mode: 'string' }),
    finishedAt: timestamp('finished_at', { withTimezone: true, mode: 'string' }),
    durationMs: integer('duration_ms'),
  },
  (table) => [index('mission_runs_user_id_idx').on(table.userId)],
)

export const missionFiles = pgTable(
  'mission_files',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').references(() => users.id, { onDelete: 'cascade' }),
    runId: text('run_id').notNull(),
    position: integer('position').notNull().default(0),
    name: text('name').notNull(),
    kind: text('kind').$type<DeliverableKind>().notNull(),
    format: text('format').$type<MissionRunRecord['files'][number]['format']>().notNull(),
    mimeType: text('mime_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    contentBase64: text('content_base64').notNull(),
    previewText: text('preview_text').notNull().default(''),
    summary: text('summary').notNull().default(''),
    tags: jsonb('tags').$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    missionTitle: text('mission_title').notNull().default(''),
    agentId: text('agent_id').notNull().default('document'),
    revision: integer('revision').notNull().default(1),
    verified: boolean('verified').notNull().default(false),
    inspection: jsonb('inspection').$type<FileInspection | null>(),
    createdAt: createdAtColumn(),
  },
  (table) => [index('mission_files_run_id_idx').on(table.runId), index('mission_files_user_id_idx').on(table.userId)],
)

export const tasks = pgTable(
  'tasks',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    summary: text('summary').notNull(),
    status: text('status').$type<Task['status']>().notNull().default('pending'),
    priority: text('priority').$type<Task['priority']>().notNull().default('medium'),
    agentId: text('agent_id').$type<Task['agentId']>().notNull(),
    due: text('due_at').notNull(),
    progress: integer('progress').notNull().default(0),
    subtasks: jsonb('subtasks').$type<Subtask[]>().notNull().default(sql`'[]'::jsonb`),
    tags: jsonb('tags').$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    source: text('source').$type<Task['source']>().notNull().default('user'),
    outcome: text('outcome'),
    approvalId: text('approval_id'),
    missionId: text('mission_id'),
    createdAt: createdAtColumn(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).notNull().defaultNow(),
  },
  (table) => [index('tasks_user_id_idx').on(table.userId)],
)

export const chatThreads = pgTable(
  'chat_threads',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull().default('New chat'),
    createdAt: createdAtColumn(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).notNull().defaultNow(),
  },
  (table) => [index('chat_threads_user_updated_idx').on(table.userId, table.updatedAt)],
)

export interface ChatMessageSource {
  title: string
  url: string
  domain: string | null
  publishedDate: string | null
}

export const chatMessages = pgTable(
  'chat_messages',
  {
    id: text('id').primaryKey(),
    threadId: text('thread_id')
      .notNull()
      .references(() => chatThreads.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role').$type<'user' | 'assistant'>().notNull(),
    content: text('content').notNull(),
    model: text('model'),
    sources: jsonb('sources').$type<ChatMessageSource[] | null>(),
    latencyMs: integer('latency_ms'),
    createdAt: createdAtColumn(),
  },
  (table) => [
    index('chat_messages_thread_created_idx').on(table.threadId, table.createdAt),
    index('chat_messages_user_id_idx').on(table.userId),
  ],
)

export const focusSprints = pgTable(
  'focus_sprints',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    goal: text('goal').notNull(),
    durationMinutes: integer('duration_minutes').notNull(),
    taskId: text('task_id'),
    missionId: text('mission_id'),
    resultNote: text('result_note'),
    completedAt: timestamp('completed_at', { withTimezone: true, mode: 'string' }).notNull().defaultNow(),
  },
  (table) => [index('focus_sprints_user_completed_idx').on(table.userId, table.completedAt)],
)

export const approvals = pgTable(
  'approvals',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    category: text('category').$type<'email' | 'file' | 'publish' | 'calendar' | 'data'>().notNull().default('data'),
    risk: text('risk').$type<'low' | 'medium' | 'high'>().notNull().default('medium'),
    agentId: text('agent_id')
      .$type<'research' | 'document' | 'study' | 'communication' | 'verification'>()
      .notNull()
      .default('verification'),
    relatedTask: text('related_task').notNull().default(''),
    whatHappens: text('what_happens').notNull(),
    details: jsonb('details').$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    ifApproved: text('if_approved').notNull().default('The action is marked approved for execution.'),
    ifRejected: text('if_rejected').notNull().default('The action is blocked and will not proceed.'),
    status: text('status').$type<'pending' | 'approved' | 'rejected'>().notNull().default('pending'),
    outcome: text('outcome'),
    requestedAt: timestamp('requested_at', { withTimezone: true, mode: 'string' }).notNull().defaultNow(),
    resolvedAt: timestamp('resolved_at', { withTimezone: true, mode: 'string' }),
  },
  (table) => [index('approvals_user_requested_idx').on(table.userId, table.requestedAt)],
)

export const rateLimits = pgTable(
  'rate_limits',
  {
    key: text('key').primaryKey().notNull(),
    count: integer('count').notNull().default(1),
    resetAt: timestamp('reset_at', { withTimezone: true, mode: 'string' }).notNull(),
  },
  (table) => [index('rate_limits_reset_at_idx').on(table.resetAt)],
)

export type UserRow = typeof users.$inferSelect
export type MissionRunRow = typeof missionRuns.$inferSelect
export type MissionFileRow = typeof missionFiles.$inferSelect
export type TaskRow = typeof tasks.$inferSelect
export type ChatThreadRow = typeof chatThreads.$inferSelect
export type ChatMessageRow = typeof chatMessages.$inferSelect
export type FocusSprintRow = typeof focusSprints.$inferSelect
export type ApprovalRow = typeof approvals.$inferSelect
export type RateLimitRow = typeof rateLimits.$inferSelect
