/**
 * Server-only Tavily Search client. The API key is read from TAVILY_API_KEY on
 * the server and is sent to Tavily as a bearer token; it never reaches the
 * browser or any response body.
 *
 * Docs (POST https://api.tavily.com/search):
 *   Authorization: Bearer <TAVILY_API_KEY>
 *   body: { query, topic, search_depth, max_results, include_answer,
 *           include_raw_content, include_published_date }
 *   results[]: { title, url, content, raw_content, published_date, score }
 */

export const TAVILY_SEARCH_URL = 'https://api.tavily.com/search'

export type WebResearchErrorCode =
  | 'not_configured'
  | 'timeout'
  | 'network'
  | 'unauthorized'
  | 'rate_limited'
  | 'plan_limit'
  | 'bad_request'
  | 'upstream'
  | 'invalid_response'
  | 'no_results'

export class WebResearchError extends Error {
  readonly code: WebResearchErrorCode
  readonly provider = 'tavily'

  constructor(code: WebResearchErrorCode, message: string) {
    super(message)
    this.name = 'WebResearchError'
    this.code = code
  }
}

export function readTavilyApiKey(): string | null {
  const value = process.env.TAVILY_API_KEY
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

export function isWebResearchConfigured(): boolean {
  return readTavilyApiKey() !== null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export interface TavilyResult {
  title: string
  url: string
  content: string
  rawContent: string
  publishedDate: string | null
  score: number | null
}

function clean(value: unknown, max: number): string {
  if (typeof value !== 'string') return ''
  return value.replace(/\s+/g, ' ').trim().slice(0, max)
}

function readPublishedDate(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed) return null
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10)
  const parsed = new Date(trimmed)
  if (Number.isNaN(parsed.getTime())) return null
  // Dates far in the future are parsing noise, not real publication dates.
  if (parsed.getTime() > Date.now() + 86_400_000) return null
  return parsed.toISOString().slice(0, 10)
}

function readUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null
  try {
    const url = new URL(value.trim())
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    return url.toString()
  } catch {
    return null
  }
}

function upstreamDetail(payload: unknown): string {
  if (!isRecord(payload)) return ''
  const detail = payload.detail
  if (typeof detail === 'string') return clean(detail, 200)
  if (isRecord(detail)) {
    const inner = clean(detail.error ?? detail.message ?? detail.msg, 200)
    if (inner) return inner
  }
  if (Array.isArray(detail)) {
    const first = detail[0]
    if (isRecord(first)) {
      const message = clean(first.msg ?? first.error, 200)
      if (message) return message
    }
  }
  return clean(payload.error ?? payload.message, 200)
}

export interface TavilySearchInput {
  query: string
  maxResults: number
  timeoutMs: number
}

export async function searchTavily(input: TavilySearchInput): Promise<TavilyResult[]> {
  const apiKey = readTavilyApiKey()
  if (!apiKey) {
    throw new WebResearchError(
      'not_configured',
      'Web research is not configured on this server. Add TAVILY_API_KEY to the server environment and redeploy — no research was performed and no sources were invented.',
    )
  }

  let response: Response
  try {
    response = await fetch(TAVILY_SEARCH_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        query: input.query,
        topic: 'general',
        search_depth: 'advanced',
        max_results: input.maxResults,
        include_answer: false,
        include_raw_content: true,
        include_published_date: true,
        include_images: false,
      }),
      signal: AbortSignal.timeout(input.timeoutMs),
      cache: 'no-store',
    })
  } catch (error) {
    if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
      throw new WebResearchError(
        'timeout',
        `Tavily did not answer the search within ${Math.round(input.timeoutMs / 1000)} seconds.`,
      )
    }
    throw new WebResearchError('network', 'The server could not reach the Tavily Search API. Check network access and try again.')
  }

  const rawBody = await response.text()
  let payload: unknown = null
  try {
    payload = rawBody ? JSON.parse(rawBody) : null
  } catch {
    payload = null
  }

  if (!response.ok) {
    const suffix = upstreamDetail(payload)
    const tail = suffix ? ` Details: ${suffix}` : ''
    if (response.status === 401 || response.status === 403) {
      throw new WebResearchError(
        'unauthorized',
        `Tavily rejected the server API key (HTTP ${response.status}). Check that TAVILY_API_KEY holds a valid Tavily key.${tail}`,
      )
    }
    if (response.status === 429) {
      throw new WebResearchError('rate_limited', `Tavily rate-limited the search (HTTP 429). Wait a moment and try again.${tail}`)
    }
    if (response.status === 432 || response.status === 433) {
      throw new WebResearchError(
        'plan_limit',
        `The Tavily account has reached its usage limit (HTTP ${response.status}). Raise the limit in the Tavily dashboard or try again later.${tail}`,
      )
    }
    if (response.status === 400 || response.status === 422) {
      throw new WebResearchError('bad_request', `Tavily rejected the search query (HTTP ${response.status}).${tail}`)
    }
    throw new WebResearchError('upstream', `Tavily returned an error (HTTP ${response.status}).${tail}`)
  }

  if (!isRecord(payload) || !Array.isArray(payload.results)) {
    throw new WebResearchError('invalid_response', 'Tavily returned an unreadable search response.')
  }

  const results: TavilyResult[] = []
  for (const item of payload.results) {
    if (!isRecord(item)) continue
    const url = readUrl(item.url)
    if (!url) continue
    const content = clean(item.content, 2000)
    const title = clean(item.title, 240) || url
    results.push({
      title,
      url,
      content,
      rawContent: typeof item.raw_content === 'string' ? item.raw_content : '',
      publishedDate: readPublishedDate(item.published_date),
      score: typeof item.score === 'number' && Number.isFinite(item.score) ? item.score : null,
    })
  }
  return results
}
