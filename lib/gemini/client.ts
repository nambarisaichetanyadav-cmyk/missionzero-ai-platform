/**
 * Server-only Google Gemini API client (generateContent).
 *
 * Docs (checked against ai.google.dev, Dec 2026):
 *   POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent
 *   auth header: x-goog-api-key
 *   structured output: generationConfig.responseMimeType "application/json" plus
 *   generationConfig.responseJsonSchema (standard JSON Schema)
 *
 * The API key is read from the server-side GEMINI_API_KEY environment variable
 * and never leaves the server. Agent calls go through `lib/ai/provider.ts`,
 * where Gemini drafts each step and Sarvam AI reviews and finalises it.
 *
 * Gemini 3+ models think before answering and those thought tokens count
 * against maxOutputTokens, so every request adds thinking headroom on top of the
 * caller's token budget.
 */

export const GEMINI_API_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta'
/**
 * Gemini 3.1 Flash-Lite answers in 1-6s on this project's key, while the newest
 * 3.5-3.8 Flash tiers regularly answer 503 "high demand" or stall past the
 * step's draft budget. A lead that stalls cannot hand a draft to Sarvam, so the
 * fast tier is the default and GEMINI_MODEL can point at a heavier Flash model
 * when capacity allows.
 */
export const GEMINI_MODEL = 'gemini-3.1-flash-lite'

const THINKING_HEADROOM_TOKENS = 8000
const MAX_OUTPUT_TOKENS = 32_000

export type GeminiErrorCode =
  | 'not_configured'
  | 'timeout'
  | 'network'
  | 'auth'
  | 'quota'
  | 'rate_limited'
  | 'bad_request'
  | 'upstream'
  | 'truncated'
  | 'invalid_response'

export class GeminiError extends Error {
  readonly code: GeminiErrorCode
  readonly httpStatus: number
  readonly upstreamStatus?: number

  constructor(code: GeminiErrorCode, message: string, httpStatus: number, upstreamStatus?: number) {
    super(message)
    this.name = 'GeminiError'
    this.code = code
    this.httpStatus = httpStatus
    this.upstreamStatus = upstreamStatus
  }
}

export function readGeminiApiKey(): string | null {
  const value = process.env.GEMINI_API_KEY
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

export function requireGeminiApiKey(): string {
  const apiKey = readGeminiApiKey()
  if (!apiKey) {
    throw new GeminiError(
      'not_configured',
      'Gemini AI is not configured on this server. Add the GEMINI_API_KEY environment variable in Vercel and redeploy.',
      503,
    )
  }
  return apiKey
}

/** Defaults to the current stable Flash model; GEMINI_MODEL can override it. */
export function getGeminiModel(): string {
  const override = process.env.GEMINI_MODEL
  if (typeof override !== 'string') return GEMINI_MODEL
  const trimmed = override.trim()
  return trimmed.length > 0 ? trimmed : GEMINI_MODEL
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function cleanDetail(text: string): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, 240)
}

interface UpstreamErrorInfo {
  message: string
  status: string
  reason: string
}

function readUpstreamError(payload: unknown): UpstreamErrorInfo {
  if (!isRecord(payload)) return { message: '', status: '', reason: '' }
  const error = isRecord(payload.error) ? payload.error : null
  if (!error) {
    const message = typeof payload.message === 'string' ? cleanDetail(payload.message) : ''
    return { message, status: '', reason: '' }
  }
  const message = typeof error.message === 'string' ? cleanDetail(error.message) : ''
  const status = typeof error.status === 'string' ? error.status : ''
  let reason = ''
  if (Array.isArray(error.details)) {
    for (const detail of error.details) {
      if (!isRecord(detail)) continue
      if (typeof detail.reason === 'string') {
        reason = detail.reason
        break
      }
    }
  }
  return { message, status, reason }
}

