import { NextResponse } from 'next/server'
import { requireUserId, unauthorizedResponse } from '@/lib/auth/session'
import { SarvamError } from '@/lib/sarvam/client'
import { transcribeWithSarvam } from '@/lib/sarvam/voice'
import { checkRateLimit, rateLimitExceededResponse } from '@/lib/security/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const MAX_AUDIO_BYTES = 10 * 1024 * 1024 // 10 MB

/** Transcribes a recorded voice clip using Sarvam AI (`saaras:v4`). */
export async function POST(request: Request) {
  const userId = await requireUserId()
  if (!userId) return unauthorizedResponse()

  const limit = await checkRateLimit({ bucket: 'chat_stt', userId, limit: 20, windowSec: 60 })
  if (!limit.allowed) return rateLimitExceededResponse(limit, 'voice transcription')

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return NextResponse.json(
      { ok: false, error: 'invalid_form', message: 'Send recorded audio as multipart form data.' },
      { status: 400 },
    )
  }

  const file = form.get('file')
  if (!(file instanceof Blob) || file.size === 0) {
    return NextResponse.json(
      { ok: false, error: 'missing_audio', message: 'No audio recording was received.' },
      { status: 400 },
    )
  }
  if (file.size > MAX_AUDIO_BYTES) {
    return NextResponse.json(
      { ok: false, error: 'audio_too_large', message: 'Keep voice recordings under 10 MB.' },
      { status: 400 },
    )
  }

  const fileName = 'name' in file && typeof file.name === 'string' ? file.name : 'voice.webm'
  const rawLang = form.get('languageCode')
  const languageCode = typeof rawLang === 'string' && rawLang.trim() ? rawLang.trim() : undefined

  try {
    const result = await transcribeWithSarvam({ audioBlob: file, fileName, languageCode })
    return NextResponse.json({ ok: true, ...result }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    if (error instanceof SarvamError) {
      console.error(`[chat/stt] Sarvam STT error (${error.code}, http=${error.upstreamStatus ?? error.httpStatus}): ${error.message}`)
      return NextResponse.json(
        { ok: false, error: error.code, message: error.message },
        { status: error.httpStatus, headers: { 'Cache-Control': 'no-store' } },
      )
    }
    console.error('[chat/stt] Unexpected error:', error instanceof Error ? error.message : error)
    return NextResponse.json(
      { ok: false, error: 'stt_failed', message: 'Could not transcribe audio right now.' },
      { status: 502, headers: { 'Cache-Control': 'no-store' } },
    )
  }
}
