'use client'

import Link from 'next/link'
import { ArrowRight, MessageSquareText, Pause, Play, Sparkles, Timer } from 'lucide-react'
import { useMission } from '@/components/providers/mission-provider'
import { AgentChip } from '@/components/shared/brand'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Eyebrow, Panel } from '@/components/ui/panel'
import { Progress } from '@/components/ui/progress'
import { RUN_STAGE_LABEL, RUN_STAGE_TONE } from '@/lib/agents/labels'
import { isTerminalStage } from '@/lib/agents/types'
import { formatClock } from '@/lib/format'
import { useRuns } from '@/lib/hooks/use-mission-run'
import { getActiveStep, getMissionProgress } from '@/lib/mission-factory'
import { missionStatusTone } from '@/lib/tone'
import { cn } from '@/lib/utils'

const STEP_DOT: Record<string, string> = {
  done: 'bg-accent shadow-[0_0_10px_0_var(--accent)]',
  active: 'bg-primary shadow-[0_0_12px_0_var(--primary)] animate-pulse',
  queued: 'bg-white/12',
  skipped: 'bg-white/12',
}

export function LiveMissionCard() {
  const { mission, pauseMission, resumeMission } = useMission()
  const { runs } = useRuns()
  const latestRun = runs[0] ?? null

  if (mission.steps.length === 0) {
    if (latestRun) {
      const active = !isTerminalStage(latestRun.status)
      return (
        <Panel className="relative flex h-full flex-col justify-between gap-6 overflow-hidden p-5 sm:p-6">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-16 -right-12 size-40 rounded-full bg-[radial-gradient(circle,var(--primary),transparent_70%)] opacity-20 blur-2xl"
          />
          <div className="relative space-y-4">
            <div className="flex items-center justify-between gap-3">
              <Eyebrow>{active ? 'Mission in flight' : 'Latest mission'}</Eyebrow>
              <Badge tone={RUN_STAGE_TONE[latestRun.status]} dot pulse={active}>
                {RUN_STAGE_LABEL[latestRun.status]}
              </Badge>
            </div>
            <div className="space-y-2">
              <h2 className="text-lg leading-snug font-medium tracking-tight text-balance sm:text-xl">
                {latestRun.title || 'Untitled run'}
              </h2>
              <p className="line-clamp-3 text-xs leading-relaxed text-muted-foreground">{latestRun.prompt}</p>
            </div>
            <div className="space-y-2.5">
              <div className="flex items-center justify-between font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
                <span className="flex items-center gap-1.5">
                  <Timer aria-hidden="true" className="size-3" />
                  {typeof latestRun.durationMs === 'number' ? formatClock(latestRun.durationMs) : active ? 'running' : '—'}
                </span>
                <span className="nums text-foreground/80">{latestRun.progress}%</span>
              </div>
              <Progress
                value={latestRun.progress}
                tone={latestRun.status === 'completed' ? 'positive' : latestRun.status === 'failed' ? 'danger' : 'primary'}
                label="Mission progress"
              />
            </div>
          </div>
          <div className="relative flex flex-wrap items-center gap-2">
            <Link href="/chat" className={buttonVariants({ variant: 'glass', size: 'sm' })}>
              <MessageSquareText />
              MissionZero Chat
            </Link>
            <Link
              href={`/workspace?run=${latestRun.id}`}
              className={cn(buttonVariants({ variant: 'primary', size: 'sm' }), 'ml-auto')}
            >
              {active ? 'Watch live' : 'Open run'}
              <ArrowRight />
            </Link>
          </div>
        </Panel>
      )
    }

    return (
      <Panel className="relative flex h-full flex-col justify-between gap-6 overflow-hidden p-5 sm:p-6">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 -right-12 size-40 rounded-full bg-[radial-gradient(circle,var(--accent),transparent_70%)] opacity-15 blur-2xl"
        />
        <div className="relative space-y-3">
          <div className="flex items-center justify-between gap-3">
            <Eyebrow>Latest mission</Eyebrow>
            <Badge tone="neutral" dot>
              Ready
            </Badge>
          </div>
          <div className="inline-flex size-10 items-center justify-center rounded-xl border border-accent/25 bg-accent/10 text-accent">
            <Sparkles className="size-5" />
          </div>
          <h2 className="text-lg leading-snug font-medium tracking-tight text-balance sm:text-xl">
            No missions run yet
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Your workspace starts clean. Launch a multi-agent mission in AI Workspace or ask a quick question in
            MissionZero Chat with Sarvam AI, Gemini, or Duet mode.
          </p>
        </div>
        <div className="relative flex flex-wrap items-center gap-2">
          <Link href="/chat" className={buttonVariants({ variant: 'glass', size: 'sm' })}>
            <MessageSquareText />
            Open Chat
          </Link>
          <Link href="/workspace" className={cn(buttonVariants({ variant: 'primary', size: 'sm' }), 'ml-auto')}>
            Start a mission
            <ArrowRight />
          </Link>
        </div>
      </Panel>
    )
  }

  const progress = getMissionProgress(mission)
  const activeStep = getActiveStep(mission)

  return (
    <Panel className="relative flex h-full flex-col justify-between gap-6 overflow-hidden p-5 sm:p-6">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-16 -right-12 size-40 rounded-full bg-[radial-gradient(circle,var(--primary),transparent_70%)] opacity-20 blur-2xl"
      />
      <div className="relative space-y-4">
        <div className="flex items-center justify-between gap-3">
          <Eyebrow>Mission in flight</Eyebrow>
          <Badge tone={missionStatusTone[mission.status]} dot pulse={mission.status === 'running'}>
            {mission.status}
          </Badge>
        </div>

        <div className="space-y-2">
          <h2 className="text-lg leading-snug font-medium tracking-tight text-balance sm:text-xl">{mission.title}</h2>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {mission.status === 'running'
              ? `Step ${mission.steps.findIndex((step) => step.status === 'active') + 1} of ${mission.steps.length}`
              : mission.status === 'paused'
                ? 'Paused by you. Resume from here whenever you are ready.'
                : mission.status === 'completed'
                  ? `Finished in ${formatClock(mission.elapsedMs)} and produced ${mission.outputFileIds.length} files.`
                  : 'This mission was cancelled before it finished.'}
          </p>
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center justify-between font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
            <span className="flex items-center gap-1.5">
              <Timer aria-hidden="true" className="size-3" />
              {formatClock(mission.elapsedMs)}
            </span>
            <span className="nums text-foreground/80">{progress}%</span>
          </div>
          <Progress value={progress} tone={mission.status === 'completed' ? 'positive' : 'primary'} label="Mission progress" />
          <div className="flex gap-1" aria-hidden="true">
            {mission.steps.map((step) => (
              <span
                key={step.id}
                className={cn('h-1 flex-1 rounded-full transition-colors duration-500', STEP_DOT[step.status])}
              />
            ))}
          </div>
        </div>

        {activeStep ? (
          <div className="glass-inset relative overflow-hidden rounded-xl p-3.5">
            <div className="flex items-center justify-between gap-3">
              <p className="font-mono text-[10px] tracking-[0.16em] text-accent uppercase">Active step</p>
              <span className="size-1.5 animate-pulse rounded-full bg-accent" aria-hidden="true" />
            </div>
            <p className="mt-1 text-sm leading-snug font-medium">{activeStep.title}</p>
            <div className="mt-3 flex items-center justify-between gap-3">
              <AgentChip agentId={activeStep.agentId} />
              <span className="nums font-mono text-[10px] text-muted-foreground">
                {formatClock(activeStep.elapsedMs)} / {formatClock(activeStep.budgetMs)}
              </span>
            </div>
          </div>
        ) : null}
      </div>

      <div className="relative flex flex-wrap items-center gap-2">
        {mission.status === 'running' ? (
          <Button variant="glass" size="sm" onClick={pauseMission}>
            <Pause />
            Pause
          </Button>
        ) : null}
        {mission.status === 'paused' ? (
          <Button variant="glass" size="sm" onClick={resumeMission}>
            <Play />
            Resume
          </Button>
        ) : null}
        <Link
          href="/workspace"
          className={cn(buttonVariants({ variant: mission.status === 'completed' ? 'primary' : 'glass', size: 'sm' }), 'ml-auto')}
        >
          Open workspace
          <ArrowRight />
        </Link>
      </div>
    </Panel>
  )
}
