'use client'

import { useState } from 'react'
import { Ban, ChevronDown, CircleCheck, CircleDashed, CircleX, LoaderCircle } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Panel, PanelHeading } from '@/components/ui/panel'
import { AGENT_ROLE_LABEL, RUN_STAGE_LABEL } from '@/lib/agents/labels'
import type { MissionRunRecord, RunStepStatus } from '@/lib/agents/types'
import { formatClock } from '@/lib/format'
import { cn } from '@/lib/utils'

const STEP_ICON_WRAP: Record<RunStepStatus, string> = {
  done: 'border-positive/30 bg-positive/12 text-positive',
  running: 'border-primary/40 bg-primary/15 text-primary',
  pending: 'border-border bg-elevated/60 text-muted-foreground',
  failed: 'border-destructive/35 bg-destructive/12 text-destructive',
  skipped: 'border-border bg-elevated/40 text-muted-foreground',
}

const STATUS_TEXT: Record<RunStepStatus, string> = {
  done: 'Done',
  running: 'Running',
  pending: 'Queued',
  failed: 'Failed',
  skipped: 'Skipped',
}

function StepIcon({ status }: { status: RunStepStatus }) {
  if (status === 'done') return <CircleCheck className="size-4" aria-hidden="true" />
  if (status === 'running') return <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
  if (status === 'failed') return <CircleX className="size-4" aria-hidden="true" />
  if (status === 'skipped') return <Ban className="size-4" aria-hidden="true" />
  return <CircleDashed className="size-4" aria-hidden="true" />
}

function stepMeta(step: NonNullable<MissionRunRecord['plan']>['steps'][number]): string {
  const agentLabel = AGENT_ROLE_LABEL[step.agent]
  if (step.status === 'done' && typeof step.durationMs === 'number') {
    return `${agentLabel} · ${formatClock(step.durationMs)}`
  }
  if (step.status === 'running') return `${agentLabel} · running now`
  if (step.status === 'failed') return `${agentLabel} · failed`
  if (step.status === 'skipped') return `${agentLabel} · skipped`
  return `${agentLabel} · queued`
}

export function PlanSteps({ run }: { run: MissionRunRecord }) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const plan = run.plan
  const steps = plan?.steps ?? []

  return (
    <Panel className="p-5 sm:p-6">
      <PanelHeading
        eyebrow="Execution plan"
        title="Steps and assignments"
        description="Every step, agent and timing is recorded from the server run. Open any step to see what that agent was asked to do."
        action={steps.length > 0 ? <Badge tone="neutral">{steps.length} steps</Badge> : null}
      />

      {!plan ? (
        <div className="mt-4 flex items-center gap-3 rounded-xl border border-dashed border-border bg-background/25 px-3.5 py-4 text-xs leading-relaxed text-muted-foreground">
          {run.status === 'received' || run.status === 'planning' ? (
            <LoaderCircle aria-hidden="true" className="size-4 shrink-0 animate-spin text-accent" />
          ) : null}
          <span>
            {run.status === 'failed'
              ? 'The run failed before a plan was saved.'
              : `The Orchestrator is drafting the plan — requirements, research focus and deliverables appear here as soon as it completes (${RUN_STAGE_LABEL[run.status]}).`}
          </span>
        </div>
      ) : (
        <>
          {plan.requirements.length > 0 ? (
            <div className="mt-4 rounded-xl border border-border bg-background/35 px-3.5 py-3">
              <span className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
                Requirements the Verifier checks
              </span>
              <ul className="mt-2 space-y-1.5">
                {plan.requirements.map((requirement, index) => (
                  <li key={requirement} className="flex gap-2 text-xs leading-relaxed text-foreground/85">
                    <span aria-hidden="true" className="nums shrink-0 font-mono text-[10px] text-accent">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span>{requirement}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <ol className="mt-4 space-y-2">
            {steps.map((step) => {
              const open = Boolean(expanded[step.id])
              const bodyId = `step-body-${step.id}`
              return (
                <li
                  key={step.id}
                  className={cn(
                    'rounded-xl border transition-colors duration-300',
                    step.status === 'running'
                      ? 'border-primary/35 bg-primary/6'
                      : step.status === 'failed'
                        ? 'border-destructive/30 bg-destructive/6'
                        : step.status === 'done'
                          ? 'border-border bg-background/30'
                          : 'border-border bg-background/40',
                  )}
                >
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-controls={bodyId}
                    onClick={() => setExpanded((previous) => ({ ...previous, [step.id]: !previous[step.id] }))}
                    className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-3.5 py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="nums w-4 shrink-0 font-mono text-[10px] text-muted-foreground">
                      {String(step.order).padStart(2, '0')}
                    </span>
                    <span
                      aria-hidden="true"
                      className={cn(
                        'inline-flex size-7 shrink-0 items-center justify-center rounded-lg border',
                        STEP_ICON_WRAP[step.status],
                      )}
                    >
                      <StepIcon status={step.status} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="text-sm font-medium text-foreground/95">{step.title}</span>
                        <span className="sr-only">{STATUS_TEXT[step.status]}</span>
                      </span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                        <span>{stepMeta(step)}</span>
                      </span>
                    </span>
                    <ChevronDown
                      aria-hidden="true"
                      className={cn('size-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')}
                    />
                  </button>

                  {open ? (
                    <div
                      id={bodyId}
                      className="space-y-2 px-3.5 pb-3.5 pl-[3.4rem] text-xs leading-relaxed text-muted-foreground animate-in fade-in duration-200"
                    >
                      <p>{step.description}</p>
                      {step.note ? <p className="text-foreground/80">Outcome: {step.note}</p> : null}
                    </div>
                  ) : null}
                </li>
              )
            })}
          </ol>
        </>
      )}
    </Panel>
  )
}
