'use client'

import { useEffect, useRef } from 'react'
import { CircleCheck, CircleDot, CircleX, TriangleAlert } from 'lucide-react'
import { Panel, PanelHeading } from '@/components/ui/panel'
import { AGENT_ROLE_LABEL, RUN_STAGE_LABEL } from '@/lib/agents/labels'
import type { MissionRunRecord, RunEventKind } from '@/lib/agents/types'
import { formatTime } from '@/lib/format'
import { toneText } from '@/lib/tone'
import type { Tone } from '@/lib/types'
import { cn } from '@/lib/utils'

const KIND_META: Record<RunEventKind, { icon: typeof CircleDot; tone: Tone }> = {
  info: { icon: CircleDot, tone: 'neutral' },
  stage: { icon: CircleDot, tone: 'accent' },
  success: { icon: CircleCheck, tone: 'positive' },
  warning: { icon: TriangleAlert, tone: 'warning' },
  error: { icon: CircleX, tone: 'danger' },
}

export function MissionTimeline({ run }: { run: MissionRunRecord }) {
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const node = scrollRef.current
    if (node) node.scrollTop = node.scrollHeight
  }, [run.events.length, run.id])

  return (
    <Panel className="flex flex-col p-5 sm:p-6">
      <PanelHeading
        eyebrow="Live timeline"
        title="Execution log"
        description="A saved record of what the Orchestrator and agents actually did, with the server time of each event."
      />
      <div
        ref={scrollRef}
        className="mt-4 max-h-72 min-h-40 flex-1 overflow-y-auto pr-1"
        role="log"
        aria-live="polite"
        aria-label="Run execution log"
      >
        {run.events.length === 0 ? (
          <p className="px-2 py-2 text-xs leading-relaxed text-muted-foreground">No execution events recorded yet.</p>
        ) : (
          <ol className="space-y-0.5">
            {run.events.map((event) => {
              const meta = KIND_META[event.kind]
              const Icon = meta.icon
              return (
                <li
                  key={event.seq}
                  className="flex items-start gap-2.5 rounded-lg px-2 py-2 transition-colors hover:bg-elevated/40 animate-in fade-in slide-in-from-bottom-1 duration-300"
                >
                  <span className="nums w-9 shrink-0 pt-px font-mono text-[10px] text-muted-foreground/80">
                    {formatTime(event.at)}
                  </span>
                  <Icon aria-hidden="true" className={cn('mt-0.5 size-3.5 shrink-0', toneText[meta.tone])} />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs leading-relaxed text-foreground/85">{event.message}</p>
                    <p className="mt-0.5 font-mono text-[9px] tracking-[0.12em] text-muted-foreground/70 uppercase">
                      {AGENT_ROLE_LABEL[event.agent]} · {RUN_STAGE_LABEL[event.stage]}
                    </p>
                  </div>
                </li>
              )
            })}
          </ol>
        )}
      </div>
    </Panel>
  )
}
