import { sql } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'

let rateLimitSchemaReady: Promise<void> | null = null

function extractPgCode(error: unknown): string | null {
  const rec = (error && typeof error === 'object' ? error : {}) as {
    code?: unknown
    cause?: { code?: unknown }
  }
  if (typeof rec.code === 'string') return rec.code
  if (typeof rec.cause?.code === 'string') return rec.cause.code
  return null
}

async function ensureRateLimitSchema(): Promise<void> {
  if (!rateLimitSchemaReady) {
    rateLimitSchemaReady = (async () => {
      try {
        await db.execute(sql`SELECT "key", "count", "reset_at" FROM "rate_limits" LIMIT 0`)
        return
      } catch {
        // Fall through to idempotent table creation.
      }
      try {
        await db.execute(sql`
          CREATE TABLE IF NOT EXISTS "rate_limits" (
            "key" text PRIMARY KEY NOT NULL,
            "count" integer NOT NULL DEFAULT 1,
            "reset_at" timestamp with time zone NOT NULL
          )
        `)
      } catch (err) {
        const code = extractPgCode(err)
        // Concurrent CREATE TABLE IF NOT EXISTS race on cold start (pg_type_typname_nsp_index).
        if (code !== '23505' && code !== '42P07') throw err
      }
      await db
        .execute(sql`CREATE INDEX IF NOT EXISTS "rate_limits_reset_at_idx" ON "rate_limits" ("reset_at" ASC)`)
        .catch(() => {})
    })().catch((err) => {
      rateLimitSchemaReady = null
      throw err
    })
  }
  await rateLimitSchemaReady
}

export interface RateLimitResult {
  allowed: boolean
  limit: number
  remaining: number
  retryAfterSec: number
}

/**
 * Atomic fixed-window rate limiter backed by Neon PostgreSQL so limits are
 * shared across all serverless function instances on Vercel.
 * Fails open if Postgres is temporarily unreachable so valid traffic is never
 * bricked by a transient database blip.
 */
export async function checkRateLimit(input: {
  bucket: string
  userId: string
  limit: number
  windowSec: number
}): Promise<RateLimitResult> {
  const safeLimit = Math.max(1, Math.floor(input.limit))
  const safeWindowSec = Math.max(1, Math.floor(input.windowSec))
  const key = `${input.bucket}:${input.userId}`

  try {
    await ensureRateLimitSchema()
    const now = new Date()
    const nextReset = new Date(now.getTime() + safeWindowSec * 1000)

    const result = await db.execute(sql`
      INSERT INTO "rate_limits" ("key", "count", "reset_at")
      VALUES (${key}, 1, ${nextReset.toISOString()}::timestamptz)
      ON CONFLICT ("key") DO UPDATE SET
        "count" = CASE
          WHEN "rate_limits"."reset_at" <= ${now.toISOString()}::timestamptz THEN 1
          ELSE "rate_limits"."count" + 1
        END,
        "reset_at" = CASE
          WHEN "rate_limits"."reset_at" <= ${now.toISOString()}::timestamptz THEN ${nextReset.toISOString()}::timestamptz
          ELSE "rate_limits"."reset_at"
        END
      RETURNING "count", "reset_at"
    `)

    // Opportunistic cleanup (~1% of calls) keeps the table tiny with zero cron jobs.
    if (Math.random() < 0.01) {
      void db
        .execute(sql`DELETE FROM "rate_limits" WHERE "reset_at" <= ${now.toISOString()}::timestamptz`)
        .catch(() => {})
    }

    const row = (result as { rows?: Array<{ count?: unknown; reset_at?: unknown }> }).rows?.[0]
    const count = Number(row?.count ?? 1)
    const resetAtRaw = row?.reset_at
    const resetMs = resetAtRaw instanceof Date ? resetAtRaw.getTime() : Date.parse(String(resetAtRaw ?? nextReset.toISOString()))
    const retryAfterSec = Math.max(1, Math.ceil((Number.isFinite(resetMs) ? resetMs - now.getTime() : safeWindowSec * 1000) / 1000))
    const remaining = Math.max(0, safeLimit - count)

    return {
      allowed: count <= safeLimit,
      limit: safeLimit,
      remaining,
      retryAfterSec,
    }
  } catch (error) {
    const code = extractPgCode(error)
    console.warn(`[missionzero] Rate limit check skipped (${code ?? 'db_error'}) — failing open.`)
    return {
      allowed: true,
      limit: safeLimit,
      remaining: safeLimit,
      retryAfterSec: safeWindowSec,
    }
  }
}

/** Standard HTTP 429 response with safe Retry-After and X-RateLimit headers. */
export function rateLimitExceededResponse(result: RateLimitResult, label: string): NextResponse {
  return NextResponse.json(
    {
      ok: false,
      error: 'rate_limited',
      message: `Too many ${label} requests. Please wait ${result.retryAfterSec}s and try again.`,
    },
    {
      status: 429,
      headers: {
        'Cache-Control': 'no-store',
        'Retry-After': String(result.retryAfterSec),
        'X-RateLimit-Limit': String(result.limit),
        'X-RateLimit-Remaining': '0',
      },
    },
  )
}
