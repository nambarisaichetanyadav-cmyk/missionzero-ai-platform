/**
 * Server-only Sarvam AI client for the Chat Completions API.
 *
 * Docs (checked against docs.sarvam.ai, Dec 2026):
 *   POST https://api.sarvam.ai/v2/chat/completions
 *   auth header: api-subscription-key
 *   model: sarvam-105b (OpenAI-compatible request/response, supports JSON Schema
 *   structured outputs via response_format)
 *
 * sarvam-105b reasons by default and those reasoning tokens count against
 * max_tokens, which made structured calls run out of budget or loop. Every
 * call here turns reasoning off (`reasoning_effort: 'none'`) and uses the
 * documented default temperature for that mode.
 */

export const SARVAM_CHAT_COMPLETIONS_URL = 'https://api.sarvam.ai/v2/chat/completions'
export const SARVAM_MODEL = 'sarvam-105b'

const TEMPERATURE = 0.6

export type SarvamErrorCode =
  | 'not_configured'
  | 'timeout'
  | 'network'
  | 'auth'
  | 'insufficient_credits'
  | 'rate_limited'
  | 'bad_request'
  | 'upstream'
  | 'truncated'
  | 'invalid_response'

export class SarvamError extends Error {
  readonly code: SarvamErrorCode
  readonly httpStatus: number
  readonly upstreamStatus?: number

  constructor(code: SarvamErrorCode, message: string, httpStatus: number, upstreamStatus?: number) {
    super(message)
    this.name = 'SarvamError'
    this.code = code
    this.httpStatus = httpStatus
    this.upstreamStatus = upstreamStatus
  }
}

/** Reads the exact, case-sensitive Vercel variable name requested for this project. */
export function readSarvamApiKey(): string | null {
  const value = process.env.Sarvamapikey
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

export function requireSarvamApiKey(): string {
  const apiKey = readSarvamApiKey()
  if (!apiKey) {
    throw new SarvamError(
      'not_configured',
      'Sarvam AI is not configured on this server. Add the Sarvamapikey environment variable in Vercel (case-sensitive) and redeploy.',
      503,
    )
  }
  return apiKey
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function upstreamDetail(payload: unknown): string {
  if (!isRecord(payload)) return ''
  const candidates: unknown[] = [
    payload.error,
    payload.detail,
    payload.message,
    isRecord(payload.error) ? payload.error.message : undefined,
  ]
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim()) {
      return candidate.replace(/\s+/g, ' ').trim().slice(0, 240)
    }
  }
  return ''
}

const RETRYABLE_SARVAM_HTTP_CODES = new Set<SarvamErrorCode>(['network', 'rate_limited', 'upstream'])

async function postCompletion(
  apiKey: string,
  body: Record<string, unknown>,
  timeoutMs: number,
): Promise<Record<string, unknown>> {
  const deadlineAt = Date.now() + timeoutMs
  let lastError: SarvamError | null = null

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const remaining = deadlineAt - Date.now()
    if (remaining < 1500) break
    try {
      return await postCompletionOnce(apiKey, body, remaining)
    } catch (error) {
      if (!(error instanceof SarvamError)) throw error
      lastError = error
      const canRetry =
        attempt === 1 &&
        RETRYABLE_SARVAM_HTTP_CODES.has(error.code) &&
        deadlineAt - Date.now() > 5000
      if (!canRetry) throw error
      console.warn(`[missionzero] Sarvam AI request failed (${error.code}); retrying once inside the step budget`)
      await new Promise((resolve) => setTimeout(resolve, 450))
    }
  }

  throw lastError ?? new SarvamError('timeout', 'Sarvam AI did not respond within the step budget.', 504)
}

