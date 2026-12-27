import type { ResearchQuery, ResearchSource } from '@/lib/agents/types'
import { isWebResearchConfigured, searchTavily, WebResearchError, type TavilyResult } from './tavily'

const DEFAULT_MAX_SOURCES = 6
const HARD_MAX_SOURCES = 8
const MAX_QUERIES = 4
const MAX_SNIPPET_CHARS = 320
const MAX_EXCERPT_CHARS = 1000
const QUERY_ATTEMPTS = 2
const RETRYABLE: ReadonlySet<string> = new Set(['timeout', 'network', 'upstream'])

export interface WebResearchOutcome {
  provider: 'tavily'
  sources: ResearchSource[]
  queries: ResearchQuery[]
  durationMs: number
}

export type WebResearchProgress =
  | { type: 'search_started'; queries: string[] }
  | { type: 'query_finished'; query: string; sourceCount: number; failure: string | null }
  | { type: 'sources_ready'; sources: ResearchSource[] }

type ProgressHandler = (update: WebResearchProgress) => void | Promise<void>

export interface WebResearchInput {
  queries: string[]
  maxSources?: number
  timeoutMs: number
  onProgress?: ProgressHandler
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(value)))
}

function normalizeQueries(raw: string[]): string[] {
  const seen = new Set<string>()
  const queries: string[] = []
  for (const item of raw) {
    if (typeof item !== 'string') continue
    const query = item.replace(/\s+/g, ' ').trim().slice(0, 300)
    if (query.length < 2) continue
    const key = query.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    queries.push(query)
    if (queries.length >= MAX_QUERIES) break
  }
  return queries
}

/** Dedupe key: the same page found by two queries counts once. */
function urlKey(value: string): string {
  try {
    const url = new URL(value)
    const host = url.hostname.toLowerCase().replace(/^www\./, '')
    const path = url.pathname.replace(/\/+$/, '')
    return `${host}${path}`.toLowerCase()
  } catch {
    return value.trim().toLowerCase()
  }
}

function domainOf(value: string): string | null {
  try {
    return new URL(value).hostname.toLowerCase().replace(/^www\./, '')
  } catch {
    return null
  }
}

function truncateAtWord(text: string, max: number): string {
  if (text.length <= max) return text
  const cut = text.slice(0, max)
  const lastSpace = cut.lastIndexOf(' ')
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`
}

function collapse(value: string): string {
  return value.replace(/[ \t\u00a0]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim()
}

function snippetOf(result: TavilyResult): string {
  const text = collapse(result.content || result.rawContent)
  return truncateAtWord(text, MAX_SNIPPET_CHARS)
}

function excerptOf(result: TavilyResult): string {
  const text = collapse(result.rawContent || result.content)
  return truncateAtWord(text, MAX_EXCERPT_CHARS)
}

async function notify(handler: ProgressHandler | undefined, update: WebResearchProgress): Promise<void> {
  if (!handler) return
  try {
    await handler(update)
  } catch (error) {
    console.warn('[missionzero] Research progress handler failed:', error instanceof Error ? error.message : error)
  }
}

async function searchWithRetry(query: string, deadlineAt: number, maxResults: number): Promise<TavilyResult[]> {
  let lastError: unknown = null
  for (let attempt = 1; attempt <= QUERY_ATTEMPTS; attempt += 1) {
    const remaining = deadlineAt - Date.now()
    if (remaining < 1500) break
    try {
      return await searchTavily({ query, maxResults, timeoutMs: Math.min(remaining, 20_000) })
    } catch (error) {
      lastError = error
      const retryable = error instanceof WebResearchError && RETRYABLE.has(error.code)
      if (!retryable || attempt === QUERY_ATTEMPTS) throw error
      await new Promise((resolve) => setTimeout(resolve, 500))
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new WebResearchError('timeout', 'Tavily did not answer before the research time budget ran out.')
}

/**
 * Runs every query against Tavily, merges the results into one de-duplicated
 * list and returns only sources the provider actually returned. Throws a
 * WebResearchError when the provider is unavailable or every query failed, so
 * callers can stop instead of inventing research.
 */
export async function runWebResearch(input: WebResearchInput): Promise<WebResearchOutcome> {
  const startedAt = Date.now()
  const queries = normalizeQueries(input.queries)
  if (queries.length === 0) {
    throw new WebResearchError('bad_request', 'A research query is required.')
  }
  if (!isWebResearchConfigured()) {
    throw new WebResearchError(
      'not_configured',
      'Web research is not configured on this server. Add TAVILY_API_KEY to the server environment and redeploy — no research was performed and no sources were invented.',
    )
  }

  const maxSources = clamp(input.maxSources ?? DEFAULT_MAX_SOURCES, 1, HARD_MAX_SOURCES)
  const deadlineAt = startedAt + Math.max(4000, input.timeoutMs)
  await notify(input.onProgress, { type: 'search_started', queries })

  const settled = await Promise.all(
    queries.map(async (query) => {
      try {
        const results = await searchWithRetry(query, deadlineAt, Math.min(6, maxSources + 2))
        await notify(input.onProgress, { type: 'query_finished', query, sourceCount: results.length, failure: null })
        return { query, results, failure: null, error: null as WebResearchError | null }
      } catch (error) {
        const failure =
          error instanceof WebResearchError ? error : new WebResearchError('upstream', 'The Tavily search failed.')
        console.error(`[missionzero] Tavily search failed for "${query}" (${failure.code}): ${failure.message}`)
        await notify(input.onProgress, { type: 'query_finished', query, sourceCount: 0, failure: failure.message })
        return { query, results: [] as TavilyResult[], failure: failure.message, error: failure }
      }
    }),
  )

  const failed = settled.filter((entry) => entry.error !== null)
  if (failed.length === settled.length) {
    throw failed[0].error ?? new WebResearchError('upstream', 'Every Tavily search failed.')
  }

  const byUrl = new Map<string, { result: TavilyResult; query: string; score: number }>()
  for (const entry of settled) {
    for (const result of entry.results) {
      const key = urlKey(result.url)
      const score = result.score ?? 0
      const existing = byUrl.get(key)
      if (!existing) {
        byUrl.set(key, { result, query: entry.query, score })
      } else if (score > existing.score) {
        byUrl.set(key, { result, query: entry.query, score })
      }
    }
  }

  const sources: ResearchSource[] = Array.from(byUrl.values())
    .sort((a, b) => b.score - a.score || a.result.url.localeCompare(b.result.url))
    .slice(0, maxSources)
    .map((item, index) => ({
      id: `s${index + 1}`,
      title: item.result.title,
      url: item.result.url,
      domain: domainOf(item.result.url),
      publishedDate: item.result.publishedDate,
      snippet: snippetOf(item.result),
      excerpt: excerptOf(item.result),
      query: item.query,
    }))

  if (sources.length > 0) await notify(input.onProgress, { type: 'sources_ready', sources })

  return {
    provider: 'tavily',
    sources,
    queries: settled.map((entry) => ({
      query: entry.query,
      sourceCount: entry.results.length,
      failure: entry.failure,
    })),
    durationMs: Date.now() - startedAt,
  }
}
