import { randomUUID } from 'node:crypto'
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { missionFiles, missionRuns, type MissionFileRow, type MissionRunRow } from '@/lib/db/schema'
import { environmentModelLabel } from '@/lib/ai/provider'
import type {
  DeliverableFormat,
  FileInspection,
  MissionFileMeta,
  MissionRunRecord,
  MissionRunSummary,
} from '@/lib/agents/types'
import type { GeneratedFileDownload, GeneratedFileInput } from './store-types'

const DETAIL_PREVIEW_CHARS = 4000
const LIST_PREVIEW_CHARS = 600

// Metadata without previewText for instant dashboard, studio, and analytics loads.
const fileSummaryColumns = {
  id: missionFiles.id,
  userId: missionFiles.userId,
  runId: missionFiles.runId,
  position: missionFiles.position,
  name: missionFiles.name,
  kind: missionFiles.kind,
  format: missionFiles.format,
  mimeType: missionFiles.mimeType,
  sizeBytes: missionFiles.sizeBytes,
  summary: missionFiles.summary,
  tags: missionFiles.tags,
  missionTitle: missionFiles.missionTitle,
  agentId: missionFiles.agentId,
  revision: missionFiles.revision,
  verified: missionFiles.verified,
  inspection: missionFiles.inspection,
  createdAt: missionFiles.createdAt,
}

// Everything except the stored bytes, so list and poll responses stay small.
const fileMetaColumns = {
  ...fileSummaryColumns,
  previewText: missionFiles.previewText,
}

type FileMetaRow = Omit<MissionFileRow, 'contentBase64'>

