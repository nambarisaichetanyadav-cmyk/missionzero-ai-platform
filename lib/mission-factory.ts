import { daysFromNow, uid } from '@/lib/format'
import type { OrchestratorDraft, OrchestratorRole } from '@/lib/orchestrator/types'
import type { AgentId, MissionRun, PlanStep, PlannedApproval, PlannedOutput, Task, TimelineEntry, VaultFile } from '@/lib/types'

export function getActiveStep(mission: MissionRun): PlanStep | undefined {
  return mission.steps.find((step) => step.status === 'active')
}

export function getMissionProgress(mission: MissionRun): number {
  const total = mission.steps.reduce((sum, step) => sum + step.budgetMs, 0)
  if (total === 0) return 0
  const done = mission.steps.reduce((sum, step) => sum + Math.min(step.elapsedMs, step.budgetMs), 0)
  return Math.round((done / total) * 100)
}

export function getMissionClock(mission: MissionRun): number {
  return mission.steps.reduce((sum, step) => sum + Math.min(step.elapsedMs, step.budgetMs), 0)
}

export function outputAgentId(output: PlannedOutput): Task['agentId'] {
  if (output.tags.includes('research') || output.tags.includes('sources')) return 'research'
  if (output.tags.includes('email') || output.tags.includes('investors')) return 'communication'
  if (output.tags.includes('study')) return 'study'
  return 'document'
}

export function filesFromOutputs(mission: MissionRun, idPrefix: string): VaultFile[] {
  const createdAt = new Date().toISOString()
  return mission.plannedOutputs.map((output, index) => ({
    id: `${idPrefix}-${index + 1}`,
    name: output.name.endsWith(`.${output.format}`) ? output.name : `${output.name}.${output.format}`,
    kind: output.kind,
    format: output.format,
    sizeKb: output.sizeKb,
    createdAt,
    agentId: outputAgentId(output),
    missionTitle: mission.title,
    summary: output.summary,
    content: output.content,
    tags: output.tags,
    sources: mission.sources,
  }))
}

export function buildApproval(mission: MissionRun, step: PlanStep, planned: PlannedApproval) {
  return {
    id: `apr-${uid('msn')}`,
    title: planned.title,
    whatHappens: planned.whatHappens,
    details: planned.details,
    ifApproved: planned.ifApproved,
    ifRejected: planned.ifRejected,
    category: planned.category,
    agentId: step.agentId,
    relatedTask: mission.title,
    requestedAt: new Date().toISOString(),
    status: 'pending' as const,
    risk: planned.risk,
  }
}

const ROLE_TO_AGENT: Record<OrchestratorRole, AgentId> = {
  research: 'research',
  creation: 'document',
  verification: 'verification',
}

function budgetFromMs(durationMs: number, fallbackMs: number): number {
  if (!Number.isFinite(durationMs) || durationMs <= 0) return fallbackMs
  return Math.min(9000, Math.max(2800, Math.round(durationMs / 100) * 100))
}

function formatSeconds(durationMs: number): string {
  return `${Math.max(0.1, durationMs / 1000).toFixed(1)}s`
}

function verificationLine(pass: OrchestratorDraft['passes']['verification']): string {
  const seconds = formatSeconds(pass.durationMs)
  const firstIssue = pass.issues[0]?.replace(/[.。]+$/, '')
  if (pass.verdict === 'approved') {
    return `Verification Agent approved the draft after ${pass.checks.length || 1} check${pass.checks.length === 1 ? '' : 's'} in ${seconds}.`
  }
  const issueCount = pass.issues.length || 1
  const detail = firstIssue ? ` — ${firstIssue}` : ''
  if (pass.verdict === 'flagged') {
    return `Verification Agent flagged ${issueCount} issue${issueCount === 1 ? '' : 's'} in ${seconds}${detail}.`
  }
  return `Verification Agent asked for revisions after ${seconds}${detail}.`
}

/**
 * Builds a MissionRun from the real Sarvam AI orchestrator draft. The plan and
 * deliverables are model output; the step countdown is simulated playback.
 */
