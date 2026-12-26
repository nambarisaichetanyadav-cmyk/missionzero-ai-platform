import {
  SARVAM_MODEL,
  SarvamError,
  createStructuredCompletion,
  createTextCompletion,
} from '@/lib/sarvam/client'
import type { OrchestratorVerdict, PlannedApproval, PlannedOutput } from '@/lib/types'
import {
  FILE_WRITER_PROMPT,
  ORCHESTRATION_AGENTS,
  creationPlanSchema,
  languageInstruction,
  researchSchema,
  verificationSchema,
} from './agents'
import type {
  CreationPass,
  OrchestratorDraft,
  OrchestratorPlanStep,
  OrchestratorRole,
  ResearchPass,
  VerificationPass,
} from './types'

const ROLE_VALUES: readonly OrchestratorRole[] = ['research', 'creation', 'verification']
const OUTPUT_KINDS: readonly PlannedOutput['kind'][] = ['document', 'presentation', 'report', 'checklist']
const OUTPUT_FORMATS: readonly PlannedOutput['format'][] = ['md', 'txt', 'csv']
const APPROVAL_CATEGORIES: readonly PlannedApproval['category'][] = ['email', 'file', 'publish', 'calendar', 'data']
const APPROVAL_RISKS: readonly PlannedApproval['risk'][] = ['low', 'medium', 'high']
const VERDICTS: readonly OrchestratorVerdict[] = ['approved', 'needs_revision', 'flagged']

const MAX_OUTPUTS = 2
const MAX_OUTPUT_CHARS = 24_000
const MAX_VERIFY_CONTENT_CHARS = 12_000
const MIN_FILE_CHARS = 40

// The AI Workspace aborts its request after 30s, so every pass shares a 24s
// deadline that always returns a JSON result before the client gives up. Each
// pass has a per-pass cap, and unusable completions get one more attempt.
const TOTAL_BUDGET_MS = 24_000
const MIN_PASS_MS = 2_000
const RESEARCH_TIMEOUT_MS = 9_000
const CREATION_PLAN_TIMEOUT_MS = 9_000
const FILE_WRITE_TIMEOUT_MS = 12_000
const VERIFICATION_TIMEOUT_MS = 9_000
const MAX_PASS_ATTEMPTS = 2

// Token limits measured against sarvam-105b with reasoning off.
const RESEARCH_MAX_TOKENS = 2048
const CREATION_PLAN_MAX_TOKENS = 3072
const FILE_WRITE_MAX_TOKENS = 4096
const VERIFICATION_MAX_TOKENS = 1536

const FORMAT_LABELS: Record<PlannedOutput['format'], string> = {
  md: 'Markdown',
  txt: 'plain text',
  csv: 'CSV',
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function readList(value: unknown, limit: number): string[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, limit)
}

function isOneOf<T extends string>(value: unknown, allowed: readonly T[]): value is T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
}

function readEnum<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return isOneOf(value, allowed) ? value : fallback
}

function invalidResponse(message = 'Sarvam AI returned a response that did not match the expected structure. Retry the mission.'): never {
  throw new SarvamError('invalid_response', message, 502)
}

function sanitizeFileName(rawName: string, format: PlannedOutput['format']): string {
  const withoutExtension = rawName.replace(/\.[A-Za-z0-9]{1,5}$/, '')
  const cleaned = withoutExtension
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
  return `${cleaned || 'Deliverable'}.${format}`
}

interface OutputSpec {
  name: string
  kind: PlannedOutput['kind']
  format: PlannedOutput['format']
  summary: string
  tags: string[]
}

function parseResearch(raw: unknown): Omit<ResearchPass, 'durationMs'> {
  if (!isRecord(raw)) invalidResponse('The Research Agent returned an unreadable brief. Retry the mission.')
  const title = readText(raw.title).slice(0, 120)
  const summary = readText(raw.summary).slice(0, 600)
  if (!title || !summary) invalidResponse('The Research Agent returned an incomplete brief. Retry the mission.')
  return {
    title,
    summary,
    keyFindings: readList(raw.key_findings, 6),
    assumptions: readList(raw.assumptions, 4),
    openQuestions: readList(raw.open_questions, 4),
  }
}