async function postCompletionOnce(
  apiKey: string,
  body: Record<string, unknown>,
  timeoutMs: number,
): Promise<Record<string, unknown>> {
  let response: Response
  try {
    response = await fetch(SARVAM_CHAT_COMPLETIONS_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-subscription-key': apiKey,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
      cache: 'no-store',
    })
  } catch (error) {
    if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
      throw new SarvamError(
        'timeout',
        `Sarvam AI did not respond within ${Math.round(timeoutMs / 1000)} seconds.`,
        504,
      )
    }
    throw new SarvamError('network', 'The server could not reach the Sarvam AI API. Check network access and try again.', 502)
  }

  const rawBody = await response.text()
  let payload: unknown = null
  try {
    payload = rawBody ? JSON.parse(rawBody) : null
  } catch {
    payload = null
  }

  if (!response.ok) {
    const detail = upstreamDetail(payload)
    const suffix = detail ? ` Details: ${detail}` : ''
    if (response.status === 401 || response.status === 403) {
      throw new SarvamError(
        'auth',
        `Sarvam AI rejected the server API key (HTTP ${response.status}). Check that Sarvamapikey in Vercel is a valid Sarvam API key.${suffix}`,
        502,
        response.status,
      )
    }
    if (response.status === 402) {
      throw new SarvamError(
        'insufficient_credits',
        `Sarvam AI reports insufficient credits for this account (HTTP 402).${suffix}`,
        402,
        response.status,
      )
    }
    if (response.status === 429) {
      throw new SarvamError(
        'rate_limited',
        `Sarvam AI rate-limited the request (HTTP 429). Wait a moment and try again.${suffix}`,
        429,
        response.status,
      )
    }
    if (response.status === 400 || response.status === 422) {
      throw new SarvamError('bad_request', `Sarvam AI rejected the request (HTTP ${response.status}).${suffix}`, 502, response.status)
    }
    throw new SarvamError('upstream', `Sarvam AI returned an error (HTTP ${response.status}).${suffix}`, 502, response.status)
  }

  if (!isRecord(payload)) {
    throw new SarvamError('invalid_response', 'Sarvam AI returned an empty or unreadable response.', 502)
  }
  return payload
}

/**
 * sarvam-105b sometimes pads a finished answer with trailing whitespace until it
 * reaches max_tokens, so `finish_reason: "length"` alone does not mean the
 * answer was cut off. Callers check completeness on the actual content instead.
 */
interface AssistantOutput {
  content: string
  hitTokenLimit: boolean
}

function readAssistantOutput(payload: Record<string, unknown>): AssistantOutput {
  const choice = Array.isArray(payload.choices) ? payload.choices[0] : undefined
  const choiceRecord = isRecord(choice) ? choice : null
  const finishReason = typeof choiceRecord?.finish_reason === 'string' ? choiceRecord.finish_reason : null
  const message = choiceRecord && isRecord(choiceRecord.message) ? choiceRecord.message : null
  const content = message && typeof message.content === 'string' ? message.content : null

  if (!content || !content.trim()) {
    throw new SarvamError('invalid_response', 'Sarvam AI returned an empty response.', 502)
  }
  return { content, hitTokenLimit: finishReason === 'length' }
}

function truncatedError(): SarvamError {
  return new SarvamError(
    'truncated',
    'Sarvam AI ran out of output tokens before it finished. Try a shorter or simpler instruction.',
    502,
  )
}

/** A plain-text file that stops mid-sentence was really cut off; one that ends a
 * sentence, a list item, a table row or a heading was finished before padding. */
function looksComplete(text: string): boolean {
  return /[.!?)\]"'*_|`>~:\d]$/.test(text) || text.slice(-80).includes('\n')
}

/** Drops a half-written final sentence or line so a cut-off file stays readable. */
function trimToCompleteBoundary(text: string): string {
  const lineBreak = text.lastIndexOf('\n')
  const sentence = text.match(/^[\s\S]*[.!?](?=\s|$)/)
  const boundaries = [lineBreak, sentence ? sentence[0].length - 1 : -1].filter((index) => index > 0)
  if (boundaries.length === 0) return ''
  return text.slice(0, Math.max(...boundaries) + 1).trimEnd()
}

function stripCodeFences(content: string): string {
  const trimmed = content.trim()
  const fenced = trimmed.match(/^```[A-Za-z0-9_-]*[ \t]*\r?\n([\s\S]*?)\r?\n?```$/)
  return (fenced ? fenced[1] : trimmed).trim()
}

