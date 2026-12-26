'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import useSWR from 'swr'
import { ArrowUpRight, CheckCheck, CircleAlert, Cpu, Route, Search, ShieldCheck, Sparkles, Timer, TrendingUp } from 'lucide-react'
import { PageHeader } from '@/components/shell/page-header'
import { useMissionState } from '@/components/providers/mission-provider'
import { ActivityList } from '@/components/shared/activity-list'
import { AgentGlyph } from '@/components/shared/brand'
import { StatTile } from '@/components/shared/stat-tile'
import { Badge } from '@/components/ui/badge'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { Select } from '@/components/ui/controls'
import { Notice, Panel, PanelHeading } from '@/components/ui/panel'
import { Progress } from '@/components/ui/progress'
import { agents, analyticsTotals, completionTrend, timeSaved } from '@/lib/demo-data'
import { formatHours } from '@/lib/format'
import { fetchIntegrationStatus } from '@/lib/integrations/status-client'
import type { ActivityType } from '@/lib/types'
import type { IntegrationStatus } from '@/lib/integrations/types'

const completionConfig: ChartConfig = {
  completed: { label: 'Completed', color: 'var(--chart-1)' },
  planned: { label: 'Planned', color: 'var(--chart-2)' },
}

const timeSavedConfig: ChartConfig = {
  minutes: { label: 'Minutes saved (estimate)', color: 'var(--chart-3)' },
}

const EVENT_FILTERS: { value: 'all' | ActivityType; label: string }[] = [
  { value: 'all', label: 'All events' },
  { value: 'completed', label: 'Completed' },
  { value: 'started', label: 'Started' },
  { value: 'failed', label: 'Failed or stopped' },
  { value: 'approved', label: 'Approved' },
  { value: 'file', label: 'Files' },
]