function parseApproval(raw: unknown): PlannedApproval | undefined {
  if (!isRecord(raw) || raw.needed !== true) return undefined
  const title = readText(raw.title).slice(0, 120)
  const whatHappens = readText(raw.what_happens).slice(0, 400)
  if (!title || !whatHappens) return undefined
  return {
    title,
    whatHappens,
    details: readList(raw.details, 4),
    ifApproved: readText(raw.if_approved).slice(0, 300) || 'The action proceeds after your approval.',
    ifRejected: readText(raw.if_rejected).slice(0, 300) || 'Nothing is sent, shared or published; the files stay in your vault.',
    category: readEnum(raw.category, APPROVAL_CATEGORIES, 'file'),
    risk: readEnum(raw.risk, APPROVAL_RISKS, 'low'),
  }
}

function parseOutputSpecs(raw: unknown): OutputSpec[] {
  if (!Array.isArray(raw)) return []
  const specs: OutputSpec[] = []
  for (const item of raw) {
    if (!isRecord(item)) continue
    const format = readEnum(item.format, OUTPUT_FORMATS, 'md')
    specs.push({
      name: sanitizeFileName(readText(item.name), format),
      kind: readEnum(item.kind, OUTPUT_KINDS, format === 'csv' ? 'report' : 'document'),
      format,
      summary: readText(item.summary).slice(0, 240) || 'Deliverable drafted by the Creation Agent.',
      tags: readList(item.tags, 4).map((tag) => tag.toLowerCase().slice(0, 24)),
    })
    if (specs.length >= MAX_OUTPUTS) break
  }
  return specs
}

function parseSteps(raw: unknown, hasApproval: boolean): OrchestratorPlanStep[] {
  if (!Array.isArray(raw)) invalidResponse('The Creation Agent returned an unreadable plan. Retry the mission.')
  const steps: OrchestratorPlanStep[] = []
  for (const item of raw) {
    if (!isRecord(item)) continue
    const title = readText(item.title).slice(0, 120)
    const description = readText(item.description).slice(0, 400)
    if (!title || !description) continue
    steps.push({
      title,
      description,
      agent: readEnum(item.agent, ROLE_VALUES, 'creation'),
      requiresApproval: hasApproval && item.requires_approval === true,
    })
    if (steps.length >= 5) break
  }
  if (steps.length < 2) invalidResponse('The Creation Agent returned an incomplete plan. Retry the mission.')

  if (hasApproval && !steps.some((step) => step.requiresApproval)) {
    steps[steps.length - 1] = { ...steps[steps.length - 1], requiresApproval: true }
  }
  return steps
}

function parseVerification(raw: unknown): Omit<VerificationPass, 'durationMs'> {
  if (!isRecord(raw)) invalidResponse('The Verification Agent returned an unreadable review. Retry the mission.')
  if (!isOneOf(raw.verdict, VERDICTS)) invalidResponse('The Verification Agent did not return a valid verdict. Retry the mission.')
  const summary = readText(raw.summary).slice(0, 600)
  if (!summary) invalidResponse('The Verification Agent returned an incomplete review. Retry the mission.')
  return {
    verdict: raw.verdict,
    summary,
    checks: readList(raw.checks, 5),
    issues: readList(raw.issues, 5),
  }
}

interface CreationPlan {
  title: string
  summary: string
  steps: OrchestratorPlanStep[]
  outputSpecs: OutputSpec[]
  approval?: PlannedApproval
}

function parseCreationPlan(raw: unknown): CreationPlan {
  if (!isRecord(raw)) invalidResponse('The Creation Agent returned an unreadable plan. Retry the mission.')
  const title = readText(raw.title).slice(0, 120)
  const summary = readText(raw.summary).slice(0, 600)
  if (!title || !summary) invalidResponse('The Creation Agent returned an incomplete plan. Retry the mission.')

  const outputSpecs = parseOutputSpecs(raw.outputs)
  if (outputSpecs.length === 0) {
    invalidResponse('The Creation Agent did not name a deliverable file. Retry the mission.')
  }
  const approval = parseApproval(raw.approval)
  const steps = parseSteps(raw.steps, Boolean(approval))

  return { title, summary, steps, outputSpecs, approval }
}

