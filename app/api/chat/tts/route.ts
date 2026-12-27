import { NextResponse } from 'next/server'
import { requireUserId, unauthorizedResponse } from '@/lib/auth/session'
import { SarvamError } from '@/lib/sarvam/client'
import { sanitizeSarvamSpeaker, synthesizeWithSarvam } from '@/lib/sarvam/voice'
import { checkRateLimit, rateLimitExceededResponse } from '@/lib/security/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const MAX_TTS_INPUT_CHARS = 12_000

/** Converts assistant text into speech using Sarvam AI (`bulbul:v3`). */
export async function POST(request: Request) {
  const userId = await requireUserId()
  if (!userId) return unauthorizedResponse()

  const limit = await checkRateLimit({ bucket: 'chat_tts', userId, limit: 40, windowSec: 60 })
  if (!limit.allowed) return rateLimitExceededResponse(limit, 'voice synthesis')

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json(
      { ok: false, error: 'invalid_json', message: 'Send a JSON body with text to speak.' },
      { status: 400 },
    )
  }

  const { text: rawText, languageCode: rawLang, speaker: rawSpeaker } = (body ?? {}) as {
    text?: unknown
    languageCode?: unknown
    speaker?: unknown
  }

  if (typeof rawText !== 'string' || !rawText.trim()) {
    return NextResponse.json(
      { ok: false, error: 'invalid_text', message: 'No text provided for speech synthesis.' },
      { status: 400 },
    )
  }
  if (rawText.length > MAX_TTS_INPUT_CHARS) {
    return NextResponse.json(
      { ok: false, error: 'text_too_long', message: `Keep speech synthesis requests under ${MAX_TTS_INPUT_CHARS} characters.` },
      { status: 400 },
    )
  }

  const languageCode = typeof rawLang === 'string' && rawLang.trim() ? rawLang.trim() : undefined
  const speaker = sanitizeSarvamSpeaker(rawSpeaker)

  try {
    const audio = await synthesizeWithSarvam({ text: rawText, languageCode, speaker })
    return NextResponse.json({ ok: true, ...audio }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    if (error instanceof SarvamError) {
      console.error(`[chat/tts] Sarvam TTS error (${error.code}, http=${error.upstreamStatus ?? error.httpStatus}): ${error.message}`)
      return NextResponse.json(
        { ok: false, error: error.code, message: error.message },
        { status: error.httpStatus, headers: { 'Cache-Control': 'no-store' } },
      )
    }
    console.error('[chat/tts] Unexpected error:', error instanceof Error ? error.message : error)
    return NextResponse.json(
      { ok: false, error: 'tts_failed', message: 'Could not generate speech right now.' },
      { status: 502, headers: { 'Cache-Control': 'no-store' } },
    )
  }
}
