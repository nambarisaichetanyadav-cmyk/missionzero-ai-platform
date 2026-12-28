import {
  GeminiError,
  createGeminiStructuredCompletion,
  createGeminiTextCompletion,
  getGeminiModel,
  readGeminiApiKey,
  type GeminiErrorCode,
} from '@/lib/gemini/client'
import {
  SARVAM_MODEL,
  SarvamError,
  createStructuredCompletion as createSarvamStructuredCompletion,
  createTextCompletion as createSarvamTextCompletion,
  readSarvamApiKey,
  type SarvamErrorCode,
  type StructuredCompletionRequest,
  type TextCompletionRequest,
} from '@/lib/sarvam/client'

/**
 * Server-only AI collaboration layer for the MissionZero agents.
 *
 * Gemini AI and Sarvam AI work together as a two-model team on every agent
 * step, instead of one acting as a backup for the other:
 *
 *   1. Gemini AI drafts the answer (reasoning, planning, structuring).
 *   2. Sarvam AI reviews that draft against the exact same task and returns the
 *      final answer, strengthening completeness, formatting and language
 *      fluency (especially for Indian languages).
 *
 * The reviewed answer is the step's output. If one provider is not configured
 * or cannot take part in a step, the other completes the step alone and the
 * returned `collaboration.steps` record exactly who did what — the orchestrator
 * turns that into run events. Failures that survive are raised as SarvamError
 * so the orchestrator's existing error mapping keeps working.
 */

export type AiProviderId = 'gemini' | 'sarvam'
export type CollaborationEnvironment = 'duet' | 'gemini-only' | 'sarvam-only' | 'none'
export type CollaborationMode = 'duet' | 'solo'

export interface CollaborationStep {
  provider: AiProviderId
  model: string
  role: 'lead' | 'partner'
  action: 'drafted' | 'reviewed' | 'answered'
  durationMs: number
  ok: boolean
  note: string | null
}

export interface AiCollaboration {
  /** 'duet' when both providers contributed to this step; 'solo' when one did. */
  mode: CollaborationMode
  environment: CollaborationEnvironment
  finalProvider: AiProviderId
  steps: CollaborationStep[]
}

export interface AiCompletionMeta {
  /** Provider whose answer is the final output of the step. */
  provider: AiProviderId
  model: string
  collaboration: AiCollaboration
}

export type StructuredAiCompletion = { data: unknown; requestId: string | null } & AiCompletionMeta
export type TextAiCompletion = { text: string; requestId: string | null } & AiCompletionMeta

/** Share of a step's budget reserved for Gemini's draft when Sarvam reviews after it. */
const LEAD_SHARE = 0.62
const MIN_LEAD_BUDGET_MS = 3000
const MIN_REVIEW_BUDGET_MS = 4000
/** Cap Sarvam's optional review pass so a stalled review never starves later pipeline steps. */
const MAX_REVIEW_BUDGET_MS = 26_000
const MIN_TAKEOVER_BUDGET_MS = 6000
const MAX_REASON_CHARS = 240
const MAX_REVIEW_DRAFT_CHARS = 16_000

const GEMINI_TO_SARVAM_CODE: Record<GeminiErrorCode, SarvamErrorCode> = {
  not_configured: 'not_configured',
  timeout: 'timeout',
  network: 'network',
  auth: 'auth',
  quota: 'rate_limited',
  rate_limited: 'rate_limited',
  bad_request: 'bad_request',
  upstream: 'upstream',
  truncated: 'truncated',
  invalid_response: 'invalid_response',
}

interface GeminiFailure {
  code: GeminiErrorCode
  reason: string
  httpStatus: number
  upstreamStatus?: number
}

export function isGeminiConfigured(): boolean {
  return readGeminiApiKey() !== null
}

export function isSarvamConfigured(): boolean {
  return readSarvamApiKey() !== null
}

/** How the collaboration environment is staffed on this server right now. */
export function getCollaborationEnvironment(): CollaborationEnvironment {
  const gemini = isGeminiConfigured()
  const sarvam = isSarvamConfigured()
  if (gemini && sarvam) return 'duet'
  if (gemini) return 'gemini-only'
  if (sarvam) return 'sarvam-only'
  return 'none'
}

/** Compact label stored on runs before the first agent step answers. */
export function environmentModelLabel(): string {
  switch (getCollaborationEnvironment()) {
    case 'duet':
      return 'Gemini + Sarvam'
    case 'gemini-only':
      return getGeminiModel()
    case 'sarvam-only':
      return SARVAM_MODEL
    default:
      return 'Not configured'
  }
}

function trimReason(message: string): string {
  const collapsed = message.replace(/\s+/g, ' ').trim()
  return collapsed.length > MAX_REASON_CHARS ? `${collapsed.slice(0, MAX_REASON_CHARS - 1)}…` : collapsed
}

function providerModel(provider: AiProviderId): string {
  return provider === 'gemini' ? getGeminiModel() : SARVAM_MODEL
}

