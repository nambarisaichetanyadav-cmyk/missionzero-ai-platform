'use client'

import { BrandMark } from '@/components/shared/brand'
import { Badge } from '@/components/ui/badge'

const PASS_NAMES = ['Orchestrator', 'Research Agent', 'Creation Agent', 'Verification Agent'] as const

/** Shown in the conversation while the run is being created on the server. */
export function PlanningIndicator({ prompt }: { prompt: string }) {
  return (
    <>
      <li className="flex flex-col items-end gap-1.5 animate-in fade-in duration-200">
        <div className="max-w-[92%] rounded-2xl rounded-br-md border border-primary/25 bg-primary/12 px-4 py-3 text-sm leading-relaxed text-foreground/95">
          {prompt}
        </div>
        <span className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">You · just now</span>
      </li>

      <li className="flex gap-3" role="status" aria-live="polite">
        <BrandMark className="mt-0.5 size-7 animate-pulse text-foreground" />
        <div className="min-w-0 flex-1 rounded-2xl rounded-tl-md border border-border bg-elevated/40 px-4 py-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium">MissionZero</span>
            <span className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">Gemini × Sarvam</span>
            <Badge tone="primary" dot pulse className="ml-auto">
              Starting
            </Badge>
          </div>
          <p className="mt-2 text-sm leading-relaxed">
            Saving the task to Execution History and handing it to the Orchestrator. Live status appears here as soon as the
            run is stored.
          </p>
          <ol className="mt-3 flex flex-wrap items-center gap-1.5">
            {PASS_NAMES.map((name, index) => (
              <li
                key={name}
                className="inline-flex items-center gap-2 rounded-full border border-border bg-background/40 px-2.5 py-1 text-[11px] text-muted-foreground"
              >
                <span className="nums font-mono text-[10px] text-accent">{String(index + 1).padStart(2, '0')}</span>
                {name}
              </li>
            ))}
          </ol>
        </div>
      </li>
    </>
  )
}
