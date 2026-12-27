import { randomUUID } from 'node:crypto'
import { and, desc, eq, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { approvals as approvalsTable, type ApprovalRow } from '@/lib/db/schema'
import type { AgentId, Approval, ApprovalStatus } from '@/lib/types'

let approvalsSchemaReady: Promise<void> | null = null

function extractPgCode(error: unknown): string | null {
  const rec = (error && typeof error === 'object' ? error : {}) as {
    code?: unknown
    cause?: { code?: unknown }
  }
  if (typeof rec.code === 'string') return rec.code
  if (typeof rec.cause?.code === 'string') return rec.cause.code
  return null
}

export async function ensureApprovalsSchema(): Promise<void> {
  if (!approvalsSchemaReady) {
    approvalsSchemaReady = (async () => {
      try {
        await db.execute(
          sql`SELECT "id", "user_id", "title", "category", "risk", "agent_id", "related_task", "what_happens", "details", "if_approved", "if_rejected", "status", "outcome", "requested_at", "resolved_at" FROM "approvals" LIMIT 0`,
        )
        return
      } catch {
        // Fall through to idempotent table creation.
      }
      try {
        await db.execute(sql`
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
          )
        `)
      } catch (err) {
        const code = extractPgCode(err)
        // Tolerate Postgres concurrent CREATE TABLE IF NOT EXISTS race (pg_type_typname_nsp_index).
        if (code !== '23505' && code !== '42P07') throw err
      }
      await db
        .execute(sql`CREATE INDEX IF NOT EXISTS "approvals_user_requested_idx" ON "approvals" ("user_id", "requested_at" DESC)`)
        .catch(() => {})
    })().catch((err) => {
      approvalsSchemaReady = null
      throw err
    })
  }
  await approvalsSchemaReady
}

export const APPROVAL_ID_PATTERN = /^apr_[a-z0-9]{6,32}$/

const CATEGORIES = new Set<Approval['category']>(['email', 'file', 'publish', 'calendar', 'data'])
const RISKS = new Set<Approval['risk']>(['low', 'medium', 'high'])
const AGENT_IDS = new Set<AgentId>(['research', 'document', 'study', 'communication', 'verification'])

function toIso(value: string | Date | null): string | undefined {
  if (!value) return undefined
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString()
}

function rowToApproval(row: ApprovalRow): Approval {
  return {
    id: row.id,
    title: row.title,
    category: CATEGORIES.has(row.category) ? row.category : 'data',
    risk: RISKS.has(row.risk) ? row.risk : 'medium',
    agentId: AGENT_IDS.has(row.agentId) ? row.agentId : 'verification',
    relatedTask: row.relatedTask || 'Workspace action',
    whatHappens: row.whatHappens,
    details: Array.isArray(row.details) ? row.details : [],
    ifApproved: row.ifApproved,
    ifRejected: row.ifRejected,
    status: row.status,
    outcome: row.outcome ?? undefined,
    requestedAt: toIso(row.requestedAt) ?? new Date().toISOString(),
    resolvedAt: toIso(row.resolvedAt),
  }
}

export async function listApprovals(userId: string): Promise<Approval[]> {
  await ensureApprovalsSchema()
  const rows = await db
    .select()
    .from(approvalsTable)
    .where(eq(approvalsTable.userId, userId))
    .orderBy(desc(approvalsTable.requestedAt))
    .limit(100)
  return rows.map(rowToApproval)
}

export async function createApproval(input: {
  userId: string
  title: string
  category?: Approval['category']
  risk?: Approval['risk']
  agentId?: AgentId
  relatedTask?: string
  whatHappens: string
  details?: string[]
  ifApproved?: string
  ifRejected?: string
}): Promise<Approval> {
  await ensureApprovalsSchema()
  const id = `apr_${randomUUID().replace(/-/g, '').slice(0, 16)}`
  const [inserted] = await db
    .insert(approvalsTable)
    .values({
      id,
      userId: input.userId,
      title: input.title.trim().slice(0, 160),
      category: input.category && CATEGORIES.has(input.category) ? input.category : 'data',
      risk: input.risk && RISKS.has(input.risk) ? input.risk : 'medium',
      agentId: input.agentId && AGENT_IDS.has(input.agentId) ? input.agentId : 'verification',
      relatedTask: (input.relatedTask ?? '').trim().slice(0, 140),
      whatHappens: input.whatHappens.trim().slice(0, 500),
      details: (input.details ?? []).slice(0, 6).map((item) => item.trim().slice(0, 200)).filter(Boolean),
      ifApproved: (input.ifApproved ?? 'The action is marked approved for execution.').trim().slice(0, 260),
      ifRejected: (input.ifRejected ?? 'The action is blocked and will not proceed.').trim().slice(0, 260),
      status: 'pending',
      requestedAt: new Date().toISOString(),
    })
    .returning()

  return rowToApproval(inserted)
}

export async function resolveApprovalRecord(input: {
  userId: string
  id: string
  decision: Exclude<ApprovalStatus, 'pending'>
  outcome?: string
}): Promise<Approval | null> {
  await ensureApprovalsSchema()
  const [existing] = await db
    .select()
    .from(approvalsTable)
    .where(and(eq(approvalsTable.id, input.id), eq(approvalsTable.userId, input.userId)))
    .limit(1)
  if (!existing) return null

  const defaultOutcome =
    input.decision === 'approved' ? existing.ifApproved : existing.ifRejected
  const outcome = input.outcome?.trim().slice(0, 300) || defaultOutcome

  const [updated] = await db
    .update(approvalsTable)
    .set({
      status: input.decision,
      outcome,
      resolvedAt: new Date().toISOString(),
    })
    .where(and(eq(approvalsTable.id, input.id), eq(approvalsTable.userId, input.userId)))
    .returning()

  return updated ? rowToApproval(updated) : null
}
