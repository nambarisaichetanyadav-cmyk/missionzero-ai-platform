import { NextResponse } from 'next/server'
import { routeErrorResponse } from '@/lib/api/route-errors'
import { ensureUserRecord, requireUserId, unauthorizedResponse } from '@/lib/auth/session'
import { createTask, listTasks, parseCreateTaskInput, TaskInputError } from '@/lib/tasks/store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Lists saved tasks owned by the authenticated user, newest first. */
export async function GET() {
  const userId = await requireUserId()
  if (!userId) return unauthorizedResponse()

  try {
    const tasks = await listTasks(userId)
    return NextResponse.json(
      { ok: true, tasks, persistent: true },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    return routeErrorResponse(error, 'Could not list tasks', 'Saved tasks could not be loaded right now.')
  }
}

/** Saves a new task owned by the authenticated user. */
export async function POST(request: Request) {
  const userId = await requireUserId()
  if (!userId) return unauthorizedResponse()

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json(
      { ok: false, error: 'invalid_json', message: 'Send a JSON body with the task fields.' },
      { status: 400 },
    )
  }

  let input
  try {
    input = parseCreateTaskInput(body)
  } catch (error) {
    if (error instanceof TaskInputError) {
      return NextResponse.json({ ok: false, error: error.code, message: error.message }, { status: 400 })
    }
    throw error
  }

  try {
    await ensureUserRecord(userId)
    const task = await createTask(input, userId)
    return NextResponse.json({ ok: true, task }, { status: 201, headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return routeErrorResponse(error, 'Could not create task', 'The task could not be saved. Please try again.')
  }
}
