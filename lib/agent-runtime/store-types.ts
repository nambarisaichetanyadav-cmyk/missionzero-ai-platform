import type { DeliverableFormat, DeliverableKind, FileInspection } from '@/lib/agents/types'

export interface GeneratedFileInput {
  id: string
  userId: string
  runId: string
  position: number
  name: string
  kind: DeliverableKind
  format: DeliverableFormat
  mimeType: string
  sizeBytes: number
  contentBase64: string
  previewText: string
  summary: string
  tags: string[]
  missionTitle: string
  agentId: string
  revision: number
  inspection: FileInspection | null
}

export interface GeneratedFileDownload {
  name: string
  mimeType: string
  buffer: Buffer
}

export type StorageDriver = 'postgres'
