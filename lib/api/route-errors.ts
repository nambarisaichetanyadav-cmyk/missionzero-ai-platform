import { NextResponse } from 'next/server'

interface StorageErrorLike {
  code?: unknown
  message?: unknown
}

function readError(error: unknown): { code: string | null; message: string } {
  const record = (error && typeof error === 'object' ? error : {}) as StorageErrorLike
  const code = typeof record.code === 'string' ? record.code : null
  const message =
    typeof record.message === 'string' && record.message
      ? record.message
      : error instanceof Error
        ? error.message
        : String(error)
  return { code, message }
}

export function logStorageError(context: string, error: unknown): void {
  const { code, message } = readError(error)
  console.error(`[missionzero] ${context}:${code ? ` (${code})` : ''} ${message}`)
}

function isMissingSchemaError(error: unknown): boolean {
  const { code, message } = readError(error)
  return (
    code === '42P01' ||
    code === '42703' ||
    /relation .* does not exist|column .* does not exist/i.test(message)
  )
}

/** Maps a storage failure from an API route to a safe JSON response. */
export function routeErrorResponse(error: unknown, context: string, fallback: string): NextResponse {
  logStorageError(context, error)
  const message = isMissingSchemaError(error)
    ? 'The Postgres tables are not set up yet. Run the SQL files in lib/db/migrations in filename order, then try again.'
    : fallback
  return NextResponse.json(
    { ok: false, error: 'database_error', message },
    { status: 500, headers: { 'Cache-Control': 'no-store' } },
  )
}
