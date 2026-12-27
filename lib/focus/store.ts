import { randomUUID } from 'node:crypto'
import { desc, eq, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { focusSprints, type FocusSprintRow } from '@/lib/db/schema'

let focusSchemaReady: Promise<void> | null = null

export async function ensureFocusSchema(): Promise<void> {
  if (!focusSchemaReady) {
    focusSchemaReady = (async () => {
      try {
        await db.execute(
          sql`SELECT "id", "user_id", "goal", "duration_minutes", "task_id", "completed_at" FROM "focus_sprints" LIMIT 0`,
        )
        return
      } catch {
        // Fall through to idempotent table creation.
      }
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS "focus_sprints" (
          "id" text PRIMARY KEY NOT NULL,
          "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "goal" text NOT NULL,
          "duration_minutes" integer NOT NULL,
          "task_id" text,
          "completed_at" timestamp with time zone DEFAULT now() NOT NULL
        )
      `)
      await db.execute(
        sql`CREATE INDEX IF NOT EXISTS "focus_sprints_user_completed_idx" ON "focus_sprints" ("user_id", "completed_at" DESC)`,
      )
    })().catch((err) => {
      focusSchemaReady = null
      throw err
    })
  }
  await focusSchemaReady
}

export interface FocusSprintDTO {
  id: string
  goal: string
  durationMinutes: number
  taskId: string | null
  completedAt: string
}

export interface FocusSummary {
  todayCount: number
  todayMinutes: number
  totalCount: number
  totalMinutes: number
  streakDays: number
  recent: FocusSprintDTO[]
}

function toIso(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString()
}

function rowToSprint(row: FocusSprintRow): FocusSprintDTO {
  return {
    id: row.id,
    goal: row.goal,
    durationMinutes: row.durationMinutes,
    taskId: row.taskId ?? null,
    completedAt: toIso(row.completedAt),
  }
}

function utcDayKey(iso: string): string {
  return iso.slice(0, 10)
}

function computeStreakDays(completedIsos: string[]): number {
  if (completedIsos.length === 0) return 0
  const days = new Set(completedIsos.map(utcDayKey))
  const cursor = new Date()
  let key = cursor.toISOString().slice(0, 10)
  // Allow streak to stay alive if user hasn't finished today's sprint yet but completed one yesterday.
  if (!days.has(key)) {
    cursor.setUTCDate(cursor.getUTCDate() - 1)
    key = cursor.toISOString().slice(0, 10)
    if (!days.has(key)) return 0
  }
  let streak = 0
  while (days.has(key)) {
    streak += 1
    cursor.setUTCDate(cursor.getUTCDate() - 1)
    key = cursor.toISOString().slice(0, 10)
  }
  return streak
}

export async function getFocusSummary(userId: string): Promise<FocusSummary> {
  await ensureFocusSchema()
  const rows = await db
    .select()
    .from(focusSprints)
    .where(eq(focusSprints.userId, userId))
    .orderBy(desc(focusSprints.completedAt))
    .limit(120)

  const sprints = rows.map(rowToSprint)
  const today = new Date().toISOString().slice(0, 10)

  let todayCount = 0
  let todayMinutes = 0
  let totalMinutes = 0
  for (const s of sprints) {
    totalMinutes += s.durationMinutes
    if (utcDayKey(s.completedAt) === today) {
      todayCount += 1
      todayMinutes += s.durationMinutes
    }
  }

  return {
    todayCount,
    todayMinutes,
    totalCount: sprints.length,
    totalMinutes,
    streakDays: computeStreakDays(sprints.map((s) => s.completedAt)),
    recent: sprints.slice(0, 8),
  }
}

export async function recordFocusSprint(input: {
  userId: string
  goal: string
  durationMinutes: number
  taskId?: string | null
}): Promise<FocusSummary> {
  await ensureFocusSchema()
  const id = `foc_${randomUUID().replace(/-/g, '').slice(0, 16)}`
  const goal = input.goal.replace(/\s+/g, ' ').trim().slice(0, 180) || 'Focus sprint'
  const durationMinutes = Math.max(1, Math.min(180, Math.round(input.durationMinutes)))
  const taskId = input.taskId && input.taskId.trim() ? input.taskId.trim().slice(0, 80) : null

  await db.insert(focusSprints).values({
    id,
    userId: input.userId,
    goal,
    durationMinutes,
    taskId,
    completedAt: new Date().toISOString(),
  })

  return getFocusSummary(input.userId)
}
