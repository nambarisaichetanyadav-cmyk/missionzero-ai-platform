'use client'

import { useAuth } from '@clerk/nextjs'
import { useEffect, useRef } from 'react'

/**
 * Forces a clean full-page navigation after Clerk finishes sign-in or sign-up
 * so the new session cookie is immediately present for Next.js middleware,
 * server components, and SWR hooks — avoiding a stuck screen until manual reload.
 */
export function AuthSessionRedirect({ to = '/' }: { to?: string }) {
  const { isLoaded, userId } = useAuth()
  const redirectedRef = useRef(false)

  useEffect(() => {
    if (!isLoaded || !userId || redirectedRef.current) return
    redirectedRef.current = true
    const safeTarget = to.startsWith('/') && !to.startsWith('//') ? to : '/'
    window.location.replace(safeTarget)
  }, [isLoaded, userId, to])

  return null
}