export function createSarvamMission(
  prompt: string,
  language: string,
  draft: OrchestratorDraft,
): { mission: MissionRun; task: Task } {
  const missionId = uid('msn')
  const taskId = uid('task')
  const { research, creation, verification } = draft.passes
  const plannedApproval = draft.approval

  const creationSteps = draft.steps.map((step) => ({
    title: step.title,
    description: step.description,
    agent: step.agent,
    requiresApproval: Boolean(plannedApproval) && step.requiresApproval === true,
  }))

  const creationBudget = Math.max(
    2400,
    Math.round(budgetFromMs(creation.durationMs, 6000) / Math.max(1, creationSteps.length) / 100) * 100,
  )

  const stepSeeds: Omit<PlanStep, 'id' | 'elapsedMs' | 'status'>[] = [
    {
      title: 'Research and frame the brief',
      description: `Research Agent: ${research.summary}${
        research.keyFindings.length ? ` Key points: ${research.keyFindings.slice(0, 3).join(' · ')}.` : ''
      }`,
      agentId: ROLE_TO_AGENT.research,
      budgetMs: budgetFromMs(research.durationMs, 3600),
    },
    ...creationSteps.map((step) => ({
      title: step.title,
      description: step.description,
      agentId: ROLE_TO_AGENT[step.agent],
      budgetMs: creationBudget,
      requiresApproval: step.requiresApproval,
    })),
    {
      title: 'Verify deliverables and flag issues',
      description: `Verification Agent: ${verification.summary}${
        verification.checks.length ? ` Checked: ${verification.checks.slice(0, 3).join(' · ')}.` : ''
      }${verification.issues.length ? ` Issues flagged: ${verification.issues.slice(0, 3).join(' · ')}.` : ''}`,
      agentId: ROLE_TO_AGENT.verification,
      budgetMs: budgetFromMs(verification.durationMs, 3200),
    },
  ]

  const steps: PlanStep[] = stepSeeds.map((step, index) => ({
    ...step,
    id: `${missionId}-step-${index + 1}`,
    elapsedMs: 0,
    status: index === 0 ? 'active' : 'queued',
  }))

  const totalRealMs = research.durationMs + creation.durationMs + verification.durationMs
  const deliverableCount = draft.outputs.length

  const timeline: TimelineEntry[] = [
    {
      id: uid('tl'),
      at: 0,
      kind: 'info',
      text: `${draft.model} ran the Research → Creation → Verification passes in ${formatSeconds(totalRealMs)}.`,
    },
    {
      id: uid('tl'),
      at: 0,
      kind: 'info',
      agentId: ROLE_TO_AGENT.research,
      text: `Research Agent returned ${research.keyFindings.length} key finding${research.keyFindings.length === 1 ? '' : 's'} in ${formatSeconds(research.durationMs)}.`,
    },
    {
      id: uid('tl'),
      at: 0,
      kind: 'info',
      agentId: ROLE_TO_AGENT.creation,
      text: `Creation Agent drafted ${deliverableCount} deliverable${deliverableCount === 1 ? '' : 's'} and a ${creationSteps.length}-step plan in ${formatSeconds(creation.durationMs)}.`,
    },
    {
      id: uid('tl'),
      at: 0,
      kind: verification.verdict !== 'approved' && verification.issues.length > 0 ? 'error' : 'info',
      agentId: ROLE_TO_AGENT.verification,
      text: verificationLine(verification),
    },
    {
      id: uid('tl'),
      at: 0,
      kind: 'info',
      agentId: steps[0].agentId,
      text: `Started step 1 — “${steps[0].title}”`,
    },
  ]

  const mission: MissionRun = {
    id: missionId,
    title: draft.title,
    prompt,
    language,
    status: 'running',
    createdAt: new Date().toISOString(),
    elapsedMs: 0,
    steps,
    timeline,
    sources: 'sarvam',
    model: draft.model,
    orchestrator: {
      model: draft.model,
      passes: [
        {
          role: 'research',
          agentId: ROLE_TO_AGENT.research,
          name: 'Research Agent',
          summary: research.summary,
          durationMs: research.durationMs,
          details: research.keyFindings,
        },
        {
          role: 'creation',
          agentId: ROLE_TO_AGENT.creation,
          name: 'Creation Agent',
          summary: creation.summary,
          durationMs: creation.durationMs,
          details: creation.deliverables,
        },
        {
          role: 'verification',
          agentId: ROLE_TO_AGENT.verification,
          name: 'Verification Agent',
          summary: verification.summary,
          durationMs: verification.durationMs,
          details: verification.checks,
          verdict: verification.verdict,
          issues: verification.issues,
        },
      ],
    },
    summary: draft.summary,
    plannedOutputs: draft.outputs,
    plannedApproval,
    approvalRequested: false,
    outputFileIds: [],
    taskId,
  }

  const task: Task = {
    id: taskId,
    title: draft.title,
    summary: draft.summary,
    status: 'executing',
    priority: plannedApproval?.risk === 'high' ? 'critical' : 'high',
    agentId: steps[0].agentId,
    due: daysFromNow(1),
    createdAt: mission.createdAt,
    progress: 0,
    subtasks: steps.map((step) => ({ id: uid('sub'), title: step.title, done: false })),
    source: 'user',
    tags: ['mission', 'sarvam'],
    missionId,
  }

  return { mission, task }
}
