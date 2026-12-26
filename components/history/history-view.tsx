'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowUpRight, CircleAlert, CircleCheck, CircleX, History, LoaderCircle, RotateCw } from 'lucide-react'
import { PageHeader } from '@/components/shell/page-header'
import { TimeAgo } from '@/components/shared/time-ago'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Segmented } from '@/components/ui/controls'
import { Notice, Panel } from '@/components/ui/panel'
import { RUN_STAGE_LABEL, RUN_STAGE_TONE } from '@/lib/agents/labels'
import { isTerminalStage, type MissionRunSummary } from '@/lib/agents/types'
import { formatClock, formatDateTime } from '@/lib/format'
import { useRuns } from '@/lib/hooks/use-mission-run'
import { cn } from '@/lib/utils'

type FilterKey = 'all' | 'active' | 'completed' | 'failed'

function matchesFilter(run: MissionRunSummary, filter: FilterKey): boolean {
  if (filter === 'all') return true
  if (filter === 'active') return !isTerminalStage(run.status)
  return run.status === filter
}

function RunHistoryCard({ run }: { run: MissionRunSummary }) {
  const active = !isTerminalStage(run.status)
  const failed = run.status === 'failed'
  const completed = run.status === 'completed'
  return (
    <Panel className="p-4 sm:p-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 flex-1 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={RUN_STAGE_TONE[run.status]} dot pulse={active}>
              {RUN_STAGE_LABEL[run.status]}
            </Badge>
            {run.verdict ? (
              <Badge tone={run.verdict === 'PASS' ? 'positive' : 'warning'}>
                {run.verdict === 'PASS' ? 'Verification passed' : 'Verification failed'}
              </Badge>
            ) : null}
            <span className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
              {formatDateTime(run.createdAt)} · <TimeAgo iso={run.createdAt} />
            </span>
          </div>

          <div className="space-y-1">
            <h2 className="text-base leading-snug font-medium tracking-tight text-balance">
              {run.title || 'Untitled run'}
            </h2>
            <p className="line-clamp-2 text-[13px] leading-relaxed text-muted-foreground">{run.prompt}</p>
          </div>

          {failed && run.errorMessage ? (
            <p className="flex items-start gap-2 rounded-lg border border-destructive/25 bg-destructive/8 px-3 py-2 text-xs leading-relaxed text-foreground/90">
              <CircleAlert aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-destructive" />
              <span className="line-clamp-2">{run.errorMessage}</span>
            </p>
          ) : null}

          <dl className="flex flex-wrap gap-x-5 gap-y-1.5 font-mono text-[10px] tracking-[0.12em] text-muted-foreground uppercase">
            <div className="flex items-center gap-1.5">
              <dt>Duration</dt>
              <dd className="nums text-foreground/80">
                {typeof run.durationMs === 'number' ? formatClock(run.durationMs) : active ? 'running' : '—'}
              </dd>
            </div>
            <div className="flex items-center gap-1.5">
              <dt>Deliverables</dt>
              <dd className="nums text-foreground/80">
                {run.deliverableCount} {run.formats.length > 0 ? `(${run.formats.map((format) => format.toUpperCase()).join(', ')})` : ''}
              </dd>
            </div>
            <div className="flex items-center gap-1.5">
              <dt>Model</dt>
              <dd className="text-foreground/80">{run.model || 'Sarvam AI'}</dd>
            </div>
          </dl>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Link
            href={`/workspace?run=${run.id}`}
            className={buttonVariants({ variant: completed || failed ? 'primary' : 'glass', size: 'sm' })}
          >
            {active ? 'Watch live' : 'Open results'}
            <ArrowUpRight />
          </Link>
          {run.deliverableCount > 0 ? (
            <Link href="/vault" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
              Vault
            </Link>
          ) : null}
        </div>
      </div>
    </Panel>
  )
}