export function AnalyticsView({ initialStatus }: { initialStatus: IntegrationStatus }) {
  const activities = useMissionState((state) => state.activities)
  const [eventType, setEventType] = useState<'all' | ActivityType>('all')
  const { data, error: statusError } = useSWR<IntegrationStatus>(
    '/api/system/status',
    fetchIntegrationStatus,
    {
      fallbackData: initialStatus,
      revalidateOnFocus: true,
      refreshInterval: (latest) => (latest?.mode === 'connected' ? 0 : 15_000),
      errorRetryInterval: 5_000,
    },
  )
  const status = data ?? initialStatus

  const totalAgentTasks = agents.reduce((sum, agent) => sum + agent.tasksCompleted, 0)
  const weeklyMinutes = timeSaved.slice(-7).reduce((sum, point) => sum + point.minutes, 0)
  const filteredEvents = useMemo(
    () =>
      eventType === 'all'
        ? activities
        : activities.filter((event) =>
            eventType === 'failed'
              ? event.type === 'failed' || event.type === 'rejected'
              : event.type === eventType,
          ),
    [activities, eventType],
  )

  return (
    <>
      <PageHeader
        eyebrow="Activity & Analytics"
        title="Proof of work, not just promises."
        description="What your agents finished, how reliably they finished it, and an estimate of the time each mission gave back to you. Anything marked as an estimate is calculated from sample handling times."
        actions={<Badge tone="neutral">Sample data · resets on reload</Badge>}
      />

      <section aria-label="Productivity summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label="Tasks completed · 30 days"
          value={analyticsTotals.tasksCompleted30d}
          hint={`${analyticsTotals.tasksCompletedDelta} vs previous 30 days`}
          icon={CheckCheck}
          tone="positive"
        />
        <StatTile
          label="Time saved · 30 days"
          value={analyticsTotals.hoursSaved30d}
          unit="hours"
          hint={`Estimate, not measured · ${analyticsTotals.hoursSavedDelta} vs previous month`}
          icon={Timer}
          tone="accent"
          delay={30}
        />
        <StatTile
          label="Average turnaround"
          value={analyticsTotals.avgTurnaroundMinutes}
          unit="min"
          hint={`${analyticsTotals.avgTurnaroundDelta} faster than last month`}
          icon={TrendingUp}
          tone="primary"
          delay={60}
        />
        <StatTile
          label="Mission success rate"
          value={`${analyticsTotals.successRate}%`}
          hint={`${analyticsTotals.approvalsApproved} of ${analyticsTotals.approvalRequests} approval requests approved`}
          icon={ShieldCheck}
          tone="warning"
          delay={90}
        />
      </section>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Panel className="p-5 sm:p-6 animate-rise">
          <PanelHeading
            eyebrow="Task completion trend"
            title="Finished vs planned"
            description="Tasks completed each day against what was planned, last 14 days (sample values)."
            action={<Badge tone="positive">+18%</Badge>}
          />
          <ChartContainer config={completionConfig} className="mt-5 aspect-auto h-60 w-full">
            <AreaChart data={completionTrend} margin={{ top: 8, right: 6, left: -10, bottom: 0 }}>
              <defs>
                <linearGradient id="fillCompleted" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--color-completed)" stopOpacity={0.38} />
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
                fill="url(#fillCompleted)"
              />
            </AreaChart>
          </ChartContainer>
          <div className="mt-3 flex items-center gap-4 font-mono text-[10px] tracking-[0.12em] text-muted-foreground uppercase">
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="h-0.5 w-4 rounded-full bg-chart-1" /> Completed
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="h-0.5 w-4 rounded-full border-t border-dashed border-chart-2" /> Planned
            </span>
          </div>
        </Panel>

        <Panel className="p-5 sm:p-6 animate-rise" style={{ animationDelay: '40ms' }}>
          <PanelHeading
            eyebrow="Time saved · estimate"
            title="Minutes returned per day"
            description="Estimated manual time avoided each day, based on sample average handling times per task type."
            action={<Badge tone="accent">{formatHours(weeklyMinutes)} this week · est.</Badge>}
          />
          <ChartContainer config={timeSavedConfig} className="mt-5 aspect-auto h-60 w-full">
            <BarChart data={timeSaved} margin={{ top: 8, right: 6, left: -6, bottom: 0 }}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={10} minTickGap={22} />
              <YAxis tickLine={false} axisLine={false} width={40} />
              <ChartTooltip content={<ChartTooltipContent hideIndicator />} />
              <Bar dataKey="minutes" fill="var(--color-minutes)" radius={[6, 6, 2, 2]} maxBarSize={18} />
            </BarChart>
          </ChartContainer>
          <Notice className="mt-3">
            Estimates only: each completed task type is multiplied by a sample manual handling time. They are not measured
            against your calendar.
          </Notice>
        </Panel>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.25fr)]">
        <Panel className="p-5 sm:p-6 animate-rise">
          <PanelHeading
            eyebrow="Agent utilisation"
            title="Share of finished tasks"
            description="How the completed task volume splits across your agents."
          />
          <ul className="mt-5 space-y-4">
            {agents.map((agent) => {
              const share = Math.round((agent.tasksCompleted / totalAgentTasks) * 100)
              return (
                <li key={agent.id} className="space-y-2">
                  <div className="flex items-center gap-3">
                    <AgentGlyph agentId={agent.id} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-sm">{agent.name}</span>
                        <span className="nums text-sm font-medium">{share}%</span>
                      </div>
                      <p className="nums mt-0.5 font-mono text-[10px] tracking-[0.1em] text-muted-foreground uppercase">
                        {agent.tasksCompleted} tasks · {agent.avgMinutes} min avg
                      </p>
                    </div>
                  </div>
                  <Progress value={share} tone={agent.tone} label={`${agent.name} share of completed tasks`} />
                </li>
              )
            })}
          </ul>
        </Panel>

        <Panel className="p-5 sm:p-6 animate-rise" style={{ animationDelay: '40ms' }}>
          <PanelHeading
            eyebrow="Execution history"
            title="Every recorded event"
            description="Tasks, missions, files and approval decisions, including the ones happening right now."
            action={
              <Select
                aria-label="Filter execution history by event type"
                value={eventType}
                onChange={(event) => setEventType(event.target.value as 'all' | ActivityType)}
              >
                {EVENT_FILTERS.map((filter) => (
                  <option key={filter.value} value={filter.value}>
                    {filter.label}
                  </option>
                ))}
              </Select>
            }
          />
          <div className="mt-4 max-h-[26rem] overflow-y-auto pr-1">
            <ActivityList events={filteredEvents} />
          </div>
        </Panel>
      </div>

      <Panel id="system" className="mt-5 scroll-mt-24 p-5 sm:p-6 animate-rise">
        <PanelHeading
          eyebrow="System status"
          title="What is real and what is demo"
          description="AI Workspace missions run as a two-model team: Gemini AI drafts each step and Sarvam AI reviews and finalises it through a server route. Here is exactly what this build is running and what is still sample data."
          action={
            <Badge tone={status.mode === 'connected' ? 'positive' : 'accent'} dot>
              {status.mode === 'connected' ? 'Connected' : 'Demo mode'}
            </Badge>
          }
        />

        <div className="mt-5 grid gap-3 md:grid-cols-2">
          {status.services.map((service) => (
            <div key={service.id} className="rounded-xl border border-border bg-background/35 p-4">
              <div className="flex items-start justify-between gap-3">
                <span className="flex items-center gap-2.5 text-sm font-medium">
                  <span
                    aria-hidden="true"
                    className="inline-flex size-8 items-center justify-center rounded-lg border border-border bg-elevated/60 text-muted-foreground"
                  >
                    {service.id === 'gemini' ? (
                      <Sparkles className="size-4" />
                    ) : service.id === 'sarvam' ? (
                      <Route className="size-4" />
                    ) : service.id === 'tavily' ? (
                      <Search className="size-4" />
                    ) : (
                      <Cpu className="size-4" />
                    )}
                  </span>
                  {service.name}
                </span>
                <Badge tone={service.configured ? 'positive' : 'neutral'} dot>
                  {service.configured ? 'Configured' : 'Not configured'}
                </Badge>
              </div>
              <p className="mt-3 text-[13px] leading-relaxed text-muted-foreground">{service.role}</p>
              <p className="mt-2 font-mono text-[10px] tracking-[0.12em] text-muted-foreground/80 uppercase">
                Server env · {service.envVar}
              </p>
            </div>
          ))}
        {statusError ? (
          <div className="flex items-start gap-2 rounded-xl border border-warning/25 bg-warning/8 p-4 text-sm text-warning md:col-span-2">
            <CircleAlert className="mt-0.5 size-4 shrink-0" />
            Live status refresh failed, so this shows the status the server reported when the page loaded.
          </div>
        ) : null}
        </div>

        <Notice className="mt-4">{status.note}</Notice>

        <Link
          href="/collaboration"
          className="mt-3 inline-flex items-center gap-1 px-1 text-xs font-medium text-accent underline-offset-4 hover:underline"
        >
          Open the AI Collaboration environment
          <ArrowUpRight className="size-3" />
        </Link>

        <dl className="mt-4 grid gap-3 text-xs sm:grid-cols-3">
          <div className="rounded-xl border border-border bg-background/35 px-3.5 py-3">
            <dt className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">AI collaboration</dt>
            <dd className="mt-1 text-foreground/90">
              {status.providers.environment === 'duet'
                ? `Gemini AI drafts, Sarvam AI reviews and finalises (server, ${status.providers.geminiModel} + ${status.providers.sarvamModel})`
                : status.providers.environment === 'gemini-only'
                  ? `Gemini AI working solo (server, ${status.providers.geminiModel}) — Sarvam review partner not configured`
                  : status.providers.environment === 'sarvam-only'
                    ? `Sarvam AI working solo (server, ${status.providers.sarvamModel}) — Gemini drafting lead not configured`
                    : status.planner === 'langgraph'
                      ? 'LangGraph backend (adapter pending)'
                      : 'Not configured — GEMINI_API_KEY and Sarvamapikey required'}
            </dd>
          </div>
          <div className="rounded-xl border border-border bg-background/35 px-3.5 py-3">
            <dt className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">Secrets</dt>
            <dd className="mt-1 text-foreground/90">Server-side environment variables only; never sent to the browser</dd>
          </div>
          <div className="rounded-xl border border-border bg-background/35 px-3.5 py-3">
            <dt className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">Storage</dt>
            <dd className="mt-1 text-foreground/90">In-memory demo state; resets on reload</dd>
          </div>
        </dl>
      </Panel>
    </>
  )
}
