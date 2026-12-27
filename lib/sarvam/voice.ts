import { requireSarvamApiKey, SarvamError } from './client'

export const SARVAM_STT_URL = 'https://api.sarvam.ai/speech-to-text'
export const SARVAM_TTS_URL = 'https://api.sarvam.ai/text-to-speech'
export const SARVAM_STT_MODEL = 'saaras:v4'
export const SARVAM_TTS_MODEL = 'bulbul:v3'
export const SARVAM_TTS_SPEAKER = 'shubh'

export const SARVAM_TTS_SPEAKERS = [
  { id: 'shubh', label: 'Shubh' },
  { id: 'priya', label: 'Priya' },
  { id: 'kavya', label: 'Kavya' },
  { id: 'aditya', label: 'Aditya' },
  { id: 'shreya', label: 'Shreya' },
  { id: 'rohan', label: 'Rohan' },
  { id: 'kavitha', label: 'Kavitha' },
  { id: 'anand', label: 'Anand' },
] as const

const ALLOWED_SPEAKER_IDS = new Set<string>(SARVAM_TTS_SPEAKERS.map((s) => s.id))

export function sanitizeSarvamSpeaker(value: unknown): string {
  if (typeof value !== 'string') return SARVAM_TTS_SPEAKER
  const normalized = value.trim().toLowerCase()
  return ALLOWED_SPEAKER_IDS.has(normalized) ? normalized : SARVAM_TTS_SPEAKER
}

const MAX_TTS_CHARS = 2400

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readDetail(payload: unknown): string {
  if (!isRecord(payload)) return ''
  for (const candidate of [
    payload.error,
    payload.detail,
    payload.message,
    isRecord(payload.error) ? payload.error.message : undefined,
  ]) {
    if (typeof candidate === 'string' && candidate.trim()) {
      return candidate.replace(/\s+/g, ' ').trim().slice(0, 220)
    }
  }
  return ''
}

/** Auto-detects the Sarvam BCP-47 language code from Unicode script ranges. */
export function detectIndicLanguageCode(text: string): string {
  if (/[\u0C00-\u0C7F]/.test(text)) return 'te-IN' // Telugu
  if (/[\u0B80-\u0BFF]/.test(text)) return 'ta-IN' // Tamil
  if (/[\u0900-\u097F]/.test(text)) return 'hi-IN' // Devanagari (Hindi / Marathi)
  if (/[\u0C80-\u0CFF]/.test(text)) return 'kn-IN' // Kannada
  if (/[\u0D00-\u0D7F]/.test(text)) return 'ml-IN' // Malayalam
  if (/[\u0980-\u09FF]/.test(text)) return 'bn-IN' // Bengali
  if (/[\u0A80-\u0AFF]/.test(text)) return 'gu-IN' // Gujarati
  if (/[\u0A00-\u0A7F]/.test(text)) return 'pa-IN' // Punjabi
  if (/[\u0B00-\u0B7F]/.test(text)) return 'od-IN' // Odia
  return 'en-IN'
}

