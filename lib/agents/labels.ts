import type { AgentId, Tone } from '@/lib/types'
import type { AgentRole, DeliverableFormat, RunStage } from './types'

export const RUN_STAGE_LABEL: Record<RunStage, string> = {
  received: 'Task received',
  planning: 'Planning',
  research: 'Researching',
  creation: 'Creating',
  verification: 'Verifying',
  revising: 'Revising',
  completed: 'Completed',
  failed: 'Failed',
}

export const RUN_STAGE_TONE: Record<RunStage, Tone> = {
  received: 'neutral',
  planning: 'primary',
  research: 'accent',
  creation: 'primary',
  verification: 'warning',
  revising: 'warning',
  completed: 'positive',
  failed: 'danger',
}

export const AGENT_ROLE_LABEL: Record<AgentRole, string> = {
  orchestrator: 'Orchestrator',
  research: 'Research Agent',
  creation: 'Creation Agent',
  verification: 'Verification Agent',
}

/** Maps an agent role to the existing agent display identity used by the shell. */
export const ROLE_TO_AGENT_ID: Record<AgentRole, AgentId> = {
  orchestrator: 'document',
  research: 'research',
  creation: 'document',
  verification: 'verification',
}

export const FORMAT_LABEL: Record<DeliverableFormat, string> = {
  pdf: 'PDF',
  docx: 'DOCX',
  pptx: 'PPTX',
  md: 'Markdown',
  txt: 'Text',
  csv: 'CSV',
}

export const MIME_TYPE: Record<DeliverableFormat, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  md: 'text/markdown; charset=utf-8',
  txt: 'text/plain; charset=utf-8',
  csv: 'text/csv; charset=utf-8',
}

export function formatBytes(bytes: number): number {
  return Math.max(1, Math.round(bytes / 1024))
}
