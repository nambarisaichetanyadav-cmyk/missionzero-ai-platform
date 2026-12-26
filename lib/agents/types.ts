export type RunStage =
  | 'received'
  | 'planning'
  | 'research'
  | 'creation'
  | 'verification'
  | 'revising'
  | 'completed'
  | 'failed'

export type ActiveRunStage = Exclude<RunStage, 'completed' | 'failed'>

export type AgentRole = 'orchestrator' | 'research' | 'creation' | 'verification'

export type DeliverableFormat = 'pdf' | 'docx' | 'pptx' | 'md' | 'txt' | 'csv'

export type DeliverableKind = 'document' | 'presentation' | 'report' | 'checklist'

export type RunEventKind = 'stage' | 'info' | 'success' | 'warning' | 'error'

export type RunStepStatus = 'pending' | 'running' | 'done' | 'failed' | 'skipped'

export interface RunEvent {
  seq: number
  at: string
  stage: RunStage
  agent: AgentRole
  kind: RunEventKind
  message: string
  /** Providers that worked together on this event when it logs a collaboration handoff. */
  collaborators?: ('gemini' | 'sarvam')[]
}

export interface RunStep {
  id: string
  order: number
  title: string
  description: string
  agent: AgentRole
  stage: RunStage
  status: RunStepStatus
  startedAt?: string
  finishedAt?: string
  durationMs?: number
  note?: string
}

export interface DeliverableSpec {
  id: string
  name: string
  kind: DeliverableKind
  format: DeliverableFormat
  summary: string
  tags: string[]
  requiredSections: string[]
  minSlides: number
}

export interface RunPlan {
  title: string
  summary: string
  outcome: string
  requirements: string[]
  researchFocus: string[]
  steps: RunStep[]
  deliverables: DeliverableSpec[]
}

export interface ResearchSource {
  /** Stable id the brief cites, e.g. "s1". */
  id: string
  title: string
  /** URL returned by the search provider. Null on runs saved before web research existed. */
  url: string | null
  domain: string | null
  /** Publication date when the source reported one: YYYY-MM-DD. */
  publishedDate: string | null
  /** Short excerpt shown next to the link in the workspace. */
  snippet: string
  /** Longer extracted page content passed to the Creation Agent. */
  excerpt: string
  /** The search query that retrieved this source. */
  query: string | null
}

export interface ResearchQuery {
  query: string
  sourceCount: number
  /** Set when this particular search failed. */
  failure: string | null
}

export interface ResearchResult {
  summary: string
  keyFindings: string[]
  assumptions: string[]
  openQuestions: string[]
  sources: ResearchSource[]
  /** Every web search executed for the run, with how many results it returned. */
  queries: ResearchQuery[]
  limitations: string[]
  durationMs: number
  model: string
}

export interface CreationResult {
  summary: string
  durationMs: number
  attempts: number
  deliverableIds: string[]
}

export interface InspectionStats {
  pageCount?: number
  slideCount?: number
  rowCount?: number
  tableCount?: number
  wordCount: number
  charCount: number
  headings: string[]
}

export interface CheckResult {
  label: string
  passed: boolean
  detail: string
}

export interface FileInspection {
  fileId: string
  fileName: string
  format: DeliverableFormat
  passed: boolean
  stats: InspectionStats
  checks: CheckResult[]
  extractedPreview: string
}

export interface VerificationIssue {
  file: string
  severity: 'high' | 'medium' | 'low'
  issue: string
  fix: string
}

export interface VerificationResult {
  round: number
  verdict: 'PASS' | 'FAIL'
  summary: string
  checkedAt: string
  durationMs: number
  contentChecks: string[]
  deterministicChecks: CheckResult[]
  files: FileInspection[]
  issues: VerificationIssue[]
  requestedFixes: string[]
}

export interface RevisionRound {
  round: number
  startedAt: string
  finishedAt?: string
  durationMs?: number
  reasons: string[]
  files: string[]
}

export interface MissionFileMeta {
  id: string
  runId: string
  name: string
  kind: DeliverableKind
  format: DeliverableFormat
  mimeType: string
  sizeBytes: number
  summary: string
  tags: string[]
  missionTitle: string
  agentId: string
  revision: number
  verified: boolean
  createdAt: string
  previewText?: string
  downloadUrl: string
}

export interface RunError {
  code: string
  message: string
}

export interface MissionRunRecord {
  id: string
  prompt: string
  language: string
  status: RunStage
  progress: number
  title: string
  summary: string
  model: string
  createdAt: string
  startedAt: string | null
  finishedAt: string | null
  durationMs: number | null
  plan: RunPlan | null
  research: ResearchResult | null
  creation: CreationResult | null
  verification: VerificationResult | null
  verificationHistory: VerificationResult[]
  revisions: RevisionRound[]
  events: RunEvent[]
  files: MissionFileMeta[]
  error: RunError | null
}

export interface MissionRunSummary {
  id: string
  title: string
  prompt: string
  status: RunStage
  progress: number
  createdAt: string
  finishedAt: string | null
  durationMs: number | null
  model: string
  deliverableCount: number
  formats: DeliverableFormat[]
  verdict: 'PASS' | 'FAIL' | null
  errorMessage: string | null
}

export function isTerminalStage(status: RunStage): boolean {
  return status === 'completed' || status === 'failed'
}

export function isActiveStage(status: RunStage): boolean {
  return !isTerminalStage(status)
}
