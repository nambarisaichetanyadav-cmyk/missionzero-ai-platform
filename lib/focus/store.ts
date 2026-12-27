import { randomUUID } from 'node:crypto'
import { and, desc, eq, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { focusSprints, missionRuns, tasks, type FocusSprintRow } from '@/lib/db/schema'

let focusSchemaReady: Promise<void> | null = null

function extractPgCode(error: unknown): string | null {
  const rec = (error && typeof error === 'object' ? error : {}) as {
    code?: unknown
    cause?: { code?: unknown }
  }
  if (typeof rec.code === 'string') return rec.code
  if (typeof rec.cause?.code === 'string') return rec.cause.code
  return null
}

export async function ensureFocusSchema(): Promise<void> {
  if (!focusSchemaReady) {
    focusSchemaReady = (async () => {
      try {
        await db.execute(
          sql`SELECT "id", "user_id", "goal", "duration_minutes", "task_id", "mission_id", "result_note", "completed_at" FROM "focus_sprints" LIMIT 0`,
        )
        return
      } catch {
        // Fall through to idempotent table/column creation.
      }
      try {
        await db.execute(sql`
          CREATE TABLE IF NOT EXISTS "focus_sprints" (
            "id" text PRIMARY KEY NOT NULL,
            "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
            "goal" text NOT NULL,
            "duration_minutes" integer NOT NULL,
            "task_id" text,
            "mission_id" text,
            "result_note" text,
            "completed_at" timestamp with time zone DEFAULT now() NOT NULL
          )
        `)
      } catch (err) {
        const code = extractPgCode(err)
        if (code !== '23505' && code !== '42P07') throw err
      }
      await db.execute(sql`ALTER TABLE "focus_sprints" ADD COLUMN IF NOT EXISTS "mission_id" text`).catch(() => {})
      await db.execute(sql`ALTER TABLE "focus_sprints" ADD COLUMN IF NOT EXISTS "result_note" text`).catch(() => {})
      await db
        .execute(sql`CREATE INDEX IF NOT EXISTS "focus_sprints_user_completed_idx" ON "focus_sprints" ("user_id", "completed_at" DESC)`)
        .catch(() => {})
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
  missionId: string | null
  resultNote: string | null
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
    missionId: row.missionId ?? null,
    resultNote: row.resultNote ?? null,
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
  missionId?: string | null
  resultNote?: string | null
}): Promise<{ sprintId: string; summary: FocusSummary }> {
  await ensureFocusSchema()
  const id = `foc_${randomUUID().replace(/-/g, '').slice(0, 16)}`
  const goal = input.goal.replace(/\s+/g, ' ').trim().slice(0, 180) || 'Focus sprint'
  const durationMinutes = Math.max(1, Math.min(180, Math.round(input.durationMinutes)))
  const rawTaskId = input.taskId && input.taskId.trim() ? input.taskId.trim().slice(0, 80) : null
  const rawMissionId = input.missionId && input.missionId.trim() ? input.missionId.trim().slice(0, 80) : null
  const resultNote = input.resultNote && input.resultNote.trim() ? input.resultNote.trim().slice(0, 300) : null

  // Enforce ownership on optional foreign references so callers cannot link another user's task/mission ID.
  let taskId: string | null = null
  if (rawTaskId) {
    const [ownedTask] = await db
      .select({ id: tasks.id })
      .from(tasks)
      .where(and(eq(tasks.id, rawTaskId), eq(tasks.userId, input.userId)))
      .limit(1)
    taskId = ownedTask ? ownedTask.id : null
  }
  let missionId: string | null = null
  if (rawMissionId) {
    const [ownedMission] = await db
      .select({ id: missionRuns.id })
      .from(missionRuns)
      .where(and(eq(missionRuns.id, rawMissionId), eq(missionRuns.userId, input.userId)))
      .limit(1)
    missionId = ownedMission ? ownedMission.id : null
  }

  await db.insert(focusSprints).values({
    id,
    userId: input.userId,
    goal,
    durationMinutes,
    taskId,
    missionId,
    resultNote,
    completedAt: new Date().toISOString(),
  })

  const summary = await getFocusSummary(input.userId)
  return { sprintId: id, summary }
}

export async function updateFocusSprintNote(input: {
  userId: string
  sprintId: string
  resultNote: string
}): Promise<FocusSummary> {
  await ensureFocusSchema()
  const note = input.resultNote.replace(/\s+/g, ' ').trim().slice(0, 300)
  await db
    .update(focusSprints)
    .set({ resultNote: note || null })
    .where(and(eq(focusSprints.id, input.sprintId), eq(focusSprints.userId, input.userId)))

  return getFocusSummary(input.userId)
}