async function requestGenerateContent(
  apiKey: string,
  model: string,
  body: Record<string, unknown>,
  timeoutMs: number,
): Promise<Record<string, unknown>> {
  let response: Response
  try {
    response = await fetch(`${GEMINI_API_BASE_URL}/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
      cache: 'no-store',
    })
  } catch (error) {
    if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
      throw new GeminiError('timeout', `Gemini AI did not respond within ${Math.round(timeoutMs / 1000)} seconds.`, 504)
    }
    throw new GeminiError('network', 'The server could not reach the Gemini API. Check network access and try again.', 502)
  }

  const rawBody = await response.text()
  let payload: unknown = null
  try {
    payload = rawBody ? JSON.parse(rawBody) : null
  } catch {
    payload = null
  }

  if (!response.ok) {
    const { message, status, reason } = readUpstreamError(payload)
    const detail = cleanDetail([reason, message].filter(Boolean).join(': '))
    const suffix = detail ? ` Details: ${detail}` : ''
    const lowerDetail = `${status} ${reason} ${message}`.toLowerCase()

    const isAuthFailure =
      response.status === 401 ||
      response.status === 403 ||
      reason === 'API_KEY_INVALID' ||
      reason === 'UNAUTHENTICATED' ||
      status === 'UNAUTHENTICATED' ||
      /api key not valid|api_key_invalid|invalid api key|api key expired/.test(lowerDetail)
    if (isAuthFailure && !/quota|billing/.test(lowerDetail)) {
      throw new GeminiError(
        'auth',
        `Gemini AI rejected the server API key (HTTP ${response.status}). Check that GEMINI_API_KEY in Vercel is a valid Google Gemini API key.${suffix}`,
        502,
        response.status,
      )
    }

    const isQuotaFailure =
      reason === 'RESOURCE_EXHAUSTED' ||
      status === 'RESOURCE_EXHAUSTED' ||
      response.status === 429 ||
      /quota|billing|rate limit/.test(lowerDetail)
    if (isQuotaFailure) {
      const looksLikeQuota = /quota|billing|exceeded your current quota/.test(lowerDetail)
      if (looksLikeQuota && response.status !== 429) {
        throw new GeminiError(
          'quota',
          `Gemini AI reports that the project quota or billing limit was reached (HTTP ${response.status}).${suffix}`,
          402,
          response.status,
        )
      }
      throw new GeminiError(
        'rate_limited',
        `Gemini AI rate-limited or quota-limited the request (HTTP ${response.status}). Wait a moment and try again.${suffix}`,
        429,
        response.status,
      )
    }

    if (response.status === 400 || response.status === 422) {
      if (reason === 'RESOURCE_EXHAUSTED' || /quota|billing/.test(lowerDetail)) {
        throw new GeminiError('quota', `Gemini AI rejected the request because of quota or billing limits.${suffix}`, 402, response.status)
      }
      throw new GeminiError('bad_request', `Gemini AI rejected the request (HTTP ${response.status}).${suffix}`, 502, response.status)
    }

    throw new GeminiError('upstream', `Gemini AI returned an error (HTTP ${response.status}).${suffix}`, 502, response.status)
  }

  if (!isRecord(payload)) {
    throw new GeminiError('invalid_response', 'Gemini AI returned an empty or unreadable response.', 502)
  }
  return payload
}

function isRetryableGeminiError(error: GeminiError): boolean {
  return error.code === 'timeout' || error.code === 'network' || error.code === 'upstream' || error.code === 'rate_limited'
}

const MIN_RETRY_BUDGET_MS = 4000

/**
 * Gemini's flash capacity occasionally stalls a request until it times out or
 * answers 503 "high demand". One retry inside the same step budget keeps the
 * Gemini draft (and the Sarvam review after it) alive: the first attempt gets
 * 55% of the budget so a stalled request leaves room for the second.
 */
async function postGenerateContent(
  apiKey: string,
  model: string,
  body: Record<string, unknown>,
  timeoutMs: number,
): Promise<Record<string, unknown>> {
  const deadlineAt = Date.now() + timeoutMs
  let lastError: GeminiError | null = null

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const remaining = deadlineAt - Date.now()
    if (remaining < 1200) break
    const attemptTimeout = attempt === 1 ? Math.max(MIN_RETRY_BUDGET_MS, Math.floor(remaining * 0.65)) : remaining
    try {
      return await requestGenerateContent(apiKey, model, body, Math.min(attemptTimeout, remaining))
    } catch (error) {
      if (!(error instanceof GeminiError)) throw error
      lastError = error
      if (attempt === 2 || !isRetryableGeminiError(error)) throw error
      console.warn(`[missionzero] Gemini AI request failed (${error.code}); retrying once inside the step budget`)
      await new Promise((resolve) => setTimeout(resolve, 350))
    }
  }

  throw lastError ?? new GeminiError('timeout', 'Gemini AI did not respond within the step budget.', 504)
}

interface CandidateOutput {
  text: string
  hitTokenLimit: boolean
  blockReason: string | null
}

const BLOCKED_FINISH_REASONS = new Set([
  'SAFETY',
  'RECITATION',
  'BLOCKLIST',
  'PROHIBITED_CONTENT',
  'SPII',
  'IMAGE_SAFETY',
  'MALFORMED_RESPONSE',
  'PUP_LIMITED_DISABLED',
])

function readCandidateOutput(payload: Record<string, unknown>): CandidateOutput {
  const feedback = isRecord(payload.promptFeedback) ? payload.promptFeedback : null
  const blockReason = feedback && typeof feedback.blockReason === 'string' ? feedback.blockReason : null
  const candidates = Array.isArray(payload.candidates) ? payload.candidates : []
  const candidate = isRecord(candidates[0]) ? candidates[0] : null
  const finishReason = candidate && typeof candidate.finishReason === 'string' ? candidate.finishReason : null
  const content = candidate && isRecord(candidate.content) ? candidate.content : null
  const parts = content && Array.isArray(content.parts) ? content.parts : []

  const texts: string[] = []
  for (const part of parts) {
    if (!isRecord(part)) continue
    // Thought summaries are not part of the answer.
    if (part.thought === true) continue
    if (typeof part.text === 'string') texts.push(part.text)
  }

  const blocked = Boolean(blockReason) || (finishReason !== null && BLOCKED_FINISH_REASONS.has(finishReason))
  return {
    text: texts.join(''),
    hitTokenLimit: finishReason === 'MAX_TOKENS' || finishReason === 'CONTINUATION',
    blockReason: blocked ? blockReason ?? finishReason : null,
  }
}

function blockedError(reason: string | null): GeminiError {
  return new GeminiError(
    'invalid_response',
    `Gemini AI blocked the request or response${reason ? ` (${reason})` : ''} instead of returning content.`,
    502,
  )
}

function truncatedError(): GeminiError {
  return new GeminiError(
    'truncated',
    'Gemini AI ran out of output tokens before it finished. Try a shorter or simpler instruction.',
    502,
  )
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
    throw new GeminiError('invalid_response', 'Gemini AI returned a response that was not valid JSON.', 502)
  }
  try {
    const parsed: unknown = JSON.parse(candidate.slice(start, end + 1))
    if (!isRecord(parsed)) throw new Error('not_an_object')
    return parsed
  } catch {
    throw new GeminiError('invalid_response', 'Gemini AI returned a response that was not valid JSON.', 502)
  }
}

/** A plain-text file that stops mid-sentence was really cut off. */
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

const SCHEMA_KEYS = new Set([
  'type',
  'description',
  'properties',
  'required',
  'items',
  'enum',
  'additionalProperties',
  'nullable',
  'minimum',
  'maximum',
  'minItems',
  'maxItems',
  'title',
  'format',
])

/**
 * Keeps only the JSON Schema keywords Gemini's structured output supports, so
 * the app's JSON Schemas can be sent as generationConfig.responseJsonSchema.
 */
export function toGeminiJsonSchema(schema: unknown): Record<string, unknown> {
  if (!isRecord(schema)) return { type: 'object' }
  const result: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(schema)) {
    if (!SCHEMA_KEYS.has(key)) continue
    if (key === 'type') {
      if (typeof value === 'string') {
        result.type = value
      } else if (Array.isArray(value)) {
        const types = value.filter((entry): entry is string => typeof entry === 'string' && entry !== 'null')
        const allowsNull = value.includes('null')
        if (types.length === 1) result.type = types[0]
        if (allowsNull) result.nullable = true
      }
      continue
    }
    if (key === 'properties' && isRecord(value)) {
      const properties: Record<string, unknown> = {}
      for (const [name, child] of Object.entries(value)) properties[name] = toGeminiJsonSchema(child)
      result.properties = properties
      continue
    }
    if (key === 'items') {
      result.items = toGeminiJsonSchema(value)
      continue
    }
    if (key === 'additionalProperties') {
      if (typeof value === 'boolean') result.additionalProperties = value
      else if (isRecord(value)) result.additionalProperties = toGeminiJsonSchema(value)
      continue
    }
    if (key === 'required' && Array.isArray(value)) {
      result.required = value.filter((entry): entry is string => typeof entry === 'string')
      continue
    }
    if (key === 'enum' && Array.isArray(value)) {
      result.enum = value
      continue
    }
    result[key] = value
  }
  return result
}

function outputTokenBudget(maxTokens: number): number {
  const requested = Number.isFinite(maxTokens) && maxTokens > 0 ? Math.round(maxTokens) : 1024
  return Math.min(MAX_OUTPUT_TOKENS, requested + THINKING_HEADROOM_TOKENS)
}

interface GenerateRequestBase {
  system: string
  user: string
  maxTokens: number
  timeoutMs: number
}

async function generate(
  request: GenerateRequestBase,
  generationConfig: Record<string, unknown>,
): Promise<{ payload: Record<string, unknown>; output: CandidateOutput; requestId: string | null }> {
  const apiKey = requireGeminiApiKey()
  const payload = await postGenerateContent(
    apiKey,
    getGeminiModel(),
    {
      systemInstruction: { parts: [{ text: request.system }] },
      contents: [{ role: 'user', parts: [{ text: request.user }] }],
      generationConfig: {
        maxOutputTokens: outputTokenBudget(request.maxTokens),
        ...generationConfig,
      },
    },
    request.timeoutMs,
  )
  const output = readCandidateOutput(payload)
  if (output.blockReason) throw blockedError(output.blockReason)
  return {
    payload,
    output,
    requestId: typeof payload.responseId === 'string' ? payload.responseId : null,
  }
}

export interface GeminiStructuredCompletionRequest extends GenerateRequestBase {
  schemaName: string
  schema: Record<string, unknown>
}

export async function createGeminiStructuredCompletion(
  request: GeminiStructuredCompletionRequest,
): Promise<{ data: unknown; requestId: string | null }> {
  const { output, requestId } = await generate(request, {
    responseMimeType: 'application/json',
    responseJsonSchema: toGeminiJsonSchema(request.schema),
  })

  if (!output.text.trim()) {
    if (output.hitTokenLimit) throw truncatedError()
    throw new GeminiError('invalid_response', 'Gemini AI returned an empty response.', 502)
  }

  let data: unknown
  try {
    data = parseJsonObject(output.text)
  } catch (error) {
    if (output.hitTokenLimit) throw truncatedError()
    throw error
  }

  return { data, requestId }
}

export interface GeminiTextCompletionRequest extends GenerateRequestBase {}

export async function createGeminiTextCompletion(
  request: GeminiTextCompletionRequest,
): Promise<{ text: string; requestId: string | null }> {
  const { output, requestId } = await generate(request, {})

  const text = stripCodeFences(output.text)
  if (!text) {
    if (output.hitTokenLimit) throw truncatedError()
    throw new GeminiError('invalid_response', 'Gemini AI returned an empty response.', 502)
  }

  let completeText = text
  if (output.hitTokenLimit && !looksComplete(text)) {
    const salvaged = trimToCompleteBoundary(text)
    if (salvaged.length < 120) throw truncatedError()
    completeText = salvaged
  }
  return { text: completeText, requestId }
}