function collaborationStep(
  provider: AiProviderId,
  role: CollaborationStep['role'],
  action: CollaborationStep['action'],
  startedAt: number,
  ok: boolean,
  note: string | null,
): CollaborationStep {
  return {
    provider,
    model: providerModel(provider),
    role,
    action,
    durationMs: Math.max(0, Date.now() - startedAt),
    ok,
    note,
  }
}

function geminiErrorToSarvamError(failure: GeminiFailure, suffix?: string): SarvamError {
  return new SarvamError(
    GEMINI_TO_SARVAM_CODE[failure.code],
    `Gemini AI could not draft this step (${failure.code}): ${failure.reason}${suffix ? ` ${suffix}` : ''}`,
    failure.httpStatus,
    failure.upstreamStatus,
  )
}

const REVIEW_ROLE = `COLLABORATION REVIEW PASS — you are the review partner in a two-model team. Gemini AI drafted the answer below. Review it against the task, the schema and every instruction, then return the FINAL answer:
- Fix factual, logical, completeness and formatting errors.
- Strengthen clarity and fluency, especially for Indian languages, while keeping the requested language and tone.
- Keep the exact output format the task requires. Never mention the review itself.
- If the draft already satisfies everything, return it unchanged.`

function structuredReviewRequest(
  request: StructuredCompletionRequest,
  draft: unknown,
  timeoutMs: number,
): StructuredCompletionRequest {
  return {
    schemaName: request.schemaName,
    schema: request.schema,
    system: `${request.system}\n\n---\n${REVIEW_ROLE}\nReturn only the final JSON object that conforms to the schema.`,
    user: `${request.user}\n\n---\nDraft JSON from Gemini AI to review and finalise:\n${JSON.stringify(draft)}`,
    maxTokens: request.maxTokens,
    timeoutMs,
  }
}

function textReviewRequest(request: TextCompletionRequest, draft: string, timeoutMs: number): TextCompletionRequest {
  return {
    system: `${request.system}\n\n---\n${REVIEW_ROLE}\nReturn only the complete final text, in the exact output format the task requires.`,
    user: `${request.user}\n\n---\nDrafted text from Gemini AI to review and finalise:\n"""\n${draft.slice(0, MAX_REVIEW_DRAFT_CHARS)}\n"""`,
    maxTokens: request.maxTokens,
    timeoutMs,
  }
}

type CompletionResult = { requestId: string | null }

interface TeamStepCall<T extends CompletionResult> {
  timeoutMs: number
  /** Gemini's first pass: the draft. */
  geminiDraft: (timeoutMs: number) => Promise<T>
  /** Sarvam working the full task on its own (solo environment, or Gemini could not draft). */
  sarvamSolo: (timeoutMs: number) => Promise<T>
  /** Sarvam reviewing Gemini's draft and returning the final answer. */
  sarvamReview: (draft: T, timeoutMs: number) => Promise<T>
}

