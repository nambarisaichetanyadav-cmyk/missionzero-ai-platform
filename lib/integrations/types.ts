import type { MissionRun, PlannedApproval, PlannedOutput, PlanStep } from '@/lib/types'

/**
 * Shared contracts for MissionZero's backends.
 * AI Workspace runs the agent pipeline in `lib/agent-runtime/` behind
 * POST /api/missions, where Gemini AI drafts every step and Sarvam AI reviews
 * and finalises it through `lib/ai/provider.ts`. The demo planner and the
 * LangGraph contract below remain for seeded sample data and future work.
 */

export interface PlanRequest {
  prompt: string
  language: string
  userId: string
}

export interface PlanDraft {
  title: string
  summary: string
  steps: Omit<PlanStep, 'id' | 'elapsedMs' | 'status'>[]
  outputs: PlannedOutput[]
  approval?: PlannedApproval
}

/** Python LangGraph service. Planned endpoint: POST {LANGGRAPH_API_URL}/missions */
export interface MissionPlanner {
  createPlan(request: PlanRequest): Promise<PlanDraft>
  startMission(missionId: string): Promise<MissionRun>
}

/** Server-sent events from the LangGraph run: step updates, outputs, approvals. */
export interface ExecutionEvent {
  missionId: string
  at: number
  type: 'step_started' | 'step_completed' | 'approval_requested' | 'output_created' | 'mission_completed' | 'mission_failed'
  stepId?: string
  text: string
}

/** Sarvam AI speech + language endpoints used for voice capture and Indic input. */
export interface SpeechProvider {
  transcribe(audio: Blob, language?: string): Promise<{ text: string; language: string }>
  synthesize(text: string, language: string): Promise<Blob>
}

export type ConnectionMode = 'demo' | 'connected'

export type PlannerKind = 'local-demo-planner' | 'langgraph' | 'gemini' | 'sarvam'

export type CollaborationEnvironment = 'duet' | 'gemini-only' | 'sarvam-only' | 'none'

/** How Gemini AI and Sarvam AI are staffed to work together on this server. */
export interface ProviderStatus {
  environment: CollaborationEnvironment
  /** Gemini drafts every agent step when configured. */
  lead: 'gemini' | 'none'
  /** Sarvam reviews and finalises every draft when configured. */
  partner: 'sarvam' | 'none'
  geminiConfigured: boolean
  geminiModel: string
  sarvamConfigured: boolean
  sarvamModel: string
  /** Both configured: every agent step runs as a Gemini draft + Sarvam review handoff. */
  collaborationEnabled: boolean
}

export interface IntegrationStatus {
  mode: ConnectionMode
  planner: PlannerKind
  providers: ProviderStatus
  services: {
    id: 'gemini' | 'sarvam' | 'tavily' | 'langgraph' | 'postgres'
    name: string
    role: string
    configured: boolean
    envVar: string
  }[]
  note: string
}