function parseJsonObject(content: string): unknown {
  const candidate = stripCodeFences(content)
  const start = candidate.indexOf('{')
  const end = candidate.lastIndexOf('}')
  if (start === -1 || end === -1 || end <= start) {
    throw new SarvamError('invalid_response', 'Sarvam AI returned a response that was not valid JSON.', 502)
  }
  try {
    const parsed: unknown = JSON.parse(candidate.slice(start, end + 1))
    if (!isRecord(parsed)) throw new Error('not_an_object')
    return parsed
  } catch {
    throw new SarvamError('invalid_response', 'Sarvam AI returned a response that was not valid JSON.', 502)
  }
}

export interface StructuredCompletionRequest {
  schemaName: string
  schema: Record<string, unknown>
  system: string
  user: string
  maxTokens: number
  timeoutMs: number
}

export async function createStructuredCompletion(
  request: StructuredCompletionRequest,
): Promise<{ data: unknown; requestId: string | null }> {
  const apiKey = requireSarvamApiKey()

  const payload = await postCompletion(
    apiKey,
    {
      model: SARVAM_MODEL,
      messages: [
        { role: 'system', content: request.system },
        { role: 'user', content: request.user },
      ],
      temperature: TEMPERATURE,
      max_tokens: request.maxTokens,
      reasoning_effort: 'none',
      response_format: {
        type: 'json_schema',
        json_schema: {
          name: request.schemaName,
          strict: true,
          schema: request.schema,
        },
      },
    },
    request.timeoutMs,
  )

  const output = readAssistantOutput(payload)
  let data: unknown
  try {
    data = parseJsonObject(output.content)
  } catch (error) {
    if (output.hitTokenLimit) throw truncatedError()
    throw error
  }

  return {
    data,
    requestId: typeof payload.id === 'string' ? payload.id : null,
  }
}

export interface TextCompletionRequest {
  system: string
  user: string
  maxTokens: number
  timeoutMs: number
}

/**
 * Plain-text completion used to write a deliverable's file body. A JSON schema
 * wrapper made the model emit empty `content` strings or runaway JSON, so file
 * bodies are generated as plain text and saved verbatim.
 */
export async function createTextCompletion(
  request: TextCompletionRequest,
): Promise<{ text: string; requestId: string | null }> {
  const apiKey = requireSarvamApiKey()

  const payload = await postCompletion(
    apiKey,
    {
      model: SARVAM_MODEL,
      messages: [
        { role: 'system', content: request.system },
        { role: 'user', content: request.user },
      ],
      temperature: TEMPERATURE,
      max_tokens: request.maxTokens,
      reasoning_effort: 'none',
    },
    request.timeoutMs,
  )

  const output = readAssistantOutput(payload)
  const text = stripCodeFences(output.content)
  if (!text) {
    throw new SarvamError('invalid_response', 'Sarvam AI returned an empty response.', 502)
  }
  let completeText = text
  if (output.hitTokenLimit && !looksComplete(text)) {
    const salvaged = trimToCompleteBoundary(text)
    if (salvaged.length < 120) throw truncatedError()
    completeText = salvaged
  }
  return {
    text: completeText,
    requestId: typeof payload.id === 'string' ? payload.id : null,
  }
}

export interface ChatTurn {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface ChatCompletionRequest {
  messages: ChatTurn[]
  maxTokens?: number
  timeoutMs?: number
  temperature?: number
}

/**
 * Multi-turn conversational completion for MissionZero Chat powered by Sarvam AI.
 * Keeps the server API key strictly on the server and returns the assistant reply.
 */
export async function createChatCompletion(
  request: ChatCompletionRequest,
): Promise<{ text: string; model: string; requestId: string | null }> {
  const apiKey = requireSarvamApiKey()

  const payload = await postCompletion(
    apiKey,
    {
      model: SARVAM_MODEL,
      messages: request.messages,
      temperature: request.temperature ?? TEMPERATURE,
      max_tokens: request.maxTokens ?? 2048,
      reasoning_effort: 'none',
    },
    request.timeoutMs ?? 45_000,
  )

  const output = readAssistantOutput(payload)
  const text = output.content.trim()
  if (!text) {
    throw new SarvamError('invalid_response', 'Sarvam AI returned an empty response.', 502)
  }
  return {
    text,
    model: SARVAM_MODEL,
    requestId: typeof payload.id === 'string' ? payload.id : null,
  }
}
