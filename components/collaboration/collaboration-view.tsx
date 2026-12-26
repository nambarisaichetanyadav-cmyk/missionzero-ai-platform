'use client'

import type { LucideIcon } from 'lucide-react'
import Link from 'next/link'
import useSWR from 'swr'
import { ArrowRight, ArrowUpRight, CircleAlert, Route, Sparkles, Workflow } from 'lucide-react'
import { PageHeader } from '@/components/shell/page-header'
import { TimeAgo } from '@/components/shared/time-ago'
import { Badge } from '@/components/ui/badge'
import { Notice, Panel, PanelHeading } from '@/components/ui/panel'
import { AGENT_ROLE_LABEL, RUN_STAGE_LABEL, RUN_STAGE_TONE } from '@/lib/agents/labels'
import type { AgentRole } from '@/lib/agents/types'
import { useMissionRun, useRuns } from '@/lib/hooks/use-mission-run'
import { fetchIntegrationStatus } from '@/lib/integrations/status-client'
import type { IntegrationStatus } from '@/lib/integrations/types'
import type { Tone } from '@/lib/types'
import { cn } from '@/lib/utils'

const AGENT_DUETS: { role: AgentRole; work: string; gemini: string; sarvam: string }[] = [
  {
    role: 'orchestrator',
    work: 'Plans the mission',
    gemini: 'Breaks the instruction into verifiable requirements, research focus and deliverable specs.',
    sarvam: 'Reviews the plan against the instruction and finalises wording and structure.',
  },
  {
    role: 'research',
    work: 'Synthesises the retrieved web pages',
    gemini: 'Turns the Tavily pages into a structured brief that cites only the retrieved sources.',
    sarvam: 'Checks the brief against those sources and finalises clarity and language.',
  },
  {
    role: 'creation',
    work: 'Writes each deliverable',
    gemini: 'Drafts the complete document, presentation deck or CSV in the requested format.',
    sarvam: 'Refines content, formatting and Indian-language fluency, then returns the final file text.',
  },
  {
    role: 'verification',
    work: 'Audits the real generated files',
    gemini: 'Reviews the inspected file evidence and issues a verdict with concrete fixes.',
    sarvam: 'Reviews that verdict and the fix list before it is applied to the run.',
  },
]

