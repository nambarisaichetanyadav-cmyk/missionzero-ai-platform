import { NextResponse } from 'next/server'
import { routeErrorResponse } from '@/lib/api/route-errors'
import { ensureUserRecord, requireUserId, unauthorizedResponse } from '@/lib/auth/session'
import { getFocusSummary, recordFocusSprint } from '@/lib/focus/store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Returns the signed-in user's private Focus Sprint stats and recent history. */
export async function GET() {
  const userId = await requireUserId()
  if (!userId) return unauthorizedResponse()

  try {
    const summary = await getFocusSummary(userId)
    return NextResponse.json({ ok: true, summary }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return routeErrorResponse(error, 'Could not load focus sprints', 'Your focus history could not be loaded right now.')
  }
}

/** Saves a completed Focus Sprint for the signed-in user and returns updated stats. */
export async function POST(request: Request) {
  const userId = await requireUserId()
  if (!userId) return unauthorizedResponse()

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ ok: false, error: 'invalid_json', message: 'Send a valid JSON body.' }, { status: 400 })
  }

  const { goal: rawGoal, durationMinutes: rawMinutes, taskId: rawTaskId } = (body ?? {}) as {
    goal?: unknown
    durationMinutes?: unknown
    taskId?: unknown
  }

  const durationMinutes = typeof rawMinutes === 'number' && Number.isFinite(rawMinutes) ? Math.round(rawMinutes) : NaN
  if (!Number.isFinite(durationMinutes) || durationMinutes < 1 || durationMinutes > 180) {
    return NextResponse.json(
      { ok: false, error: 'invalid_duration', message: 'Sprint duration must be between 1 and 180 minutes.' },
      { status: 400 },
    )
  }

  const goal = typeof rawGoal === 'string' && rawGoal.trim() ? rawGoal.trim().slice(0, 180) : 'Focus sprint'
  const taskId = typeof rawTaskId === 'string' && rawTaskId.trim() ? rawTaskId.trim().slice(0, 80) : null

  try {
    await ensureUserRecord(userId)
    const summary = await recordFocusSprint({ userId, goal, durationMinutes, taskId })
    return NextResponse.json({ ok: true, summary }, { status: 201, headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return routeErrorResponse(error, 'Could not save focus sprint', 'Your completed sprint could not be saved right now.')
  }
}