function toIso(value: string | Date | null | undefined): string | null {
  if (!value) return null
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

function rowToFileMeta(row: FileMetaRow, previewChars: number | null): MissionFileMeta {
  return {
    id: row.id,
    runId: row.runId,
    name: row.name,
    kind: row.kind,
    format: row.format,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    summary: row.summary,
    tags: Array.isArray(row.tags) ? row.tags : [],
    missionTitle: row.missionTitle,
    agentId: row.agentId,
    revision: row.revision,
    verified: row.verified,
    createdAt: toIso(row.createdAt) ?? new Date().toISOString(),
    previewText: previewChars === null ? undefined : (row.previewText ?? '').slice(0, previewChars),
    downloadUrl: `/api/files/${row.id}/download`,
  }
}

function rowToRun(row: MissionRunRow, files: FileMetaRow[]): MissionRunRecord {
  return {
    id: row.id,
    prompt: row.prompt,
    language: row.language,
    status: row.status,
    progress: row.progress,
    title: row.title,
    summary: row.summary,
    model: row.model,
    createdAt: toIso(row.createdAt) ?? new Date().toISOString(),
    startedAt: toIso(row.startedAt),
    finishedAt: toIso(row.finishedAt),
    durationMs: row.durationMs,
    plan: row.plan ?? null,
    research: row.research ?? null,
    creation: row.creation ?? null,
    verification: row.verification ?? null,
    verificationHistory: row.verificationHistory ?? [],
    revisions: row.revisions ?? [],
    events: (row.events ?? []).slice().sort((a, b) => a.seq - b.seq),
    files: files.map((file) => rowToFileMeta(file, DETAIL_PREVIEW_CHARS)),
    error:
      row.errorCode || row.errorMessage
        ? { code: row.errorCode ?? 'error', message: row.errorMessage ?? 'The run failed.' }
        : null,
  }
}

export async function createRun(input: { userId: string; prompt: string; language: string }): Promise<string> {
  const id = `run_${randomUUID().replace(/-/g, '').slice(0, 16)}`
  const at = new Date().toISOString()

  await db.insert(missionRuns).values({
    id,
    userId: input.userId,
    prompt: input.prompt,
    language: input.language,
    status: 'received',
    progress: 0,
    title: '',
    summary: '',
    model: environmentModelLabel(),
    plan: null,
    research: null,
    creation: null,
    verification: null,
    verificationHistory: [],
    revisions: [],
    events: [
      {
        seq: 1,
        at,
        stage: 'received',
        agent: 'orchestrator',
        kind: 'stage',
        message: 'Task received and saved to execution history.',
      },
    ],
    attempts: 0,
    errorCode: null,
    errorMessage: null,
    createdAt: at,
    startedAt: null,
    finishedAt: null,
    durationMs: null,
  })

  return id
}

export async function loadRun(id: string, userId: string): Promise<MissionRunRecord | null> {
  const [row] = await db
    .select()
    .from(missionRuns)
    .where(and(eq(missionRuns.id, id), eq(missionRuns.userId, userId)))
    .limit(1)
  if (!row) return null

  const files = (await db
    .select(fileMetaColumns)
    .from(missionFiles)
    .where(and(eq(missionFiles.runId, id), eq(missionFiles.userId, userId)))
    .orderBy(asc(missionFiles.position), asc(missionFiles.createdAt))) as FileMetaRow[]

  return rowToRun(row, files)
}

export async function saveRun(record: MissionRunRecord, userId: string): Promise<void> {
  await db
    .update(missionRuns)
    .set({
      status: record.status,
      progress: record.progress,
      title: record.title,
      summary: record.summary,
      model: record.model,
      plan: record.plan,
      research: record.research,
      creation: record.creation,
      verification: record.verification,
      verificationHistory: record.verificationHistory,
      revisions: record.revisions,
      events: record.events,
      attempts: record.creation?.attempts ?? 0,
      errorCode: record.error?.code ?? null,
      errorMessage: record.error?.message ?? null,
      startedAt: record.startedAt,
      finishedAt: record.finishedAt,
      durationMs: record.durationMs,
    })
    .where(and(eq(missionRuns.id, record.id), eq(missionRuns.userId, userId)))
}

/** Best-effort terminal failure used when the orchestrator itself crashes. */
export async function failRunIfActive(runId: string, userId: string, code: string, message: string): Promise<void> {
  try {
    const record = await loadRun(runId, userId)
    if (!record || record.status === 'completed' || record.status === 'failed') return
    const now = new Date().toISOString()
    record.status = 'failed'
    record.error = { code, message }
    record.finishedAt = now
    record.durationMs = record.startedAt ? Date.parse(now) - Date.parse(record.startedAt) : null
    record.events = [
      ...record.events,
      {
        seq: record.events.length + 1,
        at: now,
        stage: 'failed',
        agent: 'orchestrator',
        kind: 'error',
        message: `Run failed: ${message}`,
      },
    ]
    await saveRun(record, userId)
  } catch (error) {
    console.error('[missionzero] Could not persist run failure:', error instanceof Error ? error.message : error)
  }
}

export async function saveGeneratedFile(input: GeneratedFileInput): Promise<void> {
  const { id, userId, ...fields } = {
    id: input.id,
    userId: input.userId,
    runId: input.runId,
    position: input.position,
    name: input.name,
    kind: input.kind,
    format: input.format,
    mimeType: input.mimeType,
    sizeBytes: input.sizeBytes,
    contentBase64: input.contentBase64,
    previewText: input.previewText,
    summary: input.summary,
    tags: input.tags,
    missionTitle: input.missionTitle,
    agentId: input.agentId,
    revision: input.revision,
    verified: false,
    inspection: input.inspection as FileInspection | null,
    createdAt: new Date().toISOString(),
  }

  await db
    .insert(missionFiles)
    .values({ id, userId, ...fields })
    .onConflictDoUpdate({
      target: missionFiles.id,
      set: fields,
      setWhere: eq(missionFiles.userId, userId),
    })
}

export async function setRunFilesVerified(runId: string, userId: string, verified: boolean): Promise<void> {
  await db
    .update(missionFiles)
    .set({ verified })
    .where(and(eq(missionFiles.runId, runId), eq(missionFiles.userId, userId)))
}

export async function listRuns(userId: string, limit = 60): Promise<MissionRunSummary[]> {
  const rows = await db
    .select({
      id: missionRuns.id,
      title: missionRuns.title,
      prompt: missionRuns.prompt,
      status: missionRuns.status,
      progress: missionRuns.progress,
      createdAt: missionRuns.createdAt,
      finishedAt: missionRuns.finishedAt,
      durationMs: missionRuns.durationMs,
      model: missionRuns.model,
      errorMessage: missionRuns.errorMessage,
      verdict: sql<string | null>`${missionRuns.verification}->>'verdict'`,
    })
    .from(missionRuns)
    .where(eq(missionRuns.userId, userId))
    .orderBy(desc(missionRuns.createdAt))
    .limit(limit)

  const ids = rows.map((row) => row.id)
  const files: Array<{ id: string; runId: string; format: DeliverableFormat }> =
    ids.length > 0
      ? await db
          .select({ id: missionFiles.id, runId: missionFiles.runId, format: missionFiles.format })
          .from(missionFiles)
          .where(and(inArray(missionFiles.runId, ids), eq(missionFiles.userId, userId)))
          .orderBy(asc(missionFiles.position))
      : []

  const formatsByRun = new Map<string, DeliverableFormat[]>()
  for (const file of files) {
    formatsByRun.set(file.runId, [...(formatsByRun.get(file.runId) ?? []), file.format])
  }

  return rows.map((row) => {
    const formats = formatsByRun.get(row.id) ?? []
    const verdictRaw = row.verdict
    return {
      id: row.id,
      title: row.title || 'Untitled run',
      prompt: row.prompt,
      status: row.status,
      progress: row.progress,
      createdAt: toIso(row.createdAt) ?? new Date().toISOString(),
      finishedAt: toIso(row.finishedAt),
      durationMs: row.durationMs,
      model: row.model,
      deliverableCount: formats.length,
      formats,
      verdict: verdictRaw === 'PASS' || verdictRaw === 'FAIL' ? verdictRaw : null,
      errorMessage: row.errorMessage,
    } satisfies MissionRunSummary
  })
}

export async function listFiles(userId: string, limit = 200, includePreview = true): Promise<MissionFileMeta[]> {
  if (!includePreview) {
    const rows = await db
      .select(fileSummaryColumns)
      .from(missionFiles)
      .where(eq(missionFiles.userId, userId))
      .orderBy(desc(missionFiles.createdAt))
      .limit(limit)

    return rows.map((row) => rowToFileMeta({ ...row, previewText: '' } as FileMetaRow, null))
  }

  const rows = (await db
    .select(fileMetaColumns)
    .from(missionFiles)
    .where(eq(missionFiles.userId, userId))
    .orderBy(desc(missionFiles.createdAt))
    .limit(limit)) as FileMetaRow[]

  return rows.map((row) => rowToFileMeta(row, LIST_PREVIEW_CHARS))
}

export async function getFileForDownload(id: string, userId: string): Promise<GeneratedFileDownload | null> {
  const [row] = await db
    .select({
      name: missionFiles.name,
      mimeType: missionFiles.mimeType,
      contentBase64: missionFiles.contentBase64,
    })
    .from(missionFiles)
    .where(and(eq(missionFiles.id, id), eq(missionFiles.userId, userId)))
    .limit(1)

  if (!row || !row.contentBase64) return null
  return { name: row.name, mimeType: row.mimeType, buffer: Buffer.from(row.contentBase64, 'base64') }
}
