import { NextResponse } from 'next/server'
import { routeErrorResponse } from '@/lib/api/route-errors'
import { requireUserId, unauthorizedResponse } from '@/lib/auth/session'
import { APPROVAL_ID_PATTERN, resolveApprovalRecord } from '@/lib/approvals/store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Persists a user's Approve or Reject decision for an approval owned by that user. */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const userId = await requireUserId()
  if (!userId) return unauthorizedResponse()

  const { id } = await context.params
  if (!APPROVAL_ID_PATTERN.test(id)) {
    return NextResponse.json({ ok: false, error: 'invalid_id', message: 'Invalid approval ID.' }, { status: 400 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ ok: false, error: 'invalid_json', message: 'Send a valid JSON body.' }, { status: 400 })
  }

  const { decision, outcome } = (body ?? {}) as { decision?: unknown; outcome?: unknown }
  if (decision !== 'approved' && decision !== 'rejected') {
    return NextResponse.json(
      { ok: false, error: 'invalid_decision', message: 'Decision must be "approved" or "rejected".' },
      { status: 400 },
    )
  }

  try {
    const approval = await resolveApprovalRecord({
      userId,
      id,
      decision,
      outcome: typeof outcome === 'string' ? outcome : undefined,
    })
    if (!approval) {
      return NextResponse.json({ ok: false, error: 'not_found', message: 'Approval not found.' }, { status: 404 })
    }
    return NextResponse.json({ ok: true, approval }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return routeErrorResponse(error, 'Could not record decision', 'Your decision could not be saved right now.')
  }
}
