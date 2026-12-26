import type { OrchestratorVerdict, PlannedApproval, PlannedOutput } from '@/lib/types'

/**
 * The three specialised agents in the MissionZero orchestrator. Each one is a
 * single structured Sarvam AI call; they run one after another and pass their
 * output to the next. No agent has tools, memory or the ability to act on its own.
 */
export type OrchestratorRole = 'research' | 'creation' | 'verification'

export interface OrchestratorPlanStep {
  title: string
  description: string
  agent: OrchestratorRole
  requiresApproval?: boolean
}

export interface ResearchPass {
  title: string
  summary: string
  keyFindings: string[]
  assumptions: string[]
  openQuestions: string[]
  durationMs: number
}

export interface CreationPass {
  title: string
  summary: string
  deliverables: string[]
  durationMs: number
}

export interface VerificationPass {
  verdict: OrchestratorVerdict
  summary: string
  checks: string[]
  issues: string[]
  durationMs: number
}

/** Everything the client needs to build a MissionRun from a real Sarvam plan. */
export interface OrchestratorDraft {
  title: string
  summary: string
  model: string
  steps: OrchestratorPlanStep[]
  outputs: PlannedOutput[]
  approval?: PlannedApproval
  passes: {
    research: ResearchPass
    creation: CreationPass
    verification: VerificationPass
  }
}
