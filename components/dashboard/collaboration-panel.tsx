'use client'

import type { LucideIcon } from 'lucide-react'
import Link from 'next/link'
import useSWR from 'swr'
import { ArrowRight, ArrowUpRight, CircleAlert, Route, Sparkles, Workflow } from 'lucide-react'
import { TimeAgo } from '@/components/shared/time-ago'
import { Badge } from '@/components/ui/badge'
import { Notice, Panel, PanelHeading } from '@/components/ui/panel'
import { AGENT_ROLE_LABEL, RUN_STAGE_LABEL, RUN_STAGE_TONE } from '@/lib/agents/labels'
import { isTerminalStage } from '@/lib/agents/types'
import { useMissionRun, useRuns } from '@/lib/hooks/use-mission-run'
import { fetchIntegrationStatus } from '@/lib/integrations/status-client'
import type { IntegrationStatus } from '@/lib/integrations/types'
import type { Tone } from '@/lib/types'
import { cn } from '@/lib/utils'

const LATEST_HANDOFF_LIMIT = 4

function CollaboratorTile({
  icon: Icon,
  name,
  role,
  model,
  duty,
  configured,
  tone,
}: {
  icon: LucideIcon
  name: string
  role: string
  model: string
  duty: string
  configured: boolean
  tone: 'accent' | 'primary'
}) {
  return (
    <div
      className={cn(
        'relative flex min-w-0 flex-col overflow-hidden rounded-xl border bg-background/45 p-3.5 transition-colors sm:p-4',
        configured
          ? tone === 'accent'
            ? 'border-white/10 hover:border-accent/35'
            : 'border-white/10 hover:border-primary/35'
          : 'border-dashed border-border',
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute inset-x-4 top-0 h-px bg-linear-to-r from-transparent to-transparent',
          configured ? (tone === 'accent' ? 'via-accent/55' : 'via-primary/55') : 'via-white/10',
        )}
      />
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden="true"
            className={cn(
              'inline-flex size-8 shrink-0 items-center justify-center rounded-lg border',
              tone === 'accent'
                ? 'border-accent/25 bg-accent/10 text-accent'
                : 'border-primary/25 bg-primary/10 text-primary',
            )}
          >
            <Icon className="size-4" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium">{name}</span>
            <span className="block font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
              {role}
            </span>
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5 font-mono text-[10px] tracking-[0.12em] uppercase">
          <span
            aria-hidden="true"
            className={cn('size-1.5 rounded-full', configured ? 'bg-positive' : 'bg-muted-foreground/50')}
          />
          <span className={configured ? 'text-positive' : 'text-muted-foreground'}>
            {configured ? 'Live' : 'Off'}
          </span>
        </span>
      </div>
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{duty}</p>
      <p className="mt-2.5 truncate font-mono text-[10px] tracking-[0.1em] text-muted-foreground">{model}</p>
    </div>
  )
}

