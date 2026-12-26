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
import { createChatCompletion, SarvamError, type ChatTurn } from '@/lib/sarvam/client'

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

  try {
    await ensureUserRecord(userId)
  } catch (error) {
    return routeErrorResponse(error, 'Could not sync user record', 'Unable to start chat right now. Please try again.')
  }

  let threadId: string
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
    } else {
      const created = await createChatThread(userId, deriveThreadTitle(message))
      threadId = created.id
      isFirstMessage = true
    }
  } catch (error) {
    return routeErrorResponse(error, 'Could not prepare chat thread', 'Could not open this conversation right now.')
  }

  let userMessage
  try {
    userMessage = await appendChatMessage({
      threadId,
      userId,
      role: 'user',
      content: message,
      updateTitle: isFirstMessage ? deriveThreadTitle(message) : undefined,
    })
  } catch (error) {
    return routeErrorResponse(error, 'Could not save user message', 'Your message could not be saved. Please try again.')
  }

  const turns: ChatTurn[] = [
    { role: 'system', content: SYSTEM_PROMPT },
    ...existingMessages,
    { role: 'user', content: message },
  ]

  let completion
  try {
    completion = await createChatCompletion({ messages: turns, maxTokens: 2048, timeoutMs: 45_000 })
  } catch (error) {
    if (error instanceof SarvamError) {
      return NextResponse.json(
        { ok: false, error: error.code, message: error.message, threadId, userMessage },
        { status: error.httpStatus, headers: { 'Cache-Control': 'no-store' } },
      )
    }
    console.error('[chat] Unexpected Sarvam error:', error instanceof Error ? error.message : error)
    return NextResponse.json(
      {
        ok: false,
        error: 'chat_failed',
        message: 'Sarvam AI could not answer right now. Please try again.',
        threadId,
        userMessage,
      },
      { status: 502, headers: { 'Cache-Control': 'no-store' } },
    )
  }

  try {
    const assistantMessage = await appendChatMessage({
      threadId,
      userId,
      role: 'assistant',
      content: completion.text,
      model: completion.model,
    })
    const thread = await loadChatThread(threadId, userId)
    return NextResponse.json(
      { ok: true, threadId, thread, userMessage, assistantMessage },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    return routeErrorResponse(error, 'Could not save assistant reply', 'Sarvam replied, but the message could not be saved.')
  }
}