export function HistoryView() {
  const { runs, activeCount, error, isLoading, refresh } = useRuns()
  const [filter, setFilter] = useState<FilterKey>('all')

  const counts = useMemo(
    () => ({
      all: runs.length,
      active: runs.filter((run) => matchesFilter(run, 'active')).length,
      completed: runs.filter((run) => matchesFilter(run, 'completed')).length,
      failed: runs.filter((run) => matchesFilter(run, 'failed')).length,
    }),
    [runs],
  )
  const visible = runs.filter((run) => matchesFilter(run, filter))

  return (
    <>
      <PageHeader
        eyebrow="Execution History"
        title="Every run, kept with its evidence."
        description="Each instruction and its execution status is saved — the plan, agent timings, verification evidence and generated files. Open any run to see its results, or watch an active run live."
        actions={
          <Badge tone={activeCount > 0 ? 'accent' : 'neutral'} dot pulse={activeCount > 0 || (isLoading && runs.length === 0)}>
            {isLoading && runs.length === 0
              ? 'Loading runs…'
              : `${runs.length} run${runs.length === 1 ? '' : 's'} · ${activeCount} active`}
          </Badge>
        }
      />

      <Panel className="mb-5 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Segmented<FilterKey>
            ariaLabel="Filter runs by status"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: 'All', count: counts.all },
              { value: 'active', label: 'In progress', count: counts.active },
              { value: 'completed', label: 'Completed', count: counts.completed },
              { value: 'failed', label: 'Failed', count: counts.failed },
            ]}
          />
          <Button variant="ghost" size="sm" onClick={() => void refresh()} aria-label="Refresh execution history">
            <RotateCw />
            Refresh
          </Button>
        </div>
      </Panel>

      {error && runs.length === 0 ? (
        <Notice tone="warning" icon={<CircleAlert />} className="mb-5">
          <span className="flex flex-wrap items-center justify-between gap-2">
            <span>{error.message}</span>
            <Button variant="glass" size="sm" onClick={() => void refresh()}>
              <RotateCw />
              Try again
            </Button>
          </span>
        </Notice>
      ) : null}

      {isLoading && runs.length === 0 ? (
        <Panel className="flex items-center gap-3 p-6 text-sm text-muted-foreground">
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin text-accent" />
          Loading execution history…
        </Panel>
      ) : null}

      {!isLoading && runs.length === 0 && !error ? (
        <Panel className="flex flex-col items-center gap-3 p-10 text-center">
          <span
            aria-hidden="true"
            className="inline-flex size-11 items-center justify-center rounded-xl border border-border bg-elevated/60 text-muted-foreground"
          >
            <History className="size-5" />
          </span>
          <p className="text-sm font-medium">No runs have been recorded yet.</p>
          <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
            Send your first instruction from the AI Workspace. It will appear here the moment it is received, with its status
            and results saved for later.
          </p>
          <Link href="/workspace" className={buttonVariants({ size: 'sm' })}>
            Open AI Workspace
            <ArrowUpRight />
          </Link>
        </Panel>
      ) : null}

      {runs.length > 0 && visible.length === 0 ? (
        <Panel className="flex flex-col items-center gap-3 p-8 text-center">
          <p className="text-sm font-medium">
            {filter === 'failed'
              ? 'No failed runs recorded.'
              : filter === 'completed'
                ? 'No completed runs yet.'
                : 'No runs are in progress right now.'}
          </p>
          {filter === 'completed' ? (
            <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
              A run is marked completed only after the Verification Agent passes the generated files. Failed verification
              triggers a real revision loop first.
            </p>
          ) : null}
          <Button variant="glass" size="sm" onClick={() => setFilter('all')}>
            Show all runs
          </Button>
        </Panel>
      ) : null}

      {visible.length > 0 ? (
        <ul className="space-y-3">
          {visible.map((run, index) => (
            <li key={run.id} className="animate-rise" style={{ animationDelay: `${Math.min(index, 6) * 30}ms` }}>
              <RunHistoryCard run={run} />
            </li>
          ))}
        </ul>
      ) : null}

      <p className={cn('pt-5 text-xs leading-relaxed text-muted-foreground', visible.length === 0 && 'hidden')}>
        Runs are stored in your workspace database. Opening a completed run replays its saved final state — plan, agent output,
        verification evidence and downloadable files. Opening an active run attaches to the live run.
        {counts.failed > 0 ? (
          <>
            {' '}
            <CircleX aria-hidden="true" className="inline size-3.5 text-destructive" /> indicates a run that ended without
            passing verification or could not finish.
          </>
        ) : null}
        {counts.completed > 0 ? (
          <>
            {' '}
            <CircleCheck aria-hidden="true" className="inline size-3.5 text-positive" /> indicates a run whose deliverables
            passed verification.
          </>
        ) : null}
      </p>
    </>
  )
}
