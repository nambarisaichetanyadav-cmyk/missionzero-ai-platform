import { NextResponse } from 'next/server'
import { routeErrorResponse } from '@/lib/api/route-errors'
import { ensureUserRecord, requireUserId, unauthorizedResponse } from '@/lib/auth/session'
import { createApproval, listApprovals } from '@/lib/approvals/store'
import type { AgentId, Approval } from '@/lib/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Lists persistent human-approval requests owned by the signed-in user. */
export async function GET() {
  const userId = await requireUserId()
  if (!userId) return unauthorizedResponse()

  try {
    const approvals = await listApprovals(userId)
    return NextResponse.json({ ok: true, approvals }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return routeErrorResponse(error, 'Could not load approvals', 'Your approvals could not be loaded right now.')
  }
}

/** Creates a persistent approval request scoped strictly to the signed-in user. */
export async function POST(request: Request) {
  const userId = await requireUserId()
  if (!userId) return unauthorizedResponse()

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ ok: false, error: 'invalid_json', message: 'Send a valid JSON body.' }, { status: 400 })
  }

  const input = (body ?? {}) as Record<string, unknown>
  const title = typeof input.title === 'string' ? input.title.trim() : ''
  const whatHappens = typeof input.whatHappens === 'string' ? input.whatHappens.trim() : ''
  if (title.length < 4 || whatHappens.length < 6) {
    return NextResponse.json(
      { ok: false, error: 'invalid_approval', message: 'Provide a clear title and description of what will happen.' },
      { status: 400 },
    )
  }

  try {
    await ensureUserRecord(userId)
    const approval = await createApproval({
      userId,
      title,
      whatHappens,
      category: typeof input.category === 'string' ? (input.category as Approval['category']) : undefined,
      risk: typeof input.risk === 'string' ? (input.risk as Approval['risk']) : undefined,
      agentId: typeof input.agentId === 'string' ? (input.agentId as AgentId) : undefined,
      relatedTask: typeof input.relatedTask === 'string' ? input.relatedTask : undefined,
      details: Array.isArray(input.details)
        ? input.details.filter((item): item is string => typeof item === 'string')
        : undefined,
      ifApproved: typeof input.ifApproved === 'string' ? input.ifApproved : undefined,
      ifRejected: typeof input.ifRejected === 'string' ? input.ifRejected : undefined,
    })
    return NextResponse.json({ ok: true, approval }, { status: 201, headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return routeErrorResponse(error, 'Could not create approval', 'The approval request could not be saved.')
  }
}
