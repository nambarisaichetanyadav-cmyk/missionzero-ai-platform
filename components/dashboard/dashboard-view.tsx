'use client'

import { useAuth, useUser } from '@clerk/nextjs'
import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import useSWR from 'swr'
import {
  ArrowUpRight,
  CheckCheck,
  ChevronDown,
  FilePlus2,
  FileText,
  Gauge,
  LoaderCircle,
  MessageSquareText,
  Presentation,
  Target,
} from 'lucide-react'
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { CollaborationPanel } from '@/components/dashboard/collaboration-panel'
import { FocusSprintCard } from '@/components/dashboard/focus-sprint-card'
import { LiveMissionCard } from '@/components/dashboard/live-mission-card'
import { QuickActions } from '@/components/dashboard/quick-actions'
import { useMissionState } from '@/components/providers/mission-provider'
import { ActivityList } from '@/components/shared/activity-list'
import { AgentGlyph } from '@/components/shared/brand'
import { CommandComposer } from '@/components/shared/command-composer'
import { StatTile } from '@/components/shared/stat-tile'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { Eyebrow, Panel, PanelHeading } from '@/components/ui/panel'
import { Progress } from '@/components/ui/progress'
import { AgentNetwork, NetworkLegend } from '@/components/visual/agent-network'
import { IntelligenceCore } from '@/components/visual/intelligence-core'
import { executionNetwork, type NetworkNode } from '@/lib/agent-network'
import { agents } from '@/lib/demo-data'
import type { MissionFileMeta } from '@/lib/agents/types'
import { ApiError, apiGet } from '@/lib/api-client'
import { titleCase } from '@/lib/format'
import { useRuns } from '@/lib/hooks/use-mission-run'
import { getAgentExecution } from '@/lib/selectors'
import { buildRealCompletionTrend, computeRealTotals } from '@/lib/stats'
import { cn } from '@/lib/utils'

const completionConfig: ChartConfig = {
  completed: { label: 'Completed', color: 'var(--chart-1)' },
  planned: { label: 'Planned', color: 'var(--chart-2)' },
}

const AGENT_STATE_LABEL: Record<'executing' | 'queued' | 'idle', { label: string; className: string }> = {
  executing: { label: 'Executing', className: 'text-accent' },
  queued: { label: 'Queued', className: 'text-primary' },
  idle: { label: 'Available', className: 'text-muted-foreground' },
}

const START_CARDS = [
  {
    href: '/chat',
    title: 'AI Assistant',
    description: 'Ask by text or voice in English, Telugu, or Hindi with live web sources.',
    icon: MessageSquareText,
    accent: 'border-positive/25 bg-positive/10 text-positive',
  },
  {
    href: '/focus',
    title: 'Focus Mode',
    description: 'Stop procrastinating with 5, 25, or 50-minute sprints saved to your streak.',
    icon: Target,
    accent: 'border-warning/25 bg-warning/10 text-warning',
  },
  {
    href: '/documents',
    title: 'Create Documents',
    description: 'Generate real downloadable PDF, Word (.docx), and Markdown reports.',
    icon: FilePlus2,
    accent: 'border-accent/25 bg-accent/10 text-accent',
  },
  {
    href: '/presentations',
    title: 'Create Presentations',
    description: 'Build modern, animated PowerPoint (.pptx) decks in minutes.',
    icon: Presentation,
    accent: 'border-primary/25 bg-primary/10 text-primary',
  },
] as const

function CoreReadout({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="font-mono text-[9px] tracking-[0.16em] text-muted-foreground uppercase">{label}</p>
      <p className="nums mt-0.5 truncate text-sm font-medium">{value}</p>
    </div>
  )
}

function networkSummary(nodes: NetworkNode[]): string {
  const executing = nodes.filter((node) => node.state === 'executing')
  if (executing.length > 0) return `${executing.map((node) => node.short.toLowerCase()).join(', ')} executing now`
  const queued = nodes.filter((node) => node.state === 'queued').length
  if (queued > 0) return `${queued} ${queued === 1 ? 'agent' : 'agents'} queued for the next step`
  return 'All specialists standing by'
}