export function CollaborationPanel() {
  const { data } = useSWR<IntegrationStatus>('/api/system/status', fetchIntegrationStatus, {
    revalidateOnFocus: true,
    refreshInterval: (latest) => (latest?.mode === 'connected' ? 0 : 15_000),
    errorRetryInterval: 5_000,
  })
  const providers = data?.providers

  const { runs } = useRuns()
  const latestRunId = runs[0]?.id ?? null
  const { run } = useMissionRun(latestRunId)
  const handoffs = (run?.events ?? [])
    .filter((event) => event.collaborators && event.collaborators.length > 0)
    .slice(-LATEST_HANDOFF_LIMIT)
    .reverse()

  if (!providers) {
    return (
      <Panel className="p-5 sm:p-6 animate-rise" aria-hidden="true">
        <div className="h-44 animate-pulse rounded-xl bg-elevated/40" />
      </Panel>
    )
  }

  const environment = providers.environment
  const isDuet = environment === 'duet'
  const environmentBadge: { label: string; tone: Tone; pulse: boolean } = isDuet
    ? { label: 'Collaboration live', tone: 'positive', pulse: true }
    : environment === 'none'
      ? { label: 'Not configured', tone: 'warning', pulse: false }
      : {
          label: `${environment === 'gemini-only' ? 'Gemini AI' : 'Sarvam AI'} working solo`,
          tone: 'accent',
          pulse: false,
        }
  const activeRun = run ? !isTerminalStage(run.status) : false

  return (
    <Panel className="relative overflow-hidden p-5 sm:p-6 animate-rise" style={{ animationDelay: '45ms' }}>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-accent/70 to-transparent"
      />
      <PanelHeading
        eyebrow="AI collaboration"
        title="Gemini drafts every step, Sarvam finalises it"
        description="Built into the agent runtime on the server: Gemini AI writes the plan, research brief, deliverable and verification review, then Sarvam AI reviews each one against the same task and returns the final answer."
        action={
          <Badge tone={environmentBadge.tone} dot pulse={environmentBadge.pulse}>
            {environmentBadge.label}
          </Badge>
        }
      />

      <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:gap-5">
        <div className="min-w-0">
          <div className="grid items-center gap-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
            <CollaboratorTile
              icon={Sparkles}
              name="Gemini AI"
              role="Drafting lead"
              model={providers.geminiModel}
              duty="Drafts every step first: the plan, the research brief, the deliverable and the verification review."
              configured={providers.geminiConfigured}
              tone="accent"
            />

            <div className="flex items-center justify-center gap-1.5 text-center sm:flex-col">
              <span className="font-mono text-[10px] tracking-[0.16em] text-muted-foreground uppercase">draft</span>
              <ArrowRight aria-hidden="true" className="size-4 rotate-90 text-accent sm:rotate-0" />
              <span className="font-mono text-[10px] tracking-[0.16em] text-muted-foreground uppercase">final</span>
            </div>

            <CollaboratorTile
              icon={Route}
              name="Sarvam AI"
              role="Review partner"
              model={providers.sarvamModel}
              duty="Reviews each Gemini draft against the same task and returns the final answer for the step."
              configured={providers.sarvamConfigured}
              tone="primary"
            />
          </div>

          {!isDuet ? (
            <Notice className="mt-3" tone={environment === 'none' ? 'warning' : 'accent'} icon={<CircleAlert />}>
              {environment === 'none'
                ? 'Neither provider is connected yet, so missions cannot run. Connect Gemini AI and Sarvam AI to switch the collaboration on.'
                : `Only ${environment === 'gemini-only' ? 'Gemini AI' : 'Sarvam AI'} is connected, so steps run solo for now. Connect the other provider to switch the two-model handoff on.`}
            </Notice>
          ) : null}
        </div>

        <div className="glass-inset flex min-w-0 flex-col rounded-xl p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-mono text-[10px] tracking-[0.16em] text-muted-foreground uppercase">
                Latest run · handoff log
              </p>
              <p className="mt-0.5 truncate text-sm font-medium">{run ? run.title || 'Untitled run' : 'No mission run yet'}</p>
            </div>
            {run ? (
              <Badge tone={RUN_STAGE_TONE[run.status]} dot pulse={activeRun} className="shrink-0">
                {RUN_STAGE_LABEL[run.status]}
              </Badge>
            ) : null}
          </div>

          {handoffs.length > 0 ? (
            <ol className="mt-2.5 divide-y divide-border/70">
              {handoffs.map((event) => {
                const collaborators = event.collaborators ?? []
                const duet = collaborators.length > 1
                return (
                  <li key={event.seq} className="flex items-start gap-2.5 py-2.5 first:pt-1 last:pb-0">
                    <span
                      aria-hidden="true"
                      className={cn(
                        'mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-md border',
                        duet
                          ? 'border-accent/25 bg-accent/8 text-accent'
                          : event.kind === 'warning'
                            ? 'border-warning/25 bg-warning/8 text-warning'
                            : 'border-border bg-elevated/60 text-muted-foreground',
                      )}
                    >
                      {duet ? (
                        <Workflow className="size-3" />
                      ) : collaborators[0] === 'gemini' ? (
                        <Sparkles className="size-3" />
                      ) : (
                        <Route className="size-3" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="text-xs font-medium">{AGENT_ROLE_LABEL[event.agent]}</span>
                        <span className="flex items-center gap-1">
                          {collaborators.map((provider) => (
                            <span
                              key={provider}
                              className={cn(
                                'rounded-full border px-1.5 py-px font-mono text-[9px] tracking-[0.12em] uppercase',
                                provider === 'gemini'
                                  ? 'border-accent/25 bg-accent/8 text-accent'
                                  : 'border-primary/25 bg-primary/8 text-primary',
                              )}
                            >
                              {provider === 'gemini' ? 'Gemini' : 'Sarvam'}
                            </span>
                          ))}
                        </span>
                        <TimeAgo
                          iso={event.at}
                          className="ml-auto font-mono text-[10px] tracking-[0.1em] text-muted-foreground uppercase"
                        />
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                        {event.message}
                      </p>
                    </div>
                  </li>
                )
              })}
            </ol>
          ) : (
            <Notice className="mt-3" icon={<CircleAlert />}>
              {run
                ? 'This run has not logged a two-model handoff yet. Handoffs appear here as each agent step completes.'
                : 'Send a mission and the handoffs between Gemini AI and Sarvam AI will appear here as the agents work.'}
            </Notice>
          )}

          <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 pt-3">
            {run ? (
              <Link
                href={`/workspace?run=${run.id}`}
                className="inline-flex items-center gap-1 text-xs font-medium text-accent underline-offset-4 hover:underline"
              >
                Open this run
                <ArrowUpRight className="size-3" aria-hidden="true" />
              </Link>
            ) : null}
            <Link
              href="/collaboration"
              className="inline-flex items-center gap-1 text-xs font-medium text-accent underline-offset-4 hover:underline"
            >
              How the collaboration works
              <ArrowUpRight className="size-3" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </Panel>
  )
}
