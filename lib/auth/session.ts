import { auth, currentUser } from '@clerk/nextjs/server'
import { eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { users } from '@/lib/db/schema'

/**
 * Returns the authenticated Clerk user id, or null when unauthenticated.
 * Never trust a user id supplied in a request body, query string, or header.
 */
export async function requireUserId(): Promise<string | null> {
  const { userId } = await auth()
  return userId ?? null
}

/**
 * Ensures a local `users` row exists for the authenticated Clerk user so foreign
 * keys on `mission_runs`, `mission_files`, and `tasks` are always satisfied
 * without requiring webhooks or extra paid infrastructure.
 */
export async function ensureUserRecord(userId: string): Promise<void> {
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.id, userId)).limit(1)
  if (existing) return

  let email: string | null = null
  let name: string | null = null
  let imageUrl: string | null = null

  try {
    const clerkUser = await currentUser()
    if (clerkUser && clerkUser.id === userId) {
      email =
        clerkUser.primaryEmailAddress?.emailAddress ??
        clerkUser.emailAddresses[0]?.emailAddress ??
        null
      const fullName = [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(' ').trim()
      name = fullName || clerkUser.username || null
      imageUrl = clerkUser.imageUrl || null
    }
  } catch (error) {
    console.warn('[auth] Could not load Clerk profile during user sync:', error instanceof Error ? error.message : error)
  }

  const now = new Date().toISOString()
  await db
    .insert(users)
    .values({ id: userId, email, name, imageUrl, createdAt: now, updatedAt: now })
    .onConflictDoNothing({ target: users.id })
}

/** Standard JSON 401 response for protected API routes. */
export function unauthorizedResponse(): NextResponse {
  return NextResponse.json(
    { ok: false, error: 'unauthorized', message: 'Sign in to access your workspace.' },
    { status: 401, headers: { 'Cache-Control': 'no-store' } },
  )
}
