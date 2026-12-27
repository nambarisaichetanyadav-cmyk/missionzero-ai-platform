import { NextResponse } from 'next/server'
import { routeErrorResponse } from '@/lib/api/route-errors'
import { ensureUserRecord, requireUserId, unauthorizedResponse } from '@/lib/auth/session'
import {
  appendChatMessage,
  CHAT_ID_PATTERN,
  createChatThread,
  deriveThreadTitle,
  listChatThreads,
  loadChatThread,
} from '@/lib/chat/store'
import { runWebResearch } from '@/lib/research/service'
import { isWebResearchConfigured } from '@/lib/research/tavily'
import {
  createChatCompletion,
  readSarvamApiKey,
  SarvamError,
  type ChatTurn,
} from '@/lib/sarvam/client'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const MAX_MESSAGE_CHARS = 4000
const MAX_HISTORY_TURNS = 20

export interface ChatWebSource {
  title: string
  url: string
  domain: string | null
  publishedDate: string | null
}

function buildSystemPrompt(todayLabel: string, webContext: string | null): string {
  const base = `You are MissionZero Chat, a helpful, clear, and concise conversational AI assistant powered by Sarvam AI.
Today's date is ${todayLabel} (UTC).
- Answer directly and accurately like a modern AI assistant.
- Format responses cleanly with Markdown (headings, bullet points, numbered steps, bold key terms, and fenced code blocks when helpful).
- Fluently understand and reply in the user's language (English, Hindi, Telugu, Tamil, Kannada, Malayalam, Bengali, Marathi, Gujarati, Punjabi, Odia, or mixed).
- When LIVE WEB SEARCH RESULTS are provided below, treat them as your authoritative, up-to-date source of truth — override any older memory from training data (especially for dates, releases, delays, news, prices, versions, or current status). Cite the relevant source titles naturally.
- If NO live web results are provided and the user asks about a mutable real-time fact after early 2025, explicitly warn that your answer may be outdated and suggest turning on Web Search.`

  if (!webContext) return base
  return `${base}\n\n---\nLIVE WEB SEARCH RESULTS (retrieved today, ${todayLabel}):\n${webContext}`
}

const TIME_SENSITIVE_PATTERN =
  /\b(latest|today|yesterday|tomorrow|now|current|currently|recent|recently|news|update|updates|updated|release|released|releasing|launch|launched|date|when is|when does|when did|when will|delay|delayed|announced|official|price|cost|weather|score|winner|won|standings|stock|crypto|election|president|ceo|version|2025|2026|2027|gta\s*(6|vi)|iphone|android|next\.js|react|status)\b/i

function shouldSearchWeb(message: string, mode: 'auto' | 'on' | 'off'): boolean {
  if (mode === 'off') return false
  if (mode === 'on') return true
  return TIME_SENSITIVE_PATTERN.test(message)
}

/**
 * Ensures message history strictly alternates user/assistant and never starts
 * with an assistant message, preventing 400 errors after failed retries.
 */
function normalizeHistory(history: ChatTurn[], latestUserMessage: string): ChatTurn[] {
  const combined: ChatTurn[] = [...history, { role: 'user', content: latestUserMessage }]
  const normalized: ChatTurn[] = []

  for (const turn of combined) {
    if (turn.role !== 'user' && turn.role !== 'assistant') continue
    if (normalized.length === 0 && turn.role === 'assistant') continue
    const prev = normalized[normalized.length - 1]
    if (prev && prev.role === turn.role) {
      normalized[normalized.length - 1] = turn
    } else {
      normalized.push(turn)
    }
  }
  return normalized
}

