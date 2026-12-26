import { NextResponse } from 'next/server'
import { requireUserId, unauthorizedResponse } from '@/lib/auth/session'
import { getIntegrationStatus } from '@/lib/integrations/config'

export const dynamic = 'force-dynamic'

/** Reports which optional backends are configured. Never returns key values. */
export async function GET() {
  const userId = await requireUserId()
  if (!userId) return unauthorizedResponse()

  return NextResponse.json(getIntegrationStatus(), { headers: { 'Cache-Control': 'no-store' } })
}
