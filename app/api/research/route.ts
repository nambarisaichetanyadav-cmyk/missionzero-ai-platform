import { NextResponse } from 'next/server'
import { requireUserId, unauthorizedResponse } from '@/lib/auth/session'
import { runWebResearch } from '@/lib/research/service'
import { WebResearchError } from '@/lib/research/tavily'
import { checkRateLimit, rateLimitExceededResponse } from '@/lib/security/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const RESEARCH_TIMEOUT_MS = 30_000
const MAX_QUERY_CHARS = 400

const ERROR_STATUS: Record<WebResearchError['code'], number> = {
  not_configured: 503,
  timeout: 504,
  network: 502,
  unauthorized: 502,
  rate_limited: 429,
  plan_limit: 429,
  bad_request: 400,
  upstream: 502,
  invalid_response: 502,
  no_results: 200,
}

function failure(error: unknown): NextResponse {
  if (error instanceof WebResearchError) {
    return NextResponse.json(
      { ok: false, provider: 'tavily', error: error.code, message: error.message },
      { status: ERROR_STATUS[error.code], headers: { 'Cache-Control': 'no-store' } },
    )
  }
  console.error('[missionzero] /api/research failed:', error instanceof Error ? error.message : error)
  return NextResponse.json(
    { ok: false, provider: 'tavily', error: 'research_failed', message: 'The web research request failed unexpectedly.' },
    { status: 500, headers: { 'Cache-Control': 'no-store' } },
  )
}

/**
 * Runs a real Tavily web search for one research query and returns the pages it
 * actually retrieved: title, URL, publication date when reported, and extracted
 * content. The API key stays on the server. Nothing is returned unless the
 * provider returned it — failures come back as a clear JSON error.
 */
export async function POST(request: Request) {
  const userId = await requireUserId()
  if (!userId) return unauthorizedResponse()

  const limit = await checkRateLimit({ bucket: 'research', userId, limit: 25, windowSec: 60 })
  if (!limit.allowed) return rateLimitExceededResponse(limit, 'web research')

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json(
      { ok: false, error: 'invalid_json', message: 'Send a JSON body with a "query" string.' },
      { status: 400 },
    )
  }

  const { query: rawQuery, max_sources: rawMaxSources } = (body ?? {}) as { query?: unknown; max_sources?: unknown }

  if (typeof rawQuery !== 'string' || rawQuery.trim().length < 2 || rawQuery.trim().length > MAX_QUERY_CHARS) {
    return NextResponse.json(
      {
        ok: false,
        error: 'invalid_query',
        message: `The research query must be a string between 2 and ${MAX_QUERY_CHARS} characters.`,
      },
      { status: 400 },
    )
  }

  let maxSources = 6
  if (rawMaxSources !== undefined) {
    if (typeof rawMaxSources !== 'number' || !Number.isInteger(rawMaxSources) || rawMaxSources < 1 || rawMaxSources > 8) {
      return NextResponse.json(
        { ok: false, error: 'invalid_max_sources', message: 'max_sources must be an integer between 1 and 8.' },
        { status: 400 },
      )
    }
    maxSources = rawMaxSources
  }

  const query = rawQuery.trim()

  try {
    const outcome = await runWebResearch({ queries: [query], maxSources, timeoutMs: RESEARCH_TIMEOUT_MS })
    const empty = outcome.sources.length === 0
    return NextResponse.json(
      {
        ok: true,
        provider: outcome.provider,
        query,
        durationMs: outcome.durationMs,
        sources: outcome.sources.map((source) => ({
          id: source.id,
          title: source.title,
          url: source.url,
          domain: source.domain,
          published_date: source.publishedDate,
          snippet: source.snippet,
          excerpt: source.excerpt,
        })),
        message: empty ? 'Tavily returned no results for this query. No sources were invented.' : null,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    return failure(error)
  }
}
