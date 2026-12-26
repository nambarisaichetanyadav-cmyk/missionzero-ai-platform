'use client'

import type { LucideIcon } from 'lucide-react'
import { Ban, CircleAlert, CheckCheck, FileText, Info, Play, Plus, ShieldCheck } from 'lucide-react'
import { TimeAgo } from '@/components/shared/time-ago'
import { agentMap } from '@/lib/demo-data'
import { toneSoft } from '@/lib/tone'
import type { ActivityEvent, ActivityType, Tone } from '@/lib/types'
import { cn } from '@/lib/utils'

const ACTIVITY_META: Record<ActivityType, { icon: LucideIcon; tone: Tone }> = {
  completed: { icon: CheckCheck, tone: 'positive' },
  started: { icon: Play, tone: 'primary' },
  approved: { icon: ShieldCheck, tone: 'positive' },
  rejected: { icon: Ban, tone: 'danger' },
  failed: { icon: CircleAlert, tone: 'danger' },
  created: { icon: Plus, tone: 'neutral' },
  file: { icon: FileText, tone: 'accent' },
  info: { icon: Info, tone: 'neutral' },
}

export function ActivityList({
  events,
  limit,
  className,
}: {
  events: ActivityEvent[]
  limit?: number
  className?: string
}) {
  const visible = typeof limit === 'number' ? events.slice(0, limit) : events

  if (visible.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        No activity yet. Create a task or run a mission to see live events.
      </p>
    )
  }

  return (
    <ol className={cn('divide-y divide-border/70', className)}>
      {visible.map((event) => {
        const meta = ACTIVITY_META[event.type]
        const Icon = meta.icon
        return (
          <li key={event.id} className="flex items-start gap-3.5 py-3.5 first:pt-1 last:pb-0">
            <span
              aria-hidden="true"
              className={cn(
                'mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-xl border',
                toneSoft[meta.tone],
              )}
            >
              <Icon className="size-3.5" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-sm font-medium text-foreground/95">{event.title}</p>
                <TimeAgo iso={event.at} className="shrink-0 font-mono text-[10px] tracking-[0.08em] text-muted-foreground uppercase" />
              </div>
              <p className="mt-0.5 text-[13px] leading-relaxed text-muted-foreground">{event.description}</p>
              {event.agentId ? (
                <p className="mt-1.5 font-mono text-[10px] tracking-[0.14em] text-muted-foreground/80 uppercase">
                  {agentMap[event.agentId].name}
                </p>
              ) : null}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