/**
 * Runs one orchestrator pass with a per-pass timeout inside the shared request
 * deadline. A truncated or invalid completion gets one more attempt, because
 * the model occasionally loops inside a structured response.
 */
async function runPass<T>(
  passName: string,
  capMs: number,
  deadlineAt: number,
  work: (timeoutMs: number, attempt: number) => Promise<T>,
): Promise<T> {
  let lastError: SarvamError | null = null

  for (let attempt = 1; attempt <= MAX_PASS_ATTEMPTS; attempt++) {
    try {
      const remaining = deadlineAt - Date.now()
      if (remaining < MIN_PASS_MS) {
        throw new SarvamError('timeout', 'The request budget is spent.', 504)
      }
      return await work(Math.min(capMs, remaining), attempt)
    } catch (error) {
      if (!(error instanceof SarvamError)) throw error
      if (error.code === 'timeout') {
        throw new SarvamError(
          'timeout',
          `Sarvam AI timed out during the ${passName} pass. Try a shorter or simpler mission.`,
          504,
        )
      }
      if (error.code !== 'truncated' && error.code !== 'invalid_response') throw error
      lastError = error
    }
  }

  if (lastError?.code === 'truncated') {
    throw new SarvamError(
      'truncated',
      `Sarvam AI ran out of output tokens during the ${passName} pass before it finished. Try a shorter or simpler mission.`,
      502,
    )
  }
  throw lastError ?? invalidResponse()
}

export interface OrchestrateOptions {
  prompt: string
  language: string
}

// Auto-detect was left to the model, which sometimes answered an English
// prompt in Assamese or Hindi. Any non-Latin script is still left to the model
// to identify, but plain Latin-script prompts are treated as English.
const INDIC_SCRIPT = /[\u0900-\u0dff]/

function resolveLanguage(prompt: string, language: string): string {
  if (language !== 'auto') return language
  return INDIC_SCRIPT.test(prompt) ? 'auto' : 'en'
}

/**
 * Runs the three specialised agents in sequence against Sarvam AI: Research
 * frames the brief, Creation plans steps and deliverable files and then writes
 * each file as plain text, and Verification reviews the finished draft.
 */