/** Lists the signed-in user's private MissionZero Chat threads, newest first. */
export async function GET() {
  const userId = await requireUserId()
  if (!userId) return unauthorizedResponse()

  try {
    const threads = await listChatThreads(userId)
    return NextResponse.json({ ok: true, threads }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return routeErrorResponse(error, 'Could not list chat threads', 'Your chat history could not be loaded right now.')
  }
}

/** Sends a message to Sarvam AI (with live Tavily web grounding) inside a private chat thread. */
export async function POST(request: Request) {
  const userId = await requireUserId()
  if (!userId) return unauthorizedResponse()

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json(
      { ok: false, error: 'invalid_json', message: 'Send a JSON body with a message.' },
      { status: 400 },
    )
  }

  const {
    threadId: rawThreadId,
    message: rawMessage,
    webSearch: rawWebSearch,
  } = (body ?? {}) as {
    threadId?: unknown
    message?: unknown
    webSearch?: unknown
  }

  if (typeof rawMessage !== 'string' || !rawMessage.trim()) {
    return NextResponse.json(
      { ok: false, error: 'invalid_message', message: 'Enter a message before sending.' },
      { status: 400 },
    )
  }
  const message = rawMessage.trim()
  if (message.length > MAX_MESSAGE_CHARS) {
    return NextResponse.json(
      { ok: false, error: 'message_too_long', message: `Keep each message under ${MAX_MESSAGE_CHARS} characters.` },
      { status: 400 },
    )
  }

  const webSearchMode: 'auto' | 'on' | 'off' =
    rawWebSearch === 'on' || rawWebSearch === 'off' ? rawWebSearch : 'auto'

  if (!readSarvamApiKey()) {
    console.error('[chat] Sarvamapikey is missing in this server environment.')
    return NextResponse.json(
      {
        ok: false,
        error: 'not_configured',
        message: 'Sarvam AI is not configured on this server. Add the Sarvamapikey environment variable in Vercel (case-sensitive) and redeploy.',
      },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    )
  }

  try {
    await ensureUserRecord(userId)
  } catch (error) {
    return routeErrorResponse(error, 'Could not sync user record', 'Unable to start chat right now. Please try again.')
  }

  let threadId: string | null = null
  let existingMessages: ChatTurn[] = []
  let isFirstMessage = false

  try {
    if (typeof rawThreadId === 'string' && rawThreadId.length > 0) {
      if (!CHAT_ID_PATTERN.test(rawThreadId)) {
        return NextResponse.json({ ok: false, error: 'not_found', message: 'Chat not found.' }, { status: 404 })
      }
      const existing = await loadChatThread(rawThreadId, userId)
      if (!existing) {
        return NextResponse.json({ ok: false, error: 'not_found', message: 'Chat not found.' }, { status: 404 })
      }
      threadId = existing.id
      isFirstMessage = existing.messages.length === 0
      existingMessages = existing.messages.slice(-MAX_HISTORY_TURNS).map((m) => ({
        role: m.role,
        content: m.content,
      }))
    }
  } catch (error) {
    return routeErrorResponse(error, 'Could not prepare chat thread', 'Could not open this conversation right now.')
  }

  const todayLabel = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  })

  // Optional live Tavily web grounding for up-to-date answers.
  let webSources: ChatWebSource[] = []
  let webContext: string | null = null
  if (shouldSearchWeb(message, webSearchMode) && isWebResearchConfigured()) {
    try {
      const outcome = await runWebResearch({
        queries: [message.slice(0, 260)],
        maxSources: 5,
        timeoutMs: 12_000,
      })
      if (outcome.sources.length > 0) {
        webSources = outcome.sources
          .filter((s): s is typeof s & { url: string } => typeof s.url === 'string' && s.url.length > 0)
          .map((s) => ({
            title: s.title,
            url: s.url,
            domain: s.domain,
            publishedDate: s.publishedDate,
          }))
        webContext = outcome.sources
          .map(
            (s, i) =>
              `[${i + 1}] ${s.title}${s.domain ? ` (${s.domain})` : ''}${s.publishedDate ? ` · ${s.publishedDate}` : ''}\nURL: ${s.url}\n${s.excerpt || s.snippet}`,
          )
          .join('\n\n')
      }
    } catch (error) {
      console.warn('[chat] Live Tavily web search failed; continuing without grounding:', error instanceof Error ? error.message : error)
    }
  }

  const turns: ChatTurn[] = [
    { role: 'system', content: buildSystemPrompt(todayLabel, webContext) },
    ...normalizeHistory(existingMessages, message),
  ]

  let completion
  try {
    completion = await createChatCompletion({ messages: turns, maxTokens: 2048, timeoutMs: 42_000 })
  } catch (error) {
    if (error instanceof SarvamError) {
      console.error(`[chat] Sarvam error (${error.code}, http=${error.httpStatus}, upstream=${error.upstreamStatus ?? 'n/a'}): ${error.message}`)
      return NextResponse.json(
        { ok: false, error: error.code, message: error.message },
        { status: error.httpStatus, headers: { 'Cache-Control': 'no-store' } },
      )
    }
    console.error('[chat] Unexpected Sarvam error:', error instanceof Error ? error.message : error)
    return NextResponse.json(
      { ok: false, error: 'chat_failed', message: 'Sarvam AI could not answer right now. Please try again.' },
      { status: 502, headers: { 'Cache-Control': 'no-store' } },
    )
  }

  try {
    if (!threadId) {
      const created = await createChatThread(userId, deriveThreadTitle(message))
      threadId = created.id
      isFirstMessage = true
    }
    const userMessage = await appendChatMessage({
      threadId,
      userId,
      role: 'user',
      content: message,
      updateTitle: isFirstMessage ? deriveThreadTitle(message) : undefined,
    })
    const assistantMessage = await appendChatMessage({
      threadId,
      userId,
      role: 'assistant',
      content: completion.text,
      model: completion.model,
    })
    const thread = await loadChatThread(threadId, userId)
    return NextResponse.json(
      { ok: true, persisted: true, threadId, thread, userMessage, assistantMessage, sources: webSources },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    const record = (error && typeof error === 'object' ? error : {}) as {
      code?: unknown
      cause?: { code?: unknown; message?: unknown }
    }
    const pgCode =
      typeof record.code === 'string'
        ? record.code
        : typeof record.cause?.code === 'string'
          ? record.cause.code
          : 'db_error'
    const pgDetail =
      typeof record.cause?.message === 'string'
        ? record.cause.message
        : error instanceof Error
          ? error.message
          : String(error)
    console.error(`[chat] Could not save chat turn (${pgCode}): ${pgDetail}`)

    const now = new Date().toISOString()
    const fallbackThreadId = threadId ?? `unsaved_${Date.now()}`
    const userMessage = {
      id: `msg_u_${Date.now()}`,
      threadId: fallbackThreadId,
      role: 'user' as const,
      content: message,
      model: null,
      createdAt: now,
    }
    const assistantMessage = {
      id: `msg_a_${Date.now() + 1}`,
      threadId: fallbackThreadId,
      role: 'assistant' as const,
      content: completion.text,
      model: completion.model,
      createdAt: new Date(Date.now() + 1).toISOString(),
    }
    return NextResponse.json(
      {
        ok: true,
        persisted: false,
        saveWarning: `Reply received from Sarvam AI, but chat history could not be saved (code: ${pgCode}).`,
        threadId: threadId ?? undefined,
        userMessage,
        assistantMessage,
        sources: webSources,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  }
}
