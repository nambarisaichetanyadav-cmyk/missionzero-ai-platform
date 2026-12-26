'use client'

import { usePathname } from 'next/navigation'

/**
 * Remounts each route so the CSS `rise` entrance replays on navigation.
 * The global prefers-reduced-motion rule neutralises it for users who ask
 * for less motion, and it renders identical markup on the server and client.
 */
export function PageTransition({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()

  return (
    <div key={pathname} className="animate-rise">
      {children}
    </div>
  )
}