async function runTeamStep<T extends CompletionResult>(call: TeamStepCall<T>): Promise<T & AiCompletionMeta> {
  const startedAt = Date.now()
  const environment = getCollaborationEnvironment()
  const remaining = () => Math.max(0, call.timeoutMs - (Date.now() - startedAt))

  if (environment === 'none') {
    throw new SarvamError(
      'not_configured',
      'Neither Gemini AI nor Sarvam AI is configured on this server. Add GEMINI_API_KEY (lead) and Sarvamapikey (review partner) in Vercel, then redeploy.',
      503,
    )
  }

  if (environment === 'sarvam-only') {
    const stepStartedAt = Date.now()
    const completion = await call.sarvamSolo(Math.max(MIN_TAKEOVER_BUDGET_MS, remaining()))
    return {
      ...completion,
      provider: 'sarvam',
      model: SARVAM_MODEL,
      collaboration: {
        mode: 'solo',
        environment,
        finalProvider: 'sarvam',
        steps: [collaborationStep('sarvam', 'lead', 'answered', stepStartedAt, true, null)],
      },
    }
  }

  const steps: CollaborationStep[] = []
  const leadTimeout =
    environment === 'duet'
      ? Math.max(MIN_LEAD_BUDGET_MS, Math.min(call.timeoutMs, Math.floor(call.timeoutMs * LEAD_SHARE)))
      : Math.max(MIN_LEAD_BUDGET_MS, call.timeoutMs)

  // 1. Gemini drafts.
  const draftStartedAt = Date.now()
  let draft: T | null = null
  let failure: GeminiFailure | null = null
  try {
    draft = await call.geminiDraft(leadTimeout)
    steps.push(collaborationStep('gemini', 'lead', 'drafted', draftStartedAt, true, null))
  } catch (error) {
    if (!(error instanceof GeminiError)) throw error
    failure = {
      code: error.code,
      reason: trimReason(error.message),
      httpStatus: error.httpStatus,
      upstreamStatus: error.upstreamStatus,
    }
    steps.push(
      collaborationStep('gemini', 'lead', 'drafted', draftStartedAt, false, `${error.code}: ${trimReason(error.message)}`),
    )
    console.warn(`[missionzero] Gemini AI draft failed (${error.code}): ${failure.reason}`)
  }

  if (draft) {
    if (environment === 'gemini-only') {
      return {
        ...draft,
        provider: 'gemini',
        model: getGeminiModel(),
        collaboration: { mode: 'solo', environment, finalProvider: 'gemini', steps },
      }
    }

    // 2. Sarvam reviews the draft and returns the final answer.
    const reviewTimeout = Math.min(remaining(), MAX_REVIEW_BUDGET_MS)
    const reviewStartedAt = Date.now()
    if (reviewTimeout < MIN_REVIEW_BUDGET_MS) {
      steps.push(
        collaborationStep(
          'sarvam',
          'partner',
          'reviewed',
          reviewStartedAt,
          false,
          'Not enough time remained in this step to run the review pass.',
        ),
      )
      console.warn('[missionzero] Sarvam AI review pass skipped: not enough time remained; keeping the Gemini AI draft.')
      return {
        ...draft,
        provider: 'gemini',
        model: getGeminiModel(),
        collaboration: { mode: 'solo', environment, finalProvider: 'gemini', steps },
      }
    }
    try {
      const final = await call.sarvamReview(draft, reviewTimeout)
      steps.push(collaborationStep('sarvam', 'partner', 'reviewed', reviewStartedAt, true, null))
      return {
        ...final,
        provider: 'sarvam',
        model: SARVAM_MODEL,
        collaboration: { mode: 'duet', environment, finalProvider: 'sarvam', steps },
      }
    } catch (error) {
      if (!(error instanceof SarvamError)) throw error
      steps.push(
        collaborationStep(
          'sarvam',
          'partner',
          'reviewed',
          reviewStartedAt,
          false,
          `${error.code}: ${trimReason(error.message)}`,
        ),
      )
      console.warn(`[missionzero] Sarvam AI review pass failed (${error.code}); keeping the Gemini AI draft for this step.`)
      return {
        ...draft,
        provider: 'gemini',
        model: getGeminiModel(),
        collaboration: { mode: 'solo', environment, finalProvider: 'gemini', steps },
      }
    }
  }

  // Gemini could not draft.
  if (!failure) throw new SarvamError('upstream', 'Gemini AI did not return a draft for this step.', 502)
  if (environment === 'gemini-only') throw geminiErrorToSarvamError(failure)

  const takeoverTimeout = remaining()
  if (takeoverTimeout < MIN_TAKEOVER_BUDGET_MS) {
    throw geminiErrorToSarvamError(failure, 'Not enough time remained in this step for Sarvam AI to complete it alone.')
  }

  // Sarvam completes the step on its own.
  const takeoverStartedAt = Date.now()
  try {
    const completion = await call.sarvamSolo(takeoverTimeout)
    steps.push(collaborationStep('sarvam', 'lead', 'answered', takeoverStartedAt, true, null))
    console.warn(`[missionzero] Gemini AI unavailable (${failure.code}); Sarvam AI completed this step on its own.`)
    return {
      ...completion,
      provider: 'sarvam',
      model: SARVAM_MODEL,
      collaboration: { mode: 'solo', environment, finalProvider: 'sarvam', steps },
    }
  } catch (error) {
    if (error instanceof SarvamError) {
      steps.push(
        collaborationStep(
          'sarvam',
          'lead',
          'answered',
          takeoverStartedAt,
          false,
          `${error.code}: ${trimReason(error.message)}`,
        ),
      )
      throw new SarvamError(
        error.code,
        `Gemini AI could not draft this step (${failure.code}): ${failure.reason} Sarvam AI could not complete it alone either: ${error.message}`,
        error.httpStatus,
        error.upstreamStatus,
      )
    }
    throw error
  }
}

/** Structured JSON step: Gemini drafts, Sarvam reviews and finalises. */
export async function createStructuredCompletion(request: StructuredCompletionRequest): Promise<StructuredAiCompletion> {
  return runTeamStep<{ data: unknown; requestId: string | null }>({
    timeoutMs: request.timeoutMs,
    geminiDraft: (timeoutMs) => createGeminiStructuredCompletion({ ...request, timeoutMs }),
    sarvamSolo: (timeoutMs) => createSarvamStructuredCompletion({ ...request, timeoutMs }),
    sarvamReview: async (draft, timeoutMs) => {
      const completion = await createSarvamStructuredCompletion(structuredReviewRequest(request, draft.data, timeoutMs))
      return { data: completion.data, requestId: completion.requestId ?? draft.requestId }
    },
  })
}

/** Plain-text step (deliverable bodies): Gemini drafts, Sarvam reviews and finalises. */
export async function createTextCompletion(request: TextCompletionRequest): Promise<TextAiCompletion> {
  return runTeamStep<{ text: string; requestId: string | null }>({
    timeoutMs: request.timeoutMs,
    geminiDraft: (timeoutMs) => createGeminiTextCompletion({ ...request, timeoutMs }),
    sarvamSolo: (timeoutMs) => createSarvamTextCompletion({ ...request, timeoutMs }),
    sarvamReview: async (draft, timeoutMs) => {
      const completion = await createSarvamTextCompletion(textReviewRequest(request, draft.text, timeoutMs))
      return { text: completion.text, requestId: completion.requestId ?? draft.requestId }
    },
  })
}
