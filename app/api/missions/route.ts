import { after, NextResponse } from 'next/server'
import { executeMissionRun } from '@/lib/agent-runtime/orchestrator'
import { createRun, failRunIfActive, listRuns } from '@/lib/agent-runtime/store'
import { routeErrorResponse } from '@/lib/api/route-errors'
import { ensureUserRecord, requireUserId, unauthorizedResponse } from '@/lib/auth/session'
import { SUPPORTED_LANGUAGES } from '@/lib/integrations/demo-planner'
import { checkRateLimit, rateLimitExceededResponse } from '@/lib/security/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
// A run can include a plan, research, up to three creations, verification and
// two revision rounds. The orchestrator enforces a 240s budget inside this cap.
export const maxDuration = 300

const ALLOWED_LANGUAGES = new Set<string>(SUPPORTED_LANGUAGES.map((item) => item.code))

/** Lists saved executions for the authenticated user, newest first. */
export async function GET() {
  const userId = await requireUserId()
  if (!userId) return unauthorizedResponse()

  try {
    const runs = await listRuns(userId)
    return NextResponse.json({ ok: true, runs }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return routeErrorResponse(error, 'Could not list mission runs', 'Execution history could not be loaded right now.')
  }
}

/**
 * Creates a persisted run scoped to the authenticated user and returns its id.
 * The multi-agent orchestrator then executes in the background via `after()`,
 * receiving the verified `userId` directly (never reading request auth inside
 * the background callback).
 */
export async function POST(request: Request) {
  const userId = await requireUserId()
  if (!userId) return unauthorizedResponse()

  const limit = await checkRateLimit({ bucket: 'missions', userId, limit: 12, windowSec: 60 })
  if (!limit.allowed) return rateLimitExceededResponse(limit, 'mission execution')

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ ok: false, error: 'invalid_json', message: 'Send a JSON body with a prompt.' }, { status: 400 })
  }

  const { prompt: rawPrompt, language: rawLanguage } = (body ?? {}) as { prompt?: unknown; language?: unknown }

  if (typeof rawPrompt !== 'string' || rawPrompt.trim().length < 8 || rawPrompt.length > 2000) {
    return NextResponse.json(
      { ok: false, error: 'invalid_prompt', message: 'The prompt must be a string between 8 and 2000 characters.' },
      { status: 400 },
    )
  }

  let language = 'auto'
  if (rawLanguage !== undefined) {
    if (typeof rawLanguage !== 'string' || !ALLOWED_LANGUAGES.has(rawLanguage)) {
      return NextResponse.json(
        { ok: false, error: 'unsupported_language', message: 'That input language is not supported.' },
        { status: 400 },
      )
    }
    language = rawLanguage
  }

  let runId: string
  try {
    await ensureUserRecord(userId)
    runId = await createRun({ userId, prompt: rawPrompt.trim(), language })
  } catch (error) {
    return routeErrorResponse(error, 'Could not create mission run', 'The run could not be saved to execution history. Please try again.')
  }

  after(async () => {
    try {
      await executeMissionRun(runId, userId)
    } catch (error) {
      console.error('[missionzero] Orchestrator crashed outside its own error handling:', error instanceof Error ? error.message : error)
      await failRunIfActive(runId, userId, 'internal_error', 'The run stopped unexpectedly before finishing. Send the instruction again.')
    }
  })

  return NextResponse.json({ ok: true, runId }, { status: 201 })
}
