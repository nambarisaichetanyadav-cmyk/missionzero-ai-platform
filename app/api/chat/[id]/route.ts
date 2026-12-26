import { NextResponse } from 'next/server'
import { routeErrorResponse } from '@/lib/api/route-errors'
import { requireUserId, unauthorizedResponse } from '@/lib/auth/session'
import { CHAT_ID_PATTERN, deleteChatThread, loadChatThread } from '@/lib/chat/store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Returns one chat thread and all of its messages (owned by the signed-in user). */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = await requireUserId()
  if (!userId) return unauthorizedResponse()

  const { id } = await params
  if (!CHAT_ID_PATTERN.test(id)) {
    return NextResponse.json({ ok: false, error: 'not_found', message: 'Chat not found.' }, { status: 404 })
  }

  try {
    const thread = await loadChatThread(id, userId)
    if (!thread) {
      return NextResponse.json({ ok: false, error: 'not_found', message: 'Chat not found.' }, { status: 404 })
    }
    return NextResponse.json({ ok: true, thread }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return routeErrorResponse(error, 'Could not load chat thread', 'This chat could not be loaded right now.')
  }
}

/** Deletes one chat thread and its messages (owned by the signed-in user). */
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = await requireUserId()
  if (!userId) return unauthorizedResponse()

  const { id } = await params
  if (!CHAT_ID_PATTERN.test(id)) {
    return NextResponse.json({ ok: false, error: 'not_found', message: 'Chat not found.' }, { status: 404 })
  }

  try {
    const deleted = await deleteChatThread(id, userId)
    if (!deleted) {
      return NextResponse.json({ ok: false, error: 'not_found', message: 'Chat not found.' }, { status: 404 })
    }
    return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return routeErrorResponse(error, 'Could not delete chat thread', 'This chat could not be deleted right now.')
  }
}