export function DashboardView({ todayLabel }: { todayLabel: string }) {
  const router = useRouter()
  const { userId, isLoaded } = useAuth()
  const { user } = useUser()
  const displayFirstName = user?.firstName || user?.username || 'there'
  const tasks = useMissionState((state) => state.tasks)
  const activities = useMissionState((state) => state.activities)
  const mission = useMissionState((state) => state.mission)
  const { runs } = useRuns()
  const [showAdvanced, setShowAdvanced] = useState(false)

  const filesRequest = useSWR<{ ok: true; files: MissionFileMeta[] }>(
    isLoaded && userId ? ['/api/files', userId] : null,
    ([url]: [string, string]) => apiGet<{ ok: true; files: MissionFileMeta[] }>(url),
    {
      revalidateOnFocus: true,
      shouldRetryOnError: (err) => !(err instanceof ApiError) || (err.status !== 401 && err.status !== 403),
    },
  )
  const files = filesRequest.data?.files ?? []

  const executing = tasks.filter((task) => task.status === 'executing').length
  const pending = tasks.filter((task) => task.status === 'pending').length
  const completedTasks = tasks.filter((task) => task.status === 'completed').length
  const completedRuns = runs.filter((run) => run.status === 'completed').length
  const completedExecutions = completedTasks + completedRuns
  const onlineAgents = agents.filter((agent) => agent.availability === 'online').length
  const totals = computeRealTotals(runs, tasks)
  const trendData = buildRealCompletionTrend(runs, tasks, 14)

  const nodes = executionNetwork(tasks, mission)
  const activeAgents = nodes.filter((node) => node.state === 'executing').length
  const coreActive = activeAgents > 0 || mission.status === 'running'
  const latestFiles = files.slice(0, 4)
  const agentPerformance = agents.map((agent) => ({
    agent,
    execution: getAgentExecution(agent.id, tasks, mission),
  }))

  return (
    <div className="space-y-5">
      {/* Clean, Beginner-Friendly Carbon Hero */}
      <section className="relative overflow-hidden rounded-xl border border-white/[0.09] bg-[#0d0d10] animate-rise">
        <div
          aria-hidden="true"
          className="hud-grid pointer-events-none absolute inset-0 opacity-60 [mask-image:radial-gradient(90%_85%_at_0%_0%,black,transparent_70%)]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 right-1/3 h-48 w-96 rounded-full bg-positive/[0.06] blur-3xl"
        />

        <div className="relative grid gap-6 p-5 sm:p-7 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] lg:gap-7">
          <div className="min-w-0 space-y-5">
            <div className="space-y-2.5">
              <span className="inline-flex items-center gap-2 rounded-md border border-white/10 bg-zinc-900/90 px-2.5 py-1">
                <span className="relative flex size-1.5" aria-hidden="true">
                  <span className="absolute inline-flex size-full animate-ping-soft rounded-full bg-positive" />
                  <span className="relative inline-flex size-1.5 rounded-full bg-positive" />
                </span>
                <Eyebrow className="text-zinc-300">From Intention to Execution · {todayLabel}</Eyebrow>
              </span>
              <h1 className="text-[1.9rem] font-semibold tracking-[-0.04em] text-white text-balance sm:text-[2.6rem] sm:leading-[1.06]">
                Welcome back, {displayFirstName}.
              </h1>
              <p className="max-w-lg text-sm leading-relaxed text-zinc-400 text-pretty">
                Type a goal below and MissionZero will plan it, research it, and build real PDF, Word, or PowerPoint files — or pick a simple tool below to start in one click.
              </p>
            </div>
            <CommandComposer
              onSubmit={(prompt, language) =>
                router.push(`/workspace?prompt=${encodeURIComponent(prompt)}&lang=${encodeURIComponent(language)}`)
              }
              suggestions={[
                { label: 'AI in Healthcare deck', prompt: 'Create a 10-slide PPTX presentation about Artificial Intelligence in Healthcare.' },
                { label: '14-day revision plan', prompt: 'Build a 14-day revision plan for a Class 12 physics board exam, two hours a day.' },
                { label: 'Follow-up emails', prompt: 'Write follow-up emails to the eight leads from last week’s demo day.' },
              ]}
            />
          </div>

          <div className="hud-corners relative min-h-[240px] overflow-hidden rounded-xl border border-white/[0.08] bg-[#070709] sm:min-h-[280px]">
            <IntelligenceCore active={coreActive} className="absolute inset-0" />

            <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 border-b border-white/[0.06] bg-[#070709]/80 p-3 backdrop-blur-md">
              <div className="min-w-0">
                <Eyebrow className="block text-zinc-400">Intelligence core</Eyebrow>
                <p className="mt-0.5 text-[12.5px] leading-snug font-medium text-white">
                  {coreActive ? 'Running a mission' : 'Ready when you are'}
                </p>
              </div>
              <Badge tone={coreActive ? 'accent' : 'positive'} dot pulse={coreActive} className="shrink-0 rounded-md">
                {coreActive ? 'Active' : 'Online'}
              </Badge>
            </div>

            <div className="pointer-events-none absolute inset-x-0 bottom-0 grid grid-cols-3 divide-x divide-white/[0.07] border-t border-white/[0.07] bg-[#070709]/85 backdrop-blur-md">
              <div className="px-3 py-2.5">
                <CoreReadout label="Agents" value={`${activeAgents}/${onlineAgents}`} />
              </div>
              <div className="px-3 py-2.5">
                <CoreReadout label="In flight" value={String(executing)} />
              </div>
              <div className="px-3 py-2.5">
                <CoreReadout label="Files" value={String(files.length)} />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Simple 1-Click Overview: What MissionZero Does */}
      <section aria-label="Start in one click" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {START_CARDS.map((card) => (
          <Link
            key={card.href}
            href={card.href}
            className="group flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-[#0f0f12] p-4 transition-colors outline-none hover:border-white/25 hover:bg-[#141418] focus-visible:ring-2 focus-visible:ring-ring"
          >
            <div className="flex items-center justify-between gap-2">
              <span className={cn('inline-flex size-9 items-center justify-center rounded-lg border', card.accent)}>
                <card.icon className="size-4" aria-hidden="true" />
              </span>
              <ArrowUpRight
                aria-hidden="true"
                className="size-4 text-zinc-500 transition-colors group-hover:text-white"
              />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-white">{card.title}</p>
              <p className="text-xs leading-relaxed text-zinc-400">{card.description}</p>
            </div>
          </Link>
        ))}
      </section>

      {/* Key Numbers */}
      <section aria-label="Key numbers" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label="Active tasks"
          value={executing}
          unit={executing === 1 ? 'task' : 'tasks'}
          hint={`${pending} waiting in queue`}
          icon={LoaderCircle}
          tone="primary"
          delay={20}
        />
        <StatTile
          label="Completed"
          value={completedExecutions}
          hint={`${completedTasks} tasks · ${completedRuns} runs`}
          icon={CheckCheck}
          tone="positive"
          delay={40}
        />
        <StatTile
          label="Saved files"
          value={files.length}
          hint="PDF, DOCX, PPTX & Markdown"
          icon={FileText}
          tone="accent"
          delay={60}
        />
        <StatTile
          label="Success rate"
          value={totals.totalTerminal > 0 ? `${totals.successRate}%` : '—'}
          hint={
            totals.totalTerminal > 0
              ? `${totals.totalFinished} of ${totals.totalTerminal} finished`
              : 'No completed runs yet'
          }
          icon={Gauge}
          tone="warning"
          delay={80}
        />
      </section>

      {/* Everyday Focus + Recent Deliverables */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <FocusSprintCard />
        </div>

        <Panel className="p-5 sm:p-6 lg:col-span-4">
          <PanelHeading
            eyebrow="My Files"
            title="Recent files"
            description="Your latest real deliverables."
            action={
              <Badge tone="neutral">
                {files.length} {files.length === 1 ? 'file' : 'files'}
              </Badge>
            }
          />
          {latestFiles.length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-border px-4 py-8 text-center text-xs leading-relaxed text-muted-foreground">
              No files yet. Use <strong>Create Documents</strong> or <strong>Create Presentations</strong> above to build your first deliverable.
            </p>
          ) : (
            <ul className="mt-4 space-y-2">
              {latestFiles.map((file) => (
                <li key={file.id}>
                  <Link
                    href="/vault"
                    className="glass-inset group flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors outline-none hover:border-accent/30 focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span
                      aria-hidden="true"
                      className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-accent/20 bg-accent/10 text-accent"
                    >
                      <FileText className="size-3.5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-medium">{file.name}</span>
                      <span className="mt-0.5 block font-mono text-[10px] tracking-[0.1em] text-muted-foreground uppercase">
                        {file.format.toUpperCase()} · {Math.max(1, Math.round(file.sizeBytes / 1024))} KB · {titleCase(file.kind)}
                      </span>
                    </span>
                    <ArrowUpRight
                      aria-hidden="true"
                      className="size-3.5 shrink-0 text-muted-foreground transition-colors group-hover:text-accent"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Link
            href="/vault"
            className="mt-3 inline-flex items-center gap-1 px-1 text-xs font-medium text-accent underline-offset-4 hover:underline"
          >
            Open My Files
            <ArrowUpRight className="size-3" />
          </Link>
        </Panel>
      </div>

      {/* Collapsible Advanced Workspace Details (keeps home calm for beginners, zero features removed) */}
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => setShowAdvanced((open) => !open)}
          aria-expanded={showAdvanced}
          className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#0f0f12] px-4 py-3 text-left transition-colors hover:border-white/20"
        >
          <span>
            <span className="block text-sm font-medium text-white">
              {showAdvanced ? 'Hide live workspace details & charts' : 'Show live 3D agent network, charts & activity'}
            </span>
            <span className="mt-0.5 block text-xs text-zinc-400">
              AI collaboration status, 3D agent graph, 14-day execution chart, and recent events.
            </span>
          </span>
          <ChevronDown
            aria-hidden="true"
            className={cn('size-4 shrink-0 text-zinc-400 transition-transform duration-150', showAdvanced && 'rotate-180')}
          />
        </button>

        {showAdvanced ? (
          <div className="space-y-5">
            <CollaborationPanel />

            <div className="grid gap-5 lg:grid-cols-12">
              <Panel className="relative overflow-hidden p-5 sm:p-6 lg:col-span-7">
                <PanelHeading
                  eyebrow="3D agent network"
                  title="Live agent network"
                  description="Nodes light up and connections flow while an agent is executing."
                  action={
                    <Link
                      href="/agents"
                      className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'text-accent hover:text-accent')}
                    >
                      Agent Centre
                      <ArrowUpRight />
                    </Link>
                  }
                />

                <div className="glass-inset relative mt-5 overflow-hidden rounded-2xl">
                  <AgentNetwork nodes={nodes} className="h-[300px] sm:h-[336px]" label="Live agent network" />
                </div>

                <p className="mt-3 px-1 text-[11px] leading-relaxed text-muted-foreground">{networkSummary(nodes)}</p>
                <NetworkLegend nodes={nodes} className="mt-3" />
              </Panel>

              <div className="lg:col-span-5">
                <LiveMissionCard />
              </div>
            </div>

            <div className="grid gap-5 lg:grid-cols-12">
              <Panel className="p-5 sm:p-6 lg:col-span-7">
                <PanelHeading
                  eyebrow="Execution trend"
                  title="Finished vs planned"
                  description="Your real tasks and workspace runs over the last 14 days."
                  action={
                    <Link href="/analytics" className={cn(buttonVariants({ variant: 'glass', size: 'sm' }))}>
                      Full analytics
                      <ArrowUpRight />
                    </Link>
                  }
                />
                <ChartContainer config={completionConfig} className="mt-5 aspect-auto h-56 w-full">
                  <AreaChart data={trendData} margin={{ top: 8, right: 6, left: -10, bottom: 0 }}>
                    <defs>
                      <linearGradient id="dashboardFillCompleted" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--color-completed)" stopOpacity={0.42} />
                        <stop offset="95%" stopColor="var(--color-completed)" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} strokeDasharray="3 3" />
                    <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={10} minTickGap={22} />
                    <YAxis tickLine={false} axisLine={false} width={40} allowDecimals={false} />
                    <ChartTooltip content={<ChartTooltipContent indicator="line" />} />
                    <Area
                      type="monotone"
                      dataKey="planned"
                      stroke="var(--color-planned)"
                      strokeWidth={1.5}
                      strokeDasharray="4 4"
                      fill="none"
                    />
                    <Area
                      type="monotone"
                      dataKey="completed"
                      stroke="var(--color-completed)"
                      strokeWidth={2.25}
                      fill="url(#dashboardFillCompleted)"
                    />
                  </AreaChart>
                </ChartContainer>
              </Panel>

              <Panel className="p-5 sm:p-6 lg:col-span-5">
                <PanelHeading
                  eyebrow="Agent performance"
                  title="Specialist progress"
                  description={`${onlineAgents} agents available in the shared queue.`}
                />
                <ul className="mt-5 space-y-4">
                  {agentPerformance.map(({ agent, execution }) => {
                    const stateMeta = AGENT_STATE_LABEL[execution.state]
                    const doneCount = execution.assigned.filter((task) => task.status === 'completed').length
                    const totalCount = execution.assigned.length
                    const pct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0
                    return (
                      <li key={agent.id}>
                        <div className="flex items-center gap-3">
                          <AgentGlyph agentId={agent.id} size="sm" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="truncate text-sm font-medium">{agent.name}</span>
                              <span className="nums text-sm font-medium">{totalCount > 0 ? `${pct}%` : '—'}</span>
                            </div>
                            <div className="mt-0.5 flex items-center justify-between gap-2">
                              <span className="nums font-mono text-[10px] tracking-[0.1em] text-muted-foreground uppercase">
                                {doneCount} done · {totalCount} assigned
                              </span>
                              <span className={cn('font-mono text-[10px] tracking-[0.12em] uppercase', stateMeta.className)}>
                                {stateMeta.label}
                              </span>
                            </div>
                          </div>
                        </div>
                        <Progress
                          value={pct}
                          tone={agent.tone}
                          className="mt-2 h-1"
                          label={`${agent.name} completion rate`}
                        />
                      </li>
                    )
                  })}
                </ul>
              </Panel>
            </div>

            <div className="grid gap-5 lg:grid-cols-12">
              <Panel className="p-5 sm:p-6 lg:col-span-7">
                <PanelHeading
                  eyebrow="Execution timeline"
                  title="Recent activity"
                  description="Newest events from your workspace."
                />
                <ActivityList events={activities} limit={7} className="mt-4" />
              </Panel>
              <div className="lg:col-span-5">
                <QuickActions />
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
