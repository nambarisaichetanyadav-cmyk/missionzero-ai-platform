'use client'

import { LoaderCircle } from 'lucide-react'
import { AgentGlyph, BrandMark } from '@/components/shared/brand'
import { Panel, PanelHeading } from '@/components/ui/panel'
import { AGENT_ROLE_LABEL, ROLE_TO_AGENT_ID } from '@/lib/agents/labels'
import type { AgentRole, MissionRunRecord, RunStep, RunStepStatus } from '@/lib/agents/types'
import { cn } from '@/lib/utils'

const PILL_TONE: Record<RunStepStatus, string> = {
  done: 'border-positive/35 bg-positive/12 text-positive',
  running: 'border-primary/50 bg-primary/20 text-foreground',
  pending: 'border-border bg-elevated/60 text-muted-foreground',
  failed: 'border-destructive/40 bg-destructive/12 text-destructive',
  skipped: 'border-border bg-elevated/40 text-muted-foreground',
}

const ROLE_ORDER: AgentRole[] = ['orchestrator', 'research', 'creation', 'verification']

function AgentMark({ role }: { role: AgentRole }) {
  if (role === 'orchestrator') {
    return (
      <span
        aria-hidden="true"
        className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl border border-border bg-elevated/60 text-foreground"
      >
        <BrandMark className="size-4" />
      </span>
    )
  }
  return <AgentGlyph agentId={ROLE_TO_AGENT_ID[role]} size="md" />
}

export function AgentAssignment({ run }: { run: MissionRunRecord }) {
  const steps = run.plan?.steps ?? []
  const grouped = new Map<AgentRole, RunStep[]>()
  for (const role of ROLE_ORDER) {
    const roleSteps = steps.filter((step) => step.agent === role)
    if (roleSteps.length > 0) grouped.set(role, roleSteps)
  }

  return (
    <Panel className="p-5 sm:p-6">
      <PanelHeading
        eyebrow="Agent assignment"
        title="Who is doing what"
        description="Responsibilities assigned in the plan, grouped by the specialist agent that owns each step."
      />
      {steps.length === 0 ? (
        <div className="mt-4 flex items-center gap-3 rounded-xl border border-dashed border-border bg-background/25 px-3.5 py-4 text-xs leading-relaxed text-muted-foreground">
          {run.status === 'received' || run.status === 'planning' ? (
            <LoaderCircle aria-hidden="true" className="size-4 shrink-0 animate-spin text-accent" />
          ) : null}
          <span>Assignments appear here once the Orchestrator has planned the mission.</span>
        </div>
      ) : (
        <>
          <ul className="mt-4 space-y-2.5">
            {Array.from(grouped.entries()).map(([role, roleSteps]) => {
              const done = roleSteps.filter((step) => step.status === 'done').length
              const active = roleSteps.some((step) => step.status === 'running')
              const failed = roleSteps.some((step) => step.status === 'failed')
              return (
                <li key={role} className="space-y-2.5 rounded-xl border border-border bg-background/35 px-3.5 py-3">
                  <div className="flex items-center gap-3">
                    <AgentMark role={role} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{AGENT_ROLE_LABEL[role]}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {roleSteps.length} {roleSteps.length === 1 ? 'step' : 'steps'} · {done} done
                        {active ? ' · active now' : ''}
                        {failed ? ' · failed' : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    {roleSteps.map((step) => (
                      <span
                        key={step.id}
                        title={`Step ${step.order}: ${step.title}`}
                        className={cn(
                          'nums inline-flex h-6 min-w-6 items-center justify-center gap-1 rounded-md border px-1.5 font-mono text-[10px]',
                          PILL_TONE[step.status],
                        )}
                      >
                        {String(step.order).padStart(2, '0')}
                      </span>
                    ))}
                  </div>
                </li>
              )
            })}
          </ul>
          <p className="mt-4 font-mono text-[10px] tracking-[0.14em] text-muted-foreground/80 uppercase">
            Numbers match the execution plan steps
          </p>
        </>
      )}
    </Panel>
  )
}
