'use client'

import Link from 'next/link'
import { useState } from 'react'
import { ArrowUpRight, Check, Languages, Timer, TrendingUp } from 'lucide-react'
import { PageHeader } from '@/components/shell/page-header'
import { useMissionState } from '@/components/providers/mission-provider'
import { AgentGlyph } from '@/components/shared/brand'
import { Badge } from '@/components/ui/badge'
import { Segmented } from '@/components/ui/controls'
import { Eyebrow, Panel, PanelHeading } from '@/components/ui/panel'
import { Progress } from '@/components/ui/progress'
import { AgentNetwork, NetworkLegend } from '@/components/visual/agent-network'
import { executionNetwork } from '@/lib/agent-network'
import { agents } from '@/lib/demo-data'
import { getAgentExecution, TASK_STATUS_LABELS, type ExecutionState } from '@/lib/selectors'
import { taskStatusTone } from '@/lib/tone'
import { cn } from '@/lib/utils'

type Filter = 'all' | ExecutionState

export function AgentsView() {
  const tasks = useMissionState((state) => state.tasks)
  const mission = useMissionState((state) => state.mission)
  const [filter, setFilter] = useState<Filter>('all')

  const rows = agents.map((agent) => ({ agent, execution: getAgentExecution(agent.id, tasks, mission) }))
  const count = (state: ExecutionState) => rows.filter((row) => row.execution.state === state).length
  const visible = rows.filter((row) => filter === 'all' || row.execution.state === filter)
  const nodes = executionNetwork(tasks, mission)
  const executingNodes = nodes.filter((node) => node.state === 'executing').length

  return (
    <>
      <PageHeader
        eyebrow="Agent Centre"
        title="Four specialists. One shared queue."
        description="Each agent owns a narrow kind of work. MissionZero routes every step to the best match, shows what each one is doing now, and keeps you in control of anything that leaves your workspace."
        actions={<Badge tone="neutral">{agents.length} agents · demo profiles</Badge>}
      />

      <Panel className="relative overflow-hidden p-5 sm:p-6 animate-rise">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 size-80 -translate-x-1/2 rounded-full bg-[radial-gradient(circle,var(--primary),transparent_68%)] opacity-20 blur-3xl"
        />
        <PanelHeading
          eyebrow="Live agent network"
          title="Central intelligence, three specialist nodes"
          description="The Orchestrator plans and assigns; the Research, Creation and Verification Agents execute in sequence. Every highlight below comes from real task and mission state — nothing is animated as decoration."
          action={
            <Badge tone={executingNodes > 0 ? 'accent' : 'neutral'} dot pulse={executingNodes > 0}>
              {executingNodes > 0 ? `${executingNodes} executing` : 'All standing by'}
            </Badge>
          }
        />

        <div className="glass-inset relative mt-5 overflow-hidden rounded-2xl">
          <AgentNetwork nodes={nodes} className="h-[340px] sm:h-[400px]" label="Orchestrator and core specialist agents" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-linear-to-t from-background/60 to-transparent" />
        </div>

        <NetworkLegend nodes={nodes} className="mt-4 xl:grid-cols-4" />
      </Panel>

      <div className="flex flex-col gap-3 pt-7 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <Eyebrow className="block">All agents</Eyebrow>
          <h2 className="text-xl font-medium tracking-tight text-balance sm:text-2xl">Specialist roster</h2>
        </div>
        <Segmented<Filter>
          ariaLabel="Filter agents by status"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: 'All agents', count: rows.length },
            { value: 'executing', label: 'Executing', count: count('executing') },
            { value: 'queued', label: 'Queued', count: count('queued') },
            { value: 'idle', label: 'Idle', count: count('idle') },
          ]}
        />
      </div>

      {visible.length === 0 ? (
        <Panel className="p-10 text-center animate-rise">
          <p className="text-sm text-muted-foreground">No agent is in this state right now. Try another filter.</p>
        </Panel>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {visible.map(({ agent, execution }, index) => {
            const stateMeta =
              execution.state === 'executing'
                ? { label: 'Executing', tone: 'primary' as const, pulse: true }
                : execution.state === 'queued'
                  ? { label: 'Queued', tone: 'accent' as const, pulse: false }
                  : { label: 'Idle', tone: 'neutral' as const, pulse: false }

            return (
              <Panel
                key={agent.id}
                className="group flex flex-col gap-5 overflow-hidden p-5 transition-all duration-300 animate-rise hover:-translate-y-0.5 hover:border-accent/20 hover:shadow-[0_34px_80px_-44px_oklch(0.845_0.138_205/45%)] sm:p-6"
                style={{ animationDelay: `${index * 40}ms` }}
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-accent/45 to-transparent opacity-60 transition-opacity duration-300 group-hover:opacity-100"
                />
                <div className="flex items-start gap-4">
                  <AgentGlyph agentId={agent.id} size="lg" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-medium tracking-tight">{agent.name}</h3>
                      <Badge tone={stateMeta.tone} dot pulse={stateMeta.pulse}>
                        {stateMeta.label}
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                      {agent.role} · {agent.availability === 'online' ? 'online' : 'standby'}
                    </p>
                  </div>
                </div>

                <p className="text-sm leading-relaxed text-muted-foreground">{agent.description}</p>

                <div>
                  <Eyebrow className="block pb-2.5">Capabilities</Eyebrow>
                  <ul className="flex flex-wrap gap-1.5">
                    {agent.capabilities.map((capability) => (
                      <li
                        key={capability}
                        className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] text-foreground/85"
                      >
                        <Check aria-hidden="true" className="size-3 text-accent" />
                        {capability}
                      </li>
                    ))}
                  </ul>
                </div>

                <dl className="glass-inset grid grid-cols-3 gap-2 rounded-xl p-3.5">
                  <div>
                    <dt className="font-mono text-[9px] tracking-[0.14em] text-muted-foreground uppercase">Completed</dt>
                    <dd className="nums mt-1 flex items-baseline gap-1 text-lg font-medium">
                      {agent.tasksCompleted}
                      <span className="text-[10px] font-normal text-muted-foreground">tasks</span>
                    </dd>
                  </div>
                  <div className="border-l border-border pl-3">
                    <dt className="flex items-center gap-1 font-mono text-[9px] tracking-[0.14em] text-muted-foreground uppercase">
                      <TrendingUp aria-hidden="true" className="size-2.5" />
                      Success
                    </dt>
                    <dd className="nums mt-1 text-lg font-medium">{agent.successRate}%</dd>
                  </div>
                  <div className="border-l border-border pl-3">
                    <dt className="flex items-center gap-1 font-mono text-[9px] tracking-[0.14em] text-muted-foreground uppercase">
                      <Timer aria-hidden="true" className="size-2.5" />
                      Avg. time
                    </dt>
                    <dd className="nums mt-1 text-lg font-medium">
                      {agent.avgMinutes}
                      <span className="text-[10px] font-normal text-muted-foreground"> min</span>
                    </dd>
                  </div>
                </dl>

                {execution.state === 'executing' && execution.currentTitle ? (
                  <div className="rounded-xl border border-primary/30 bg-primary/[0.08] p-3.5 shadow-[inset_0_1px_0_0_oklch(1_0_0/8%)]">
                    <div className="flex items-center justify-between gap-3">
                      <Eyebrow className="text-primary/90">Executing now</Eyebrow>
                      <span className="nums font-mono text-[10px] text-muted-foreground">{execution.progress}%</span>
                    </div>
                    <p className="mt-1.5 text-sm leading-snug font-medium">{execution.currentTitle}</p>
                    <Progress value={execution.progress} className="mt-3 h-1" label={`${agent.name} current progress`} />
                  </div>
                ) : execution.state === 'queued' ? (
                  <p className="rounded-xl border border-dashed border-white/10 bg-white/[0.02] px-3.5 py-3 text-xs text-muted-foreground">
                    Nothing running. {execution.pendingCount} {execution.pendingCount === 1 ? 'task is' : 'tasks are'} queued
                    for this agent.
                  </p>
                ) : (
                  <p className="rounded-xl border border-dashed border-white/10 bg-white/[0.02] px-3.5 py-3 text-xs text-muted-foreground">
                    Idle and available for the next mission.
                  </p>
                )}

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <Eyebrow>Assigned tasks · {execution.assigned.length}</Eyebrow>
                    <Link
                      href={`/tasks?agent=${agent.id}`}
                      className="inline-flex items-center gap-1 text-xs font-medium text-accent underline-offset-4 hover:underline"
                    >
                      Open in Task Centre
                      <ArrowUpRight className="size-3" />
                    </Link>
                  </div>
                  {execution.assigned.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No tasks assigned yet.</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {execution.assigned.slice(0, 3).map((task) => (
                        <li
                          key={task.id}
                          className="glass-inset flex items-center justify-between gap-3 rounded-lg px-3 py-2"
                        >
                          <span className="truncate text-xs text-foreground/90">{task.title}</span>
                          <Badge tone={taskStatusTone[task.status]} className="shrink-0">
                            {TASK_STATUS_LABELS[task.status]}
                          </Badge>
                        </li>
                      ))}
                      {execution.assigned.length > 3 ? (
                        <li className="px-1 pt-0.5 text-[11px] text-muted-foreground">
                          +{execution.assigned.length - 3} more in the Task Centre
                        </li>
                      ) : null}
                    </ul>
                  )}
                </div>

                <p className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-border pt-4 text-xs text-muted-foreground">
                  <Languages aria-hidden="true" className="size-3.5" />
                  <span className="font-mono text-[10px] tracking-[0.12em] uppercase">Speaks</span>
                  <span className="text-foreground/80">{agent.languages.join(' · ')}</span>
                </p>
              </Panel>
            )
          })}
        </div>
      )}

      <p className={cn('pt-5 text-xs text-muted-foreground')}>
        Agent profiles, statistics and availability are sample data. Execution shown on this page comes from the labelled
        demo run in your AI Workspace.
      </p>
    </>
  )
}