function ProviderCard({
  icon: Icon,
  name,
  role,
  step,
  model,
  envVar,
  configured,
  duty,
}: {
  icon: LucideIcon
  name: string
  role: string
  step: string
  model: string
  envVar: string
  configured: boolean
  duty: string
}) {
  return (
    <div
      className={cn(
        'flex flex-col rounded-2xl border bg-background/35 p-4 sm:p-5',
        configured ? 'border-border' : 'border-dashed border-border',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl border border-border bg-elevated/60 text-accent"
          >
            <Icon className="size-4" />
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-medium">{name}</span>
            <span className="block font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">{role}</span>
          </span>
        </span>
        <Badge tone={configured ? 'positive' : 'neutral'} dot>
          {configured ? 'Connected' : 'Not configured'}
        </Badge>
      </div>
      <p className="mt-3 text-[13px] leading-relaxed text-muted-foreground">{duty}</p>
      <dl className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 font-mono text-[10px] tracking-[0.12em] uppercase">
        <div className="flex items-baseline gap-1.5">
          <dt className="text-muted-foreground/75">Step</dt>
          <dd className="nums text-foreground/85">{step}</dd>
        </div>
        <div className="flex items-baseline gap-1.5">
          <dt className="text-muted-foreground/75">Model</dt>
          <dd className="text-foreground/85 normal-case">{model}</dd>
        </div>
        <div className="flex items-baseline gap-1.5">
          <dt className="text-muted-foreground/75">Server env</dt>
          <dd className="text-foreground/85">{envVar}</dd>
        </div>
      </dl>
    </div>
  )
}

export function CollaborationView({ initialStatus }: { initialStatus: IntegrationStatus }) {
  const { data } = useSWR<IntegrationStatus>('/api/system/status', fetchIntegrationStatus, {
    fallbackData: initialStatus,
    revalidateOnFocus: true,
    refreshInterval: (latest) => (latest?.mode === 'connected' ? 0 : 15_000),
    errorRetryInterval: 5_000,
  })
  const status = data ?? initialStatus
  const providers = status.providers

  const { runs } = useRuns()
  const latestRunId = runs[0]?.id ?? null
  const { run } = useMissionRun(latestRunId)
  const handoffs = (run?.events ?? []).filter((event) => event.collaborators && event.collaborators.length > 0)

  const environmentBadge: { label: string; tone: Tone; pulse: boolean } =
    providers.environment === 'duet'
      ? { label: 'Collaboration live', tone: 'positive', pulse: true }
      : providers.environment === 'none'
        ? { label: 'Not configured', tone: 'warning', pulse: false }
        : { label: `${providers.environment === 'gemini-only' ? 'Gemini AI' : 'Sarvam AI'} working solo`, tone: 'accent', pulse: false }

  return (
    <>
      <PageHeader
        eyebrow="AI Collaboration"
        title="Gemini and Sarvam, working as one team."
        description="Every agent step in MissionZero is a two-model handoff: Gemini AI drafts the answer, then Sarvam AI reviews it against the same instructions and returns the final version. Both providers are called on every step — stronger reasoning, cleaner structure and fluent Indian languages in one pass."
        actions={
          <Badge tone={environmentBadge.tone} dot pulse={environmentBadge.pulse}>
            {environmentBadge.label}
          </Badge>
        }
      />

      <Panel className="relative overflow-hidden p-5 sm:p-6 animate-rise">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-accent/70 to-transparent"
        />
        <PanelHeading
          eyebrow="Collaboration environment"
          title="Two model families, one shared step"
          description="This is the live setup on the server right now. When both providers are connected, the agent runtime hands Gemini's draft to Sarvam for review and uses the reviewed answer as the step's output."
          action={<Badge tone="neutral">{providers.environment === 'duet' ? '2 collaborators' : '1 collaborator'}</Badge>}
        />

        <div className="mt-5 grid items-stretch gap-3 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
          <ProviderCard
            icon={Sparkles}
            name="Gemini AI"
            role="Drafting lead"
            step="01 · Draft"
            model={providers.geminiModel}
            envVar="GEMINI_API_KEY"
            configured={providers.geminiConfigured}
            duty="Drafts every agent step first: the mission plan, the research brief, each deliverable and the verification review. Reasoning, structure and format compliance live here."
          />

          <div className="flex items-center justify-center gap-1.5 px-1 text-center lg:flex-col">
            <span className="font-mono text-[10px] tracking-[0.16em] text-muted-foreground uppercase">draft</span>
            <ArrowRight aria-hidden="true" className="size-4 rotate-90 text-accent lg:rotate-0" />
            <span className="font-mono text-[10px] tracking-[0.16em] text-muted-foreground uppercase">final</span>
          </div>

          <ProviderCard
            icon={Route}
            name="Sarvam AI"
            role="Review partner"
            step="02 · Review"
            model={providers.sarvamModel}
            envVar="Sarvamapikey"
            configured={providers.sarvamConfigured}
            duty="Reviews each Gemini draft against the same task and returns the final answer, strengthening completeness and Indian-language quality. Also owns multilingual tasks, voice transcription and speech synthesis."
          />
        </div>

        <Notice className="mt-4" tone="accent" icon={<Workflow />}>
          {providers.environment === 'duet'
            ? 'Both collaborators are connected. Every agent call runs the Gemini draft → Sarvam review handoff on the server, and each handoff is written to the run log.'
            : providers.environment === 'none'
              ? 'Neither provider is connected yet. Add GEMINI_API_KEY (drafting lead) and Sarvamapikey (review partner) to switch the collaboration on.'
              : `Only ${providers.environment === 'gemini-only' ? 'Gemini AI' : 'Sarvam AI'} is connected, so steps run solo for now. Add ${providers.environment === 'gemini-only' ? 'Sarvamapikey' : 'GEMINI_API_KEY'} to switch on the two-model handoff.`}
        </Notice>
      </Panel>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Panel className="p-5 sm:p-6 animate-rise" style={{ animationDelay: '40ms' }}>
          <PanelHeading
            eyebrow="Division of labour"
            title="What each model does on every agent step"
            description="Built into the agent runtime, not a toggle: the handoff happens for every mission on the server."
          />
          <ol className="mt-5 space-y-2.5">
            {AGENT_DUETS.map((item) => (
              <li key={item.role} className="rounded-xl border border-border bg-background/35 px-3.5 py-3">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span className="text-sm font-medium">{AGENT_ROLE_LABEL[item.role]}</span>
                  <span className="text-xs text-muted-foreground">{item.work}</span>
                </div>
                <dl className="mt-2.5 grid gap-2 sm:grid-cols-2">
                  <div className="rounded-lg border border-border/70 bg-elevated/25 px-3 py-2">
                    <dt className="flex items-center gap-1.5 font-mono text-[10px] tracking-[0.14em] text-accent uppercase">
                      <Sparkles className="size-3" aria-hidden="true" />
                      Gemini · draft
                    </dt>
                    <dd className="mt-1 text-xs leading-relaxed text-muted-foreground">{item.gemini}</dd>
                  </div>
                  <div className="rounded-lg border border-border/70 bg-elevated/25 px-3 py-2">
                    <dt className="flex items-center gap-1.5 font-mono text-[10px] tracking-[0.14em] text-primary uppercase">
                      <Route className="size-3" aria-hidden="true" />
                      Sarvam · review
                    </dt>
                    <dd className="mt-1 text-xs leading-relaxed text-muted-foreground">{item.sarvam}</dd>
                  </div>
                </dl>
              </li>
            ))}
          </ol>
        </Panel>

        <div className="space-y-5">
          <Panel className="p-5 sm:p-6 animate-rise" style={{ animationDelay: '60ms' }}>
            <PanelHeading
              eyebrow="Live handoff log"
              title={run ? run.title || 'Latest mission run' : 'No mission run yet'}
              description="The two-model handoffs the agents actually performed, read from the saved run events. Nothing here is simulated."
              action={
                run ? (
                  <Badge tone={RUN_STAGE_TONE[run.status]} dot pulse={run.status !== 'completed' && run.status !== 'failed'}>
                    {RUN_STAGE_LABEL[run.status]}
                  </Badge>
                ) : undefined
              }
            />

            {handoffs.length > 0 ? (
              <ol className="mt-4 divide-y divide-border/70">
                {[...handoffs].reverse().map((event) => {
                  const collaborators = event.collaborators ?? []
                  const isDuet = collaborators.length > 1
                  return (
                    <li key={event.seq} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                      <span
                        aria-hidden="true"
                        className={cn(
                          'mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-lg border',
                          isDuet
                            ? 'border-accent/25 bg-accent/8 text-accent'
                            : event.kind === 'warning'
                              ? 'border-warning/25 bg-warning/8 text-warning'
                              : 'border-border bg-elevated/60 text-muted-foreground',
                        )}
                      >
                        {isDuet ? (
                          <Workflow className="size-3.5" />
                        ) : collaborators[0] === 'gemini' ? (
                          <Sparkles className="size-3.5" />
                        ) : (
                          <Route className="size-3.5" />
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
                          <TimeAgo iso={event.at} className="ml-auto font-mono text-[10px] tracking-[0.1em] text-muted-foreground uppercase" />
                        </div>
                        <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{event.message}</p>
                      </div>
                    </li>
                  )
                })}
              </ol>
            ) : (
              <Notice className="mt-4" icon={<CircleAlert />}>
                {run
                  ? 'This run has not logged a two-model handoff yet. Handoffs appear here as each agent step completes.'
                  : 'Send a mission from the AI Workspace and the handoffs between Gemini AI and Sarvam AI will appear here as the agents work.'}
              </Notice>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-4">
              {run ? (
                <Link
                  href={`/workspace?run=${run.id}`}
                  className="inline-flex items-center gap-1 px-1 text-xs font-medium text-accent underline-offset-4 hover:underline"
                >
                  Open this run
                  <ArrowUpRight className="size-3" />
                </Link>
              ) : null}
              <Link
                href="/workspace"
                className="inline-flex items-center gap-1 px-1 text-xs font-medium text-accent underline-offset-4 hover:underline"
              >
                Start a mission
                <ArrowUpRight className="size-3" />
              </Link>
            </div>
          </Panel>

          <Panel className="p-5 sm:p-6 animate-rise" style={{ animationDelay: '90ms' }}>
            <PanelHeading
              eyebrow="Reliability"
              title="When a partner can't take part"
              description="Both models are the default, not a chain. If one cannot take part in a step, the team adapts and the run records exactly what happened."
            />
            <ul className="mt-4 space-y-2.5 text-[13px] leading-relaxed text-muted-foreground">
              <li className="flex items-start gap-2.5">
                <Sparkles aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-accent" />
                <span>
                  Gemini unreachable, out of quota or returning an auth/provider error — Sarvam AI completes that step on
                  its own and the run logs a warning.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <Route aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-primary" />
                <span>
                  Sarvam&apos;s review pass fails, times out or is not configured — Gemini&apos;s draft is used as the final
                  answer for that step.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <CircleAlert aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-warning" />
                <span>Both providers fail — the run stops with a clear error. No demo content is substituted.</span>
              </li>
            </ul>
            <Notice className="mt-4">{status.note}</Notice>
          </Panel>
        </div>
      </div>
    </>
  )
}
