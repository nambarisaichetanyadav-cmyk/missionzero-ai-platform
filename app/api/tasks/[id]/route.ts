import { NextResponse } from 'next/server'
import { routeErrorResponse } from '@/lib/api/route-errors'
import { requireUserId, unauthorizedResponse } from '@/lib/auth/session'
import {
  deleteTask,
  parseUpdateTaskInput,
  TASK_ID_PATTERN,
  TaskInputError,
  updateTask,
} from '@/lib/tasks/store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Updates a saved task owned by the authenticated user. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = await requireUserId()
  if (!userId) return unauthorizedResponse()

  const { id } = await params
  if (!TASK_ID_PATTERN.test(id)) {
    return NextResponse.json({ ok: false, error: 'not_found', message: 'Task not found.' }, { status: 404 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json(
      { ok: false, error: 'invalid_json', message: 'Send a JSON body with the fields to update.' },
      { status: 400 },
    )
  }

  let patch
  try {
    patch = parseUpdateTaskInput(body)
  } catch (error) {
    if (error instanceof TaskInputError) {
      return NextResponse.json({ ok: false, error: error.code, message: error.message }, { status: 400 })
    }
    throw error
  }

  try {
    const task = await updateTask(id, userId, patch)
    if (!task) {
      return NextResponse.json({ ok: false, error: 'not_found', message: 'Task not found.' }, { status: 404 })
    }
    return NextResponse.json({ ok: true, task }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    if (error instanceof TaskInputError) {
      return NextResponse.json({ ok: false, error: error.code, message: error.message }, { status: 400 })
    }
    return routeErrorResponse(error, 'Could not update task', 'The task could not be updated. Please try again.')
  }
}

/** Deletes a saved task owned by the authenticated user. */
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = await requireUserId()
  if (!userId) return unauthorizedResponse()

  const { id } = await params
  if (!TASK_ID_PATTERN.test(id)) {
    return NextResponse.json({ ok: false, error: 'not_found', message: 'Task not found.' }, { status: 404 })
  }

  try {
    const deleted = await deleteTask(id, userId)
    if (!deleted) {
      return NextResponse.json({ ok: false, error: 'not_found', message: 'Task not found.' }, { status: 404 })
    }
    return NextResponse.json({ ok: true, id }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return routeErrorResponse(error, 'Could not delete task', 'The task could not be deleted. Please try again.')
  }
}
