import { runWebResearch, type WebResearchProgress } from '@/lib/research/service'
import { WebResearchError } from '@/lib/research/tavily'
import { SarvamError } from '@/lib/sarvam/client'
import { environmentModelLabel, type AiCompletionMeta } from '@/lib/ai/provider'
import type {
  AgentRole,
  DeliverableSpec,
  MissionRunRecord,
  RevisionRound,
  RunEvent,
  RunEventKind,
  RunStage,
  RunStep,
  RunStepStatus,
  VerificationResult,
} from '@/lib/agents/types'
import type { DeliverableContent } from '@/lib/deliverables'
import { createDeliverable, type CreationFeedback, type GeneratedArtifact } from './creation'
import { resolveLanguage } from './io'
import { planMission, type PlannedMission } from './planner'
import { buildResearchQueries, researchMission } from './research'
import { loadRun, saveGeneratedFile, saveRun, setRunFilesVerified } from './store'
import { toFileInspection, verifyDeliverables } from './verification'

const RUN_BUDGET_MS = 282_000
const MAX_REVISIONS = 2
const PLANNING_TIMEOUT_MS = 45_000
const RESEARCH_TIMEOUT_MS = 48_000
const RESEARCH_WEB_TIMEOUT_MS = 22_000
const RESEARCH_MAX_SOURCES = 6
const CREATION_TIMEOUT_MS = 85_000
const VERIFICATION_TIMEOUT_MS = 45_000
const MIN_CALL_BUDGET_MS = 8_000
const MAX_EVENT_CHARS = 600

class RunFailure extends Error {
  readonly code: string
  constructor(code: string, message: string) {
    super(message)
    this.name = 'RunFailure'
    this.code = code
  }
}

const nowIso = () => new Date().toISOString()

function seconds(ms: number): string {
  return `${Math.max(0.1, ms / 1000).toFixed(1)}s`
}

