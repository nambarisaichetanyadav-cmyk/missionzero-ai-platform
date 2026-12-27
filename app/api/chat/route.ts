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

const SYSTEM_PROMPT = `You are MissionZero Chat, a helpful, clear, and concise conversational AI assistant powered by Sarvam AI.
- Answer directly and accurately like a modern AI assistant.
- Format responses cleanly with Markdown (headings, bullet points, numbered steps, bold key terms, and fenced code blocks when helpful).
- Fluently understand and reply in the user's language (English, Hindi, Telugu, Tamil, Kannada, Malayalam, Bengali, Marathi, Gujarati, Punjabi, Odia, or mixed).
- Never claim to have sent emails, modified external apps, or browsed the live web in this chat unless the user pastes the content here.`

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
      // Replace consecutive same-role message on retry so roles always alternate.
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

/** Sends a message to Sarvam AI inside a new or existing private chat thread. */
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

  const { threadId: rawThreadId, message: rawMessage } = (body ?? {}) as {
    threadId?: unknown
    message?: unknown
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

  // Fail fast before writing anything to the database if Sarvam is not configured.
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

  const turns: ChatTurn[] = [
    { role: 'system', content: SYSTEM_PROMPT },
    ...normalizeHistory(existingMessages, message),
  ]

  // Call Sarvam AI before persisting so failed calls never leave orphan empty chats
  // or consecutive user turns in the database.
  let completion
  try {
    completion = await createChatCompletion({ messages: turns, maxTokens: 2048, timeoutMs: 50_000 })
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
      { ok: true, persisted: true, threadId, thread, userMessage, assistantMessage },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    const record = (error && typeof error === 'object' ? error : {}) as { code?: unknown; cause?: { code?: unknown; message?: unknown }; message?: unknown }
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

    // Still return Sarvam's real reply instead of throwing it away, while clearly flagging persistence failure.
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
      },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  }
}