export async function runMissionOrchestrator({ prompt, language }: OrchestrateOptions): Promise<OrchestratorDraft> {
  const deadlineAt = Date.now() + TOTAL_BUDGET_MS
  const today = new Date().toISOString().slice(0, 10)
  const preamble = `Today's date is ${today}. ${languageInstruction(resolveLanguage(prompt, language))}`
  const missionBlock = `Mission instruction from the user:\n"""\n${prompt}\n"""`

  const researchStartedAt = Date.now()
  const researchBase = await runPass('research', RESEARCH_TIMEOUT_MS, deadlineAt, async (timeoutMs, attempt) => {
    const completion = await createStructuredCompletion({
      schemaName: 'missionzero_research_brief',
      schema: researchSchema,
      system: `${ORCHESTRATION_AGENTS.research.systemPrompt}\n\n${preamble}`,
      user: `${missionBlock}\n\nReturn the structured research brief for this mission.`,
      maxTokens: attempt > 1 ? RESEARCH_MAX_TOKENS * 2 : RESEARCH_MAX_TOKENS,
      timeoutMs,
    })
    return parseResearch(completion.data)
  })
  const research: ResearchPass = { ...researchBase, durationMs: Date.now() - researchStartedAt }

  const researchPayload = {
    title: research.title,
    summary: research.summary,
    key_findings: research.keyFindings,
    assumptions: research.assumptions,
    open_questions: research.openQuestions,
  }

  const creationStartedAt = Date.now()
  const plan = await runPass('creation', CREATION_PLAN_TIMEOUT_MS, deadlineAt, async (timeoutMs, attempt) => {
    const completion = await createStructuredCompletion({
      schemaName: 'missionzero_creation_plan',
      schema: creationPlanSchema,
      system: `${ORCHESTRATION_AGENTS.creation.systemPrompt}\n\n${preamble}`,
      user: `${missionBlock}\n\nResearch Agent brief (JSON):\n${JSON.stringify(researchPayload)}\n\nReturn the execution plan and the list of deliverable files.`,
      maxTokens: attempt > 1 ? CREATION_PLAN_MAX_TOKENS * 2 : CREATION_PLAN_MAX_TOKENS,
      timeoutMs,
    })
    return parseCreationPlan(completion.data)
  })

  const outputs: PlannedOutput[] = []
  for (const spec of plan.outputSpecs) {
    const content = await runPass('creation', FILE_WRITE_TIMEOUT_MS, deadlineAt, async (timeoutMs, attempt) => {
      const completion = await createTextCompletion({
        system: `${FILE_WRITER_PROMPT}\n\n${preamble}`,
        user: [
          missionBlock,
          '',
          `Research Agent brief (JSON):\n${JSON.stringify(researchPayload)}`,
          '',
          `Plan summary: ${plan.summary}`,
          '',
          'Deliverable file to write:',
          `- Filename: ${spec.name}`,
          `- Format: ${FORMAT_LABELS[spec.format]}`,
          `- Purpose: ${spec.summary}`,
          ...(spec.tags.length ? [`- Topics: ${spec.tags.join(', ')}`] : []),
          '',
          'Write the complete contents of this file now. Output only the file contents.',
        ].join('\n'),
        maxTokens: attempt > 1 ? FILE_WRITE_MAX_TOKENS + 2048 : FILE_WRITE_MAX_TOKENS,
        timeoutMs,
      })
      const body = completion.text.slice(0, MAX_OUTPUT_CHARS)
      if (body.length < MIN_FILE_CHARS) {
        throw new SarvamError(
          'invalid_response',
          `The Creation Agent returned an empty "${spec.name}" file. Retry the mission.`,
          502,
        )
      }
      return body
    })
    outputs.push({
      ...spec,
      content,
      sizeKb: Math.max(4, Math.round(content.length / 160)),
    })
  }
  const creationMs = Date.now() - creationStartedAt

  const creationPayload = {
    title: plan.title,
    summary: plan.summary,
    steps: plan.steps,
    approval: plan.approval ?? { needed: false },
    outputs: outputs.map((output) => ({
      name: output.name,
      kind: output.kind,
      format: output.format,
      summary: output.summary,
      tags: output.tags,
      content:
        output.content.length > MAX_VERIFY_CONTENT_CHARS
          ? `${output.content.slice(0, MAX_VERIFY_CONTENT_CHARS)}\n[truncated for review]`
          : output.content,
    })),
  }

  const verificationStartedAt = Date.now()
  const verificationBase = await runPass('verification', VERIFICATION_TIMEOUT_MS, deadlineAt, async (timeoutMs, attempt) => {
    const completion = await createStructuredCompletion({
      schemaName: 'missionzero_verification_review',
      schema: verificationSchema,
      system: `${ORCHESTRATION_AGENTS.verification.systemPrompt}\n\n${preamble}`,
      user: `${missionBlock}\n\nResearch Agent brief (JSON):\n${JSON.stringify(researchPayload)}\n\nCreation Agent draft (JSON):\n${JSON.stringify(creationPayload)}\n\nReview the draft and return your verification verdict.`,
      maxTokens: attempt > 1 ? VERIFICATION_MAX_TOKENS * 2 : VERIFICATION_MAX_TOKENS,
      timeoutMs,
    })
    return parseVerification(completion.data)
  })
  const verification: VerificationPass = { ...verificationBase, durationMs: Date.now() - verificationStartedAt }

  const creation: CreationPass = {
    title: plan.title,
    summary: plan.summary,
    deliverables: outputs.map((output) => output.name),
    durationMs: creationMs,
  }

  return {
    title: plan.title || research.title,
    summary: plan.summary || research.summary,
    model: SARVAM_MODEL,
    steps: plan.steps,
    outputs,
    approval: plan.approval,
    passes: { research, creation, verification },
  }
}