function fileSizeKb(bytes: number): string {
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

function addEvent(
  record: MissionRunRecord,
  input: {
    stage: RunStage
    agent: AgentRole
    kind: RunEventKind
    message: string
    collaborators?: ('gemini' | 'sarvam')[]
  },
): void {
  const event: RunEvent = {
    seq: record.events.length + 1,
    at: nowIso(),
    stage: input.stage,
    agent: input.agent,
    kind: input.kind,
    message: input.message.slice(0, MAX_EVENT_CHARS),
    ...(input.collaborators ? { collaborators: input.collaborators } : {}),
  }
  record.events = [...record.events, event]
}

function startStep(steps: RunStep[], stepId: string): void {
  const step = steps.find((item) => item.id === stepId)
  if (!step) return
  step.status = 'running'
  step.startedAt = nowIso()
}

function finishStep(steps: RunStep[], stepId: string, status: RunStepStatus, note?: string): void {
  const step = steps.find((item) => item.id === stepId)
  if (!step) return
  const finishedAt = nowIso()
  step.status = status
  step.finishedAt = finishedAt
  step.durationMs = step.startedAt ? Math.max(0, Date.parse(finishedAt) - Date.parse(step.startedAt)) : undefined
  if (note) step.note = note.slice(0, 300)
}

function buildWorkflowSteps(planned: PlannedMission, startedAt: string): RunStep[] {
  const deliverableSteps: RunStep[] = planned.deliverables.map((deliverable, index) => ({
    id: `create_${deliverable.id}`,
    order: 3 + index,
    title: `Create ${deliverable.name}`,
    description: `The Creation Agent writes “${deliverable.summary}” as a real ${deliverable.format.toUpperCase()} file with ${deliverable.requiredSections.length} required sections.`,
    agent: 'creation',
    stage: 'creation',
    status: 'pending',
  }))
  return [
    {
      id: 'plan',
      order: 1,
      title: 'Plan the mission',
      description:
        'The Orchestrator breaks the instruction into verifiable requirements, research focus and deliverables, then assigns responsibilities to the Research, Creation and Verification agents.',
      agent: 'orchestrator',
      stage: 'planning',
      status: 'running',
      startedAt,
    },
    {
      id: 'research',
      order: 2,
      title: 'Search the web and research assigned topics',
      description: `The Research Agent searches the live web with Tavily for: ${planned.researchFocus.join('; ')}. It reads the pages actually retrieved and cites only those sources — never invented ones.`,
      agent: 'research',
      stage: 'research',
      status: 'pending',
    },
    ...deliverableSteps,
    {
      id: 'verify',
      order: 3 + planned.deliverables.length,
      title: 'Verify deliverables',
      description:
        'The Verification Agent inspects the actual generated files — extracted text, page/slide counts, required sections and content quality — against the instruction before anything is marked complete.',
      agent: 'verification',
      stage: 'verification',
      status: 'pending',
    },
  ]
}

const ERROR_CODE_MAP: Record<SarvamError['code'], string> = {
  not_configured: 'sarvam_not_configured',
  timeout: 'agent_timeout',
  network: 'sarvam_unreachable',
  auth: 'sarvam_auth',
  insufficient_credits: 'sarvam_credits',
  rate_limited: 'sarvam_rate_limited',
  bad_request: 'agent_bad_request',
  upstream: 'sarvam_unreachable',
  truncated: 'agent_truncated',
  invalid_response: 'agent_invalid_response',
}

const WEB_RESEARCH_CODE_MAP: Record<WebResearchError['code'], string> = {
  not_configured: 'research_not_configured',
  timeout: 'research_timeout',
  network: 'research_unreachable',
  unauthorized: 'research_auth',
  rate_limited: 'research_rate_limited',
  plan_limit: 'research_plan_limit',
  bad_request: 'research_bad_request',
  upstream: 'research_unreachable',
  invalid_response: 'research_failed',
  no_results: 'research_no_results',
}

/** Turns Tavily search progress into saved execution events the workspace shows live. */
function applyResearchProgress(record: MissionRunRecord, update: WebResearchProgress): void {
  if (update.type === 'search_started') {
    addEvent(record, {
      stage: 'research',
      agent: 'research',
      kind: 'info',
      message: `Tavily web search started for ${update.queries.length} quer${update.queries.length === 1 ? 'y' : 'ies'}: ${update.queries
        .map((query) => `“${query}”`)
        .join('; ')}.`,
    })
    return
  }
  if (update.type === 'query_finished') {
    addEvent(record, {
      stage: 'research',
      agent: 'research',
      kind: update.failure ? 'warning' : 'info',
      message: update.failure
        ? `Web search failed for “${update.query}”: ${update.failure}`
        : `Web search for “${update.query}” returned ${update.sourceCount} result${update.sourceCount === 1 ? '' : 's'}.`,
    })
    return
  }
  const domains = Array.from(
    new Set(update.sources.map((source) => source.domain).filter((domain): domain is string => Boolean(domain))),
  )
  addEvent(record, {
    stage: 'research',
    agent: 'research',
    kind: 'info',
    message: `Tavily returned ${update.sources.length} unique source${update.sources.length === 1 ? '' : 's'} from ${
      domains.slice(0, 5).join(', ') || 'the web'
    }: ${update.sources
      .slice(0, 4)
      .map((source) => source.title)
      .join('; ')}${update.sources.length > 4 ? '; …' : ''}.`,
  })
}

function toRunFailure(label: string, error: unknown): RunFailure {
  if (error instanceof RunFailure) return error
  if (error instanceof WebResearchError) {
    return new RunFailure(WEB_RESEARCH_CODE_MAP[error.code], `${label} failed: ${error.message}`)
  }
  if (error instanceof SarvamError) {
    if (error.code === 'timeout') {
      return new RunFailure(
        'agent_timeout',
        `${label} timed out before the AI provider answered. The run was stopped and no partial result was marked complete.`,
      )
    }
    return new RunFailure(ERROR_CODE_MAP[error.code], `${label} failed: ${error.message}`)
  }
  const detail = error instanceof Error ? error.message : 'Unknown error'
  return new RunFailure('internal_error', `${label} failed unexpectedly: ${detail}`)
}

const RETRYABLE_SARVAM_CODES = new Set<SarvamError['code']>(['network', 'rate_limited', 'upstream', 'truncated', 'invalid_response'])

/**
 * Runs one agent call inside the shared run deadline. Invalid or truncated model
 * outputs get one more attempt; timeouts do not, to protect the run budget.
 */
async function callAgent<T>(
  label: string,
  deadlineAt: number,
  capMs: number,
  retries: number,
  work: (timeoutMs: number, attempt: number) => Promise<T>,
): Promise<T> {
  let lastError: unknown = null
  for (let attempt = 1; attempt <= retries + 1; attempt += 1) {
    const remaining = deadlineAt - Date.now()
    const allowance = remaining - 2500
    if (allowance < MIN_CALL_BUDGET_MS) {
      throw new RunFailure('time_budget_exceeded', `The run reached its time budget before ${label} could run.`)
    }
    const timeoutMs = Math.min(capMs, allowance)
    try {
      return await work(timeoutMs, attempt)
    } catch (error) {
      lastError = error
      const retryable = error instanceof SarvamError && RETRYABLE_SARVAM_CODES.has(error.code)
      if (!retryable || attempt > retries) throw toRunFailure(label, error)
      const waitMs = 600 * attempt
      if (deadlineAt - Date.now() - waitMs < MIN_CALL_BUDGET_MS) throw toRunFailure(label, error)
      console.warn(`[missionzero] ${label} attempt ${attempt} failed (${(error as SarvamError).code}); retrying`)
      await new Promise((resolve) => setTimeout(resolve, waitMs))
    }
  }
  throw toRunFailure(label, lastError)
}

function buildRevisionFeedback(
  verification: VerificationResult,
  specs: DeliverableSpec[],
  previousContent: Map<string, DeliverableContent>,
  round: number,
): Map<string, CreationFeedback> {
  const feedback = new Map<string, CreationFeedback>()
  for (const spec of specs) {
    const name = spec.name.toLowerCase()
    const stem = name.replace(/\.[a-z0-9]+$/i, '')
    const fileIssues = verification.issues.filter((issue) => {
      const file = issue.file.toLowerCase()
      return file.includes(name) || file.includes(stem) || /all deliverables|all files/.test(file)
    })
    const relevant = fileIssues.length > 0 ? fileIssues : verification.issues
    const issues = relevant.map((issue) => `${issue.issue} (Fix: ${issue.fix})`)
    const fixes = Array.from(new Set([...relevant.map((issue) => issue.fix), ...verification.requestedFixes]))
    feedback.set(spec.id, {
      round,
      issues,
      fixes,
      previous: previousContent.get(spec.id),
    })
  }
  return feedback
}

async function persistGeneratedFile(
  record: MissionRunRecord,
  userId: string,
  artifact: GeneratedArtifact,
  position: number,
): Promise<void> {
  const { spec } = artifact
  await saveGeneratedFile({
    id: artifact.fileId,
    userId,
    runId: record.id,
    position,
    name: artifact.fileName,
    kind: spec.kind,
    format: spec.format,
    mimeType: artifact.mimeType,
    sizeBytes: artifact.buffer.length,
    contentBase64: artifact.buffer.toString('base64'),
    previewText: artifact.previewText,
    summary: spec.summary,
    tags: spec.tags,
    missionTitle: record.plan?.title ?? record.title,
    agentId: 'document',
    revision: artifact.revision,
    inspection: toFileInspection(artifact),
  })
}

/**
 * Executes one persisted run end to end: Orchestrator plan -> Research Agent ->
 * Creation Agent (render real files) -> Verification Agent (inspect real files)
 * -> revise and re-verify up to MAX_REVISIONS times. Every stage updates the
 * stored run so the workspace polls real progress.
 */
export async function executeMissionRun(runId: string, userId: string): Promise<void> {
  const record = await loadRun(runId, userId)
  if (!record) {
    console.error(`[missionzero] Cannot execute run ${runId}: it was not found in the database for user ${userId}.`)
    return
  }
  let stage: RunStage = 'received'
  const deadlineAt = Date.now() + RUN_BUDGET_MS
  record.startedAt = record.startedAt ?? nowIso()
  record.model = environmentModelLabel()

  // Logs the two-model handoff behind every agent step: Gemini AI drafts and
  // Sarvam AI reviews and finalises. A step that one provider had to carry
  // alone (the other failed or was not configured) is logged as a warning.
  const soloNoticeShown = new Set<string>()
  const subjectFor = (eventStage: RunStage): string => {
    if (eventStage === 'planning') return 'mission plan'
    if (eventStage === 'research') return 'research brief'
    if (eventStage === 'verification') return 'verification review'
    return 'deliverable'
  }
  const trackProvider = (eventStage: RunStage, eventAgent: AgentRole) => (info: AiCompletionMeta) => {
    const { collaboration } = info
    if (collaboration.mode === 'duet') {
      const [draftStep, reviewStep] = collaboration.steps
      addEvent(record, {
        stage: eventStage,
        agent: eventAgent,
        kind: 'info',
        collaborators: ['gemini', 'sarvam'],
        message: `Two-model handoff: Gemini AI drafted the ${subjectFor(eventStage)} (${seconds(draftStep?.durationMs ?? 0)}) and Sarvam AI reviewed and finalised it (${seconds(reviewStep?.durationMs ?? 0)}).`,
      })
    }
    for (const failed of collaboration.steps) {
      if (failed.ok) continue
      if (failed.provider === 'gemini') {
        const key = `gemini:${eventStage}`
        if (soloNoticeShown.has(key)) continue
        soloNoticeShown.add(key)
        addEvent(record, {
          stage: eventStage,
          agent: eventAgent,
          kind: 'warning',
          collaborators: ['sarvam'],
          message: `Gemini AI could not draft this ${subjectFor(eventStage)} (${failed.note ?? 'unavailable'}) — Sarvam AI completed the step on its own.`,
        })
      } else {
        const key = `sarvam:${eventStage}`
        if (soloNoticeShown.has(key)) continue
        soloNoticeShown.add(key)
        addEvent(record, {
          stage: eventStage,
          agent: eventAgent,
          kind: 'warning',
          collaborators: ['gemini'],
          message: `Sarvam AI's review pass did not run for this ${subjectFor(eventStage)} (${failed.note ?? 'unavailable'}) — Gemini AI's draft was used as the final answer.`,
        })
      }
    }
  }

  try {
    const language = resolveLanguage(record.prompt, record.language)

    // 1. Orchestrator plans the mission
    stage = 'planning'
    record.status = 'planning'
    record.progress = 5
    addEvent(record, {
      stage: 'planning',
      agent: 'orchestrator',
      kind: 'stage',
      message: 'Orchestrator is planning the mission: requirements, research focus and deliverables.',
    })
    await saveRun(record, userId)

    const planned = await callAgent('Orchestrator planning', deadlineAt, PLANNING_TIMEOUT_MS, 1, (timeoutMs) =>
      planMission({ prompt: record.prompt, language, timeoutMs, onProvider: trackProvider('planning', 'orchestrator') }),
    )
    const steps = buildWorkflowSteps(planned, record.startedAt)
    finishStep(steps, 'plan', 'done', `${planned.deliverables.length} deliverable(s) planned`)
    record.title = planned.title
    record.summary = planned.summary
    record.plan = {
      title: planned.title,
      summary: planned.summary,
      outcome: planned.outcome,
      requirements: planned.requirements,
      researchFocus: planned.researchFocus,
      deliverables: planned.deliverables,
      steps,
    }
    record.progress = 20
    addEvent(record, {
      stage: 'planning',
      agent: 'orchestrator',
      kind: 'success',
      message: `Plan ready: ${planned.deliverables.length} deliverable${planned.deliverables.length === 1 ? '' : 's'} (${planned.deliverables
        .map((deliverable) => `${deliverable.name} — ${deliverable.format.toUpperCase()}`)
        .join(', ')}). Research Agent assigned to ${planned.researchFocus.length} topic${planned.researchFocus.length === 1 ? '' : 's'}.`,
    })
    await saveRun(record, userId)

    // 2. Research Agent: live Tavily web search first, then the structured brief
    stage = 'research'
    record.status = 'research'
    startStep(record.plan.steps, 'research')
    const researchQueries = buildResearchQueries(record.prompt, record.plan)
    addEvent(record, {
      stage: 'research',
      agent: 'research',
      kind: 'stage',
      message: `Research Agent started: searching the live web with Tavily for ${researchQueries.length} quer${
        researchQueries.length === 1 ? 'y' : 'ies'
      } — ${researchQueries.join('; ')}.`,
    })
    await saveRun(record, userId)

    const researchStartedAt = Date.now()
    let webResearch: Awaited<ReturnType<typeof runWebResearch>>
    try {
      webResearch = await runWebResearch({
        queries: researchQueries,
        maxSources: RESEARCH_MAX_SOURCES,
        timeoutMs: Math.min(RESEARCH_WEB_TIMEOUT_MS, Math.max(5000, Math.round((deadlineAt - Date.now()) / 2))),
        onProgress: async (update) => {
          applyResearchProgress(record, update)
          await saveRun(record, userId)
        },
      })
    } catch (error) {
      throw toRunFailure('Research Agent web search', error)
    }
    if (webResearch.sources.length === 0 && deadlineAt - Date.now() > 25_000) {
      // Retry once with broader queries (helps non-English or overly specific topics).
      const fallbackQueries = Array.from(
        new Set(
          [record.plan.title, record.prompt.replace(/\s+/g, ' ').trim().slice(0, 140)].filter(
            (q) => q.length >= 4 && !researchQueries.includes(q),
          ),
        ),
      )
      if (fallbackQueries.length > 0) {
        addEvent(record, {
          stage: 'research',
          agent: 'research',
          kind: 'warning',
          message: `Initial search returned no sources — retrying once with broader queries: ${fallbackQueries.join('; ')}.`,
        })
        await saveRun(record, userId)
        try {
          webResearch = await runWebResearch({
            queries: fallbackQueries,
            maxSources: RESEARCH_MAX_SOURCES,
            timeoutMs: Math.min(18_000, Math.max(5000, Math.round((deadlineAt - Date.now()) / 3))),
            onProgress: async (update) => {
              applyResearchProgress(record, update)
              await saveRun(record, userId)
            },
          })
        } catch (error) {
          console.warn('[missionzero] Fallback web research failed:', error instanceof Error ? error.message : error)
        }
      }
    }
    if (webResearch.sources.length === 0) {
      throw new RunFailure(
        'research_no_results',
        `Research Agent web search returned no usable results for: ${researchQueries.join('; ')}. The run was stopped — no sources were invented and nothing was written without evidence.`,
      )
    }
    addEvent(record, {
      stage: 'research',
      agent: 'research',
      kind: 'info',
      message: `Web research finished in ${seconds(webResearch.durationMs)}: ${webResearch.sources.length} source${
        webResearch.sources.length === 1 ? '' : 's'
      } retrieved. Reading them into the research brief…`,
    })
    await saveRun(record, userId)

    const brief = await callAgent('Research Agent', deadlineAt, RESEARCH_TIMEOUT_MS, 1, (timeoutMs) =>
      researchMission({
        prompt: record.prompt,
        language,
        plan: record.plan!,
        sources: webResearch.sources,
        queries: webResearch.queries,
        timeoutMs,
        onProvider: trackProvider('research', 'research'),
      }),
    )
    record.research = {
      ...brief,
      durationMs: Date.now() - researchStartedAt,
      model: record.model,
    }
    finishStep(
      record.plan.steps,
      'research',
      'done',
      `${record.research.keyFindings.length} key finding(s) · ${record.research.sources.length} source(s)`,
    )
    record.progress = 40
    addEvent(record, {
      stage: 'research',
      agent: 'research',
      kind: 'success',
      message: `Research Agent returned ${record.research.keyFindings.length} key finding${
        record.research.keyFindings.length === 1 ? '' : 's'
      } in ${seconds(record.research.durationMs)} from ${record.research.sources.length} retrieved source${
        record.research.sources.length === 1 ? '' : 's'
      }: ${record.research.sources
        .slice(0, 6)
        .map((source) => `${source.title}${source.domain ? ` (${source.domain})` : ''}`)
        .join('; ')}.`,
    })
    await saveRun(record, userId)

    // 3. Creation -> Verification -> Revision loop
    let round = 0
    let previousContent = new Map<string, DeliverableContent>()
    let feedbackBySpec: Map<string, CreationFeedback> | null = null

    while (true) {
      const isRevision = round > 0
      const specs = record.plan.deliverables
      stage = isRevision ? 'revising' : 'creation'
      record.status = isRevision ? 'revising' : 'creation'
      const creationStartedAt = Date.now()
      const artifacts: GeneratedArtifact[] = []

      for (let index = 0; index < specs.length; index += 1) {
        const spec = specs[index]
        const stepId = isRevision ? `revise_${round}` : `create_${spec.id}`
        if (!isRevision) startStep(record.plan.steps, stepId)
        record.progress = isRevision
          ? 70 + Math.round(((index + 1) / specs.length) * 10)
          : 40 + Math.round((index / specs.length) * 25)
        await saveRun(record, userId)

        const artifact = await callAgent(
          `Creation Agent (${spec.name})`,
          deadlineAt,
          CREATION_TIMEOUT_MS,
          1,
          (timeoutMs, attempt) =>
            createDeliverable({
              runId: record.id,
              prompt: record.prompt,
              language,
              plan: record.plan!,
              research: record.research!,
              spec,
              round,
              feedback: feedbackBySpec?.get(spec.id) ?? null,
              timeoutMs,
              attempt,
              onProvider: trackProvider(isRevision ? 'revising' : 'creation', 'creation'),
            }),
        )
        artifacts.push(artifact)
        await persistGeneratedFile(record, userId, artifact, index)
        addEvent(record, {
          stage: isRevision ? 'revising' : 'creation',
          agent: 'creation',
          kind: 'info',
          message: `Creation Agent generated ${spec.name} (${spec.format.toUpperCase()}, ${fileSizeKb(artifact.buffer.length)}${
            artifact.revision > 1 ? `, revision ${artifact.revision}` : ''
          }). Automated check: ${artifact.inspection.passed ? 'passed' : `${artifact.inspection.checks.filter((check) => !check.passed).length} check(s) failed`}.`,
        })
        if (!isRevision) {
          finishStep(record.plan.steps, stepId, 'done', `${spec.format.toUpperCase()} · ${fileSizeKb(artifact.buffer.length)}`)
        }
        await saveRun(record, userId)
      }

      const creationDuration = Date.now() - creationStartedAt
      const nextContent = new Map<string, DeliverableContent>()
      for (const artifact of artifacts) nextContent.set(artifact.spec.id, artifact.content)
      previousContent = nextContent

      if (isRevision) {
        finishStep(record.plan.steps, `revise_${round}`, 'done', `${seconds(creationDuration)}`)
        const revision = record.revisions.find((item) => item.round === round)
        if (revision) {
          revision.finishedAt = nowIso()
          revision.durationMs = creationDuration
        }
      }
      record.creation = {
        summary: isRevision
          ? `Creation Agent revised ${specs.length} deliverable${specs.length === 1 ? '' : 's'} after verification round ${round}.`
          : `Creation Agent generated ${specs.length} real file${specs.length === 1 ? '' : 's'}: ${specs.map((spec) => spec.name).join(', ')}.`,
        durationMs: (record.creation?.durationMs ?? 0) + creationDuration,
        attempts: round + 1,
        deliverableIds: specs.map((spec) => spec.id),
      }
      record.progress = isRevision ? 82 : 65
      await saveRun(record, userId)

      // 4. Verification Agent inspects the actual files
      stage = 'verification'
      record.status = 'verification'
      const verifyStepId = isRevision ? `reverify_${round}` : 'verify'
      startStep(record.plan.steps, verifyStepId)
      addEvent(record, {
        stage: 'verification',
        agent: 'verification',
        kind: 'stage',
        message: `Verification Agent is inspecting ${specs.length} generated file${specs.length === 1 ? '' : 's'} from their actual bytes (${round === 0 ? 'first pass' : `re-check round ${round}`}).`,
      })
      await saveRun(record, userId)

      const verification = await callAgent('Verification Agent', deadlineAt, VERIFICATION_TIMEOUT_MS, 1, (timeoutMs) =>
        verifyDeliverables({
          prompt: record.prompt,
          plan: record.plan!,
          research: record.research!,
          artifacts,
          round,
          timeoutMs,
          onProvider: trackProvider('verification', 'verification'),
        }),
      )
      record.verification = verification
      record.verificationHistory = [...record.verificationHistory, verification]
      await setRunFilesVerified(record.id, userId, verification.verdict === 'PASS')

      if (verification.verdict === 'PASS') {
        finishStep(record.plan.steps, verifyStepId, 'done', `PASS · ${specs.length} file(s) verified`)
        record.progress = 100
        addEvent(record, {
          stage: 'verification',
          agent: 'verification',
          kind: 'success',
          message: `Verification Agent PASSED the deliverables in ${seconds(verification.durationMs)}: ${verification.summary}`,
        })
        record.status = 'completed'
        record.finishedAt = nowIso()
        record.durationMs = Math.max(0, Date.parse(record.finishedAt) - Date.parse(record.startedAt ?? record.finishedAt))
        addEvent(record, {
          stage: 'completed',
          agent: 'orchestrator',
          kind: 'success',
          message: `Run completed: ${specs.length} verified deliverable${specs.length === 1 ? '' : 's'} saved to the File Vault in ${seconds(record.durationMs)}.`,
        })
        await saveRun(record, userId)
        return
      }

      // Verification failed
      finishStep(
        record.plan.steps,
        verifyStepId,
        'done',
        `FAIL · ${verification.issues.length} issue${verification.issues.length === 1 ? '' : 's'}`,
      )
      addEvent(record, {
        stage: 'verification',
        agent: 'verification',
        kind: 'warning',
        message: `Verification round ${round + 1} FAILED with ${verification.issues.length} issue${verification.issues.length === 1 ? '' : 's'}: ${verification.summary}`,
      })

      if (round >= MAX_REVISIONS) {
        const remaining = verification.issues.slice(0, 3).map((issue) => issue.issue)
        record.error = {
          code: 'verification_failed',
          message: `The deliverables did not pass verification after ${round + 1} verification rounds. ${remaining.join(' ')}`.slice(0, 900),
        }
        record.status = 'failed'
        record.finishedAt = nowIso()
        record.durationMs = Math.max(0, Date.parse(record.finishedAt) - Date.parse(record.startedAt ?? record.finishedAt))
        addEvent(record, {
          stage: 'failed',
          agent: 'orchestrator',
          kind: 'error',
          message: `Run failed: verification still found issues after the maximum of ${MAX_REVISIONS} revision rounds.`,
        })
        await saveRun(record, userId)
        return
      }

      // Start a revision round
      round += 1
      record.status = 'revising'
      record.progress = 68
      const revision: RevisionRound = {
        round,
        startedAt: nowIso(),
        reasons:
          verification.requestedFixes.length > 0
            ? verification.requestedFixes.slice(0, 4)
            : verification.issues.slice(0, 4).map((issue) => issue.issue),
        files: specs.map((spec) => spec.name),
      }
      record.revisions = [...record.revisions, revision]
      const orderBase = record.plan.steps.length
      record.plan.steps.push(
        {
          id: `revise_${round}`,
          order: orderBase + 1,
          title: `Revise deliverables (round ${round})`,
          description: `Creation Agent fixes the issues found by the Verification Agent: ${revision.reasons.slice(0, 2).join('; ')}`,
          agent: 'creation',
          stage: 'revising',
          status: 'running',
          startedAt: nowIso(),
        },
        {
          id: `reverify_${round}`,
          order: orderBase + 2,
          title: `Re-verify deliverables (round ${round})`,
          description: 'Verification Agent re-inspects the revised files from their generated bytes and checks every previous issue again.',
          agent: 'verification',
          stage: 'verification',
          status: 'pending',
        },
      )
      addEvent(record, {
        stage: 'revising',
        agent: 'orchestrator',
        kind: 'warning',
        message: `Revision required — round ${round}: ${revision.reasons[0] ?? verification.summary}`,
      })
      feedbackBySpec = buildRevisionFeedback(verification, specs, previousContent, round)
      await saveRun(record, userId)
    }
  } catch (error) {
    const failure = toRunFailure('Run', error)
    console.error(`[missionzero] Run ${record.id} failed during ${stage} (${failure.code}): ${failure.message}`)
    const finishedAt = nowIso()
    record.status = 'failed'
    record.error = { code: failure.code, message: failure.message }
    for (const step of record.plan?.steps ?? []) {
      if (step.status === 'running') {
        step.status = 'failed'
        step.finishedAt = finishedAt
        step.durationMs = step.startedAt ? Math.max(0, Date.parse(finishedAt) - Date.parse(step.startedAt)) : undefined
        step.note = failure.message.slice(0, 300)
      } else if (step.status === 'pending') {
        step.status = 'skipped'
      }
    }
    record.finishedAt = finishedAt
    record.durationMs = record.startedAt ? Math.max(0, Date.parse(finishedAt) - Date.parse(record.startedAt)) : null
    addEvent(record, {
      stage: 'failed',
      agent: 'orchestrator',
      kind: 'error',
      message: `Run failed during ${stage}: ${failure.message}`,
    })
    try {
      await saveRun(record, userId)
    } catch (persistError) {
      console.error('[missionzero] Could not persist failed run:', persistError instanceof Error ? persistError.message : persistError)
    }
  }
}
