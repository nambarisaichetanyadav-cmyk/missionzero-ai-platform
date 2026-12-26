import { NextResponse } from 'next/server'
import { listFiles } from '@/lib/agent-runtime/store'
import { routeErrorResponse } from '@/lib/api/route-errors'
import { requireUserId, unauthorizedResponse } from '@/lib/auth/session'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Lists every deliverable owned by the authenticated user, newest first. */
export async function GET() {
  const userId = await requireUserId()
  if (!userId) return unauthorizedResponse()

  try {
    const files = await listFiles(userId)
    return NextResponse.json({ ok: true, files }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return routeErrorResponse(error, 'Could not list vault files', 'Generated files could not be loaded right now.')
  }
}
