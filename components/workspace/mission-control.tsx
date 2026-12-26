'use client'

import { useEffect, useState } from 'react'
import { Timer } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Eyebrow, Panel } from '@/components/ui/panel'
import { Progress } from '@/components/ui/progress'
import { RUN_STAGE_LABEL, RUN_STAGE_TONE } from '@/lib/agents/labels'
import { isTerminalStage, type MissionRunRecord } from '@/lib/agents/types'
import { formatClock, formatDateTime } from '@/lib/format'

function useElapsedMs(run: MissionRunRecord): number {
  const [now, setNow] = useState<number>(() => Date.now())
  const finished = isTerminalStage(run.status)

  useEffect(() => {
    if (finished) return
    setNow(Date.now())
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [finished, run.id])

  if (finished && typeof run.durationMs === 'number') return run.durationMs
  if (!run.startedAt) return 0
  return Math.max(0, now - Date.parse(run.startedAt))
}

function progressNote(run: MissionRunRecord): string {
  const steps = run.plan?.steps ?? []
  const activeIndex = steps.findIndex((step) => step.status === 'running')
  if (activeIndex >= 0) {
    return `Step ${activeIndex + 1} of ${steps.length} — ${steps[activeIndex].title}`
  }
  if (run.status === 'completed') {
    return `All ${steps.length} steps finished. The verified files are ready below.`
  }
  if (run.status === 'failed') {
    return run.error?.message ?? 'The run stopped before finishing.'
  }
  if (run.status === 'received') return 'Saved to execution history. Waiting for the Orchestrator to start.'
  if (run.status === 'planning') return 'The Orchestrator is building the plan and assigning responsibilities.'
  if (run.status === 'revising') return 'Verification failed, so the Creation Agent is revising the files.'
  return 'Working…'
}

export function MissionControl({ run }: { run: MissionRunRecord }) {
  const elapsedMs = useElapsedMs(run)
  const steps = run.plan?.steps ?? []
  const agentCount = new Set(steps.map((step) => step.agent)).size
  const progress = Math.max(0, Math.min(100, run.progress))
  const active = !isTerminalStage(run.status)
  const progressTone =
    run.status === 'completed' ? 'positive' : run.status === 'failed' ? 'danger' : 'primary'

  return (
    <Panel className="overflow-hidden">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-accent/70 to-transparent"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-16 size-56 rounded-full bg-[radial-gradient(circle,var(--primary),transparent_70%)] opacity-20 blur-3xl"
      />
      <div className="hud-grid pointer-events-none absolute inset-x-0 top-0 h-24 opacity-50 [mask-image:linear-gradient(to_bottom,black,transparent)]" />
      <div className="relative space-y-5 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Eyebrow>Mission control</Eyebrow>
            <Badge tone={RUN_STAGE_TONE[run.status]} dot pulse={active}>
              {RUN_STAGE_LABEL[run.status]}
            </Badge>
            <Badge tone="neutral">{run.model || 'Gemini + Sarvam'} · server run</Badge>
          </div>
          <span className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
            {formatDateTime(run.createdAt)}
          </span>
        </div>

        <div className="space-y-2">
          <h2 className="text-xl leading-snug font-medium tracking-tight text-balance sm:text-2xl">
            {run.title || 'Planning the mission'}
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {run.plan
              ? `${steps.length} steps · ${agentCount} agents · planned by the Orchestrator, executed by the Research, Creation and Verification Agents as a two-model team — Gemini AI drafts, Sarvam AI reviews and finalises (${run.model || 'Gemini + Sarvam'}).`
              : `The Orchestrator will break your instruction into requirements and deliverables, then run the Research, Creation and Verification Agents as a two-model team — Gemini AI drafts, Sarvam AI reviews and finalises (${run.model || 'starting'}).`}
          </p>
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-3 font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
            <span className="flex items-center gap-1.5">
              <Timer aria-hidden="true" className="size-3" />
              {formatClock(elapsedMs)} elapsed · real time
            </span>
            <span className="nums text-foreground/80">{progress}%</span>
          </div>
          <Progress
            value={progress}
            tone={progressTone}
            label="Run progress"
          />
          <p className="text-xs leading-relaxed text-muted-foreground">{progressNote(run)}</p>
        </div>
      </div>
    </Panel>
  )
}