/** Strips Markdown syntax so TTS reads cleanly without saying "asterisk" or "hash". */
export function stripMarkdownForSpeech(input: string): string {
  return input
    .replace(/```[\s\S]*?```/g, ' Code block omitted. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_~]+/g, '')
    .replace(/^\s*[-*•]\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_TTS_CHARS)
}

export async function transcribeWithSarvam(input: {
  audioBlob: Blob
  fileName: string
  languageCode?: string
  timeoutMs?: number
}): Promise<{ transcript: string; languageCode: string | null }> {
  const apiKey = requireSarvamApiKey()

  const cleanMime = (input.audioBlob.type || 'audio/wav').split(';')[0].trim().toLowerCase() || 'audio/wav'
  const normalizedBlob =
    input.audioBlob.type === cleanMime ? input.audioBlob : new Blob([input.audioBlob], { type: cleanMime })

  const form = new FormData()
  form.append('file', normalizedBlob, input.fileName || 'voice.wav')
  form.append('model', SARVAM_STT_MODEL)
  if (input.languageCode && input.languageCode !== 'unknown') {
    form.append('language_code', input.languageCode)
  }

  let response: Response
  try {
    response = await fetch(SARVAM_STT_URL, {
      method: 'POST',
      headers: { 'api-subscription-key': apiKey },
      body: form,
      signal: AbortSignal.timeout(input.timeoutMs ?? 30_000),
      cache: 'no-store',
    })
  } catch (error) {
    if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
      throw new SarvamError('timeout', 'Sarvam voice transcription timed out. Try a shorter recording.', 504)
    }
    throw new SarvamError('network', 'Could not reach Sarvam AI speech-to-text.', 502)
  }

  const raw = await response.text()
  let payload: unknown = null
  try {
    payload = raw ? JSON.parse(raw) : null
  } catch {
    payload = null
  }

  if (!response.ok) {
    const detail = readDetail(payload)
    throw new SarvamError(
      response.status === 401 || response.status === 403 ? 'auth' : 'upstream',
      `Sarvam transcription failed (HTTP ${response.status})${detail ? `: ${detail}` : '.'}`,
      response.status === 429 ? 429 : 502,
      response.status,
    )
  }

  const transcript = isRecord(payload) && typeof payload.transcript === 'string' ? payload.transcript.trim() : ''
  const languageCode = isRecord(payload) && typeof payload.language_code === 'string' ? payload.language_code : null

  if (!transcript) {
    throw new SarvamError('invalid_response', 'No speech was detected in that recording. Please try speaking again.', 422)
  }
  return { transcript, languageCode }
}

export async function synthesizeWithSarvam(input: {
  text: string
  languageCode?: string
  speaker?: string
  timeoutMs?: number
}): Promise<{ audioBase64: string; mimeType: string; languageCode: string }> {
  const apiKey = requireSarvamApiKey()
  const cleanText = stripMarkdownForSpeech(input.text)
  if (!cleanText) {
    throw new SarvamError('bad_request', 'There is no speakable text in this message.', 400)
  }

  const targetLanguage = input.languageCode || detectIndicLanguageCode(cleanText)

  const requestTts = async (includeMp3Codec: boolean) => {
    const body: Record<string, unknown> = {
      text: cleanText,
      target_language_code: targetLanguage,
      model: SARVAM_TTS_MODEL,
      speaker: sanitizeSarvamSpeaker(input.speaker),
    }
    if (includeMp3Codec) {
      // MP3 is ~8-10x smaller than uncompressed WAV for much faster playback start.
      body.output_audio_codec = 'mp3'
    }
    return fetch(SARVAM_TTS_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-subscription-key': apiKey,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(input.timeoutMs ?? 25_000),
      cache: 'no-store',
    })
  }

  let response: Response
  let usedMp3 = true
  try {
    response = await requestTts(true)
    if (response.status === 400) {
      usedMp3 = false
      response = await requestTts(false)
    }
  } catch (error) {
    if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
      throw new SarvamError('timeout', 'Sarvam voice synthesis timed out.', 504)
    }
    throw new SarvamError('network', 'Could not reach Sarvam AI text-to-speech.', 502)
  }

  const raw = await response.text()
  let payload: unknown = null
  try {
    payload = raw ? JSON.parse(raw) : null
  } catch {
    payload = null
  }

  if (!response.ok) {
    const detail = readDetail(payload)
    throw new SarvamError(
      response.status === 401 || response.status === 403 ? 'auth' : 'upstream',
      `Sarvam voice failed (HTTP ${response.status})${detail ? `: ${detail}` : '.'}`,
      response.status === 429 ? 429 : 502,
      response.status,
    )
  }

  const audios = isRecord(payload) && Array.isArray(payload.audios) ? payload.audios : []
  const first = typeof audios[0] === 'string' ? audios[0] : ''
  if (!first) {
    throw new SarvamError('invalid_response', 'Sarvam AI returned no audio.', 502)
  }

  return {
    audioBase64: first,
    mimeType: usedMp3 ? 'audio/mpeg' : 'audio/wav',
    languageCode: targetLanguage,
  }
}
