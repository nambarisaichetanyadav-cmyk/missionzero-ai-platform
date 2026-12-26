'use client'

import { formatDateTime, relativeTime } from '@/lib/format'
import { cn } from '@/lib/utils'

/**
 * Relative times depend on the clock, so the server and client can disagree by
 * a second on first paint. suppressHydrationWarning keeps that harmless.
 */
export function TimeAgo({ iso, className }: { iso: string; className?: string }) {
  return (
    <time
      dateTime={iso}
      title={formatDateTime(iso)}
      suppressHydrationWarning
      className={cn('nums whitespace-nowrap', className)}
    >
      {relativeTime(iso)}
    </time>
  )
}
