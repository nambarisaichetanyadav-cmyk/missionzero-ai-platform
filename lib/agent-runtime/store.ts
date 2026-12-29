import type { MissionFileMeta, MissionRunRecord, MissionRunSummary } from '@/lib/agents/types'
import * as postgresStore from './store-postgres'
import type { GeneratedFileDownload, GeneratedFileInput } from './store-types'

export type { GeneratedFileDownload, GeneratedFileInput, StorageDriver } from './store-types'

/**
 * MissionZero persists workspace data in Postgres (Neon). Runs, their event
 * logs and generated files are written through the shared Drizzle pool, scoped
 * strictly to the owning Clerk user id.
 */
export function getStorageDriver(): 'postgres' {
  return 'postgres'
}

export function createRun(input: { userId: string; prompt: string; language: string }): Promise<string> {
  return postgresStore.createRun(input)
}

export function loadRun(id: string, userId: string): Promise<MissionRunRecord | null> {
  return postgresStore.loadRun(id, userId)
}

export function saveRun(record: MissionRunRecord, userId: string): Promise<void> {
  return postgresStore.saveRun(record, userId)
}

export function failRunIfActive(runId: string, userId: string, code: string, message: string): Promise<void> {
  return postgresStore.failRunIfActive(runId, userId, code, message)
}

export function saveGeneratedFile(input: GeneratedFileInput): Promise<void> {
  return postgresStore.saveGeneratedFile(input)
}

export function setRunFilesVerified(runId: string, userId: string, verified: boolean): Promise<void> {
  return postgresStore.setRunFilesVerified(runId, userId, verified)
}

export function listRuns(userId: string, limit?: number): Promise<MissionRunSummary[]> {
  return postgresStore.listRuns(userId, limit)
}

export function listFiles(userId: string, limit?: number, includePreview?: boolean): Promise<MissionFileMeta[]> {
  return postgresStore.listFiles(userId, limit, includePreview)
}

export function getFileForDownload(id: string, userId: string): Promise<GeneratedFileDownload | null> {
  return postgresStore.getFileForDownload(id, userId)
}
