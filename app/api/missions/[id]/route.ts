import { NextResponse } from 'next/server'
import { loadRun } from '@/lib/agent-runtime/store'
import { routeErrorResponse } from '@/lib/api/route-errors'
import { requireUserId, unauthorizedResponse } from '@/lib/auth/session'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const RUN_ID_PATTERN = /^run_[a-z0-9]{6,32}$/

/** Returns the saved state of one run owned by the authenticated user. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = await requireUserId()
  if (!userId) return unauthorizedResponse()

  const { id } = await params
  if (!RUN_ID_PATTERN.test(id)) {
    return NextResponse.json({ ok: false, error: 'not_found', message: 'Run not found.' }, { status: 404 })
  }
  try {
    const run = await loadRun(id, userId)
    if (!run) {
      return NextResponse.json({ ok: false, error: 'not_found', message: 'Run not found.' }, { status: 404 })
    }
    return NextResponse.json({ ok: true, run }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return routeErrorResponse(error, 'Could not load mission run', 'The run could not be loaded right now. Retrying…')
  }
}
