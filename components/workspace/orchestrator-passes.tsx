'use client'

import { ExternalLink } from 'lucide-react'
import { AgentGlyph } from '@/components/shared/brand'
import { Badge } from '@/components/ui/badge'
import { Panel, PanelHeading } from '@/components/ui/panel'
import type { MissionRunRecord } from '@/lib/agents/types'
import type { AgentId, Tone } from '@/lib/types'

type PassState = 'queued' | 'active' | 'done'

const STATE_META: Record<PassState, { label: string; tone: Tone }> = {
  queued: { label: 'Queued', tone: 'neutral' },
  active: { label: 'Running', tone: 'primary' },
  done: { label: 'Complete', tone: 'positive' },
}

function seconds(ms: number): string {
  return `${Math.max(0.1, ms / 1000).toFixed(1)}s`
}

interface PassView {
  role: string
  agentId: AgentId
  name: string
  meta: string
  state: PassState
  badge?: { label: string; tone: Tone }
  summary: string
  details: string[]
  links?: { href: string; label: string; meta: string }[]
  issues?: string[]
  queuedText: string
}

/** Shows the live Orchestrator plan plus the real Research -> Creation -> Verification passes. */
export function OrchestratorPasses({ run }: { run: MissionRunRecord }) {
  const research = run.research
  const creation = run.creation
  const verification = run.verification
  const latestRound = verification ? verification.round + 1 : 0
  const rounds = run.verificationHistory.length

  const researchFailed = run.status === 'failed' && (run.error?.code ?? '').startsWith('research_')
  const researchState: PassState = research ? 'done' : run.status === 'research' ? 'active' : researchFailed ? 'done' : 'queued'
  const creationState: PassState =
    run.status === 'creation' || run.status === 'revising' ? 'active' : creation ? 'done' : 'queued'
  const verificationState: PassState = run.status === 'verification' ? 'active' : verification ? 'done' : 'queued'

  const passes: PassView[] = [
    {
      role: 'research',
      agentId: 'research',
      name: 'Research Agent',
      state: researchState,
      meta: research
        ? `Pass 1 · ${seconds(research.durationMs)} real time${
            research.sources.length > 0 ? ` · ${research.sources.length} web source${research.sources.length === 1 ? '' : 's'}` : ''
          }`
        : 'Pass 1 · live web search + research brief',
      badge: researchFailed ? { label: 'Failed', tone: 'danger' } : undefined,
      summary: research
        ? research.summary
        : researchFailed
          ? (run.error?.message ?? 'The web search failed, so no research was performed and no sources were invented.')
          : 'Searches the live web with Tavily for the assigned topics, retrieves real pages and cites only the sources it actually found.',
      details: research
        ? [
            ...research.keyFindings.slice(0, 5),
            ...research.limitations.slice(0, 2).map((line) => `Limitation: ${line}`),
          ]
        : [],
      links: research
        ? research.sources
            .filter((source): source is typeof source & { url: string } => Boolean(source.url))
            .slice(0, 6)
            .map((source) => ({
              href: source.url,
              label: source.title,
              meta: [source.domain, source.publishedDate].filter(Boolean).join(' · '),
            }))
        : [],
      queuedText: 'Waiting for the research focus from the plan…',
    },
    {
      role: 'creation',
      agentId: 'document',
      name: 'Creation Agent',
      state: creationState,
      badge:
        run.status === 'revising'
          ? { label: 'Revising', tone: 'warning' }
          : creationState === 'active'
            ? { label: 'Running', tone: 'primary' }
            : undefined,
      meta: creation
        ? `Pass 2 · ${seconds(creation.durationMs)} real time across ${creation.attempts} round${creation.attempts === 1 ? '' : 's'}`
        : 'Pass 2 · generates the real files',
      summary:
        creation?.summary ??
        'Writes each planned deliverable and renders it as a real PDF, DOCX, PPTX, Markdown, text or CSV file.',
      details: run.plan
        ? run.plan.deliverables.map((deliverable) => `${deliverable.name} — ${deliverable.format.toUpperCase()}`)
        : [],
      queuedText: 'Waiting for the plan and the research brief…',
    },
    {
      role: 'verification',
      agentId: 'verification',
      name: 'Verification Agent',
      state: verificationState,
      badge: verification
        ? verification.verdict === 'PASS'
          ? { label: 'Approved', tone: 'positive' }
          : { label: 'Needs revision', tone: 'warning' }
        : undefined,
      meta: verification
        ? `Pass 3 · ${seconds(verification.durationMs)} real time · verification round ${latestRound}${rounds > 1 ? ` of ${rounds}` : ''}`
        : 'Pass 3 · inspects the generated files',
      summary: verification?.summary ?? 'Inspects the actual generated files against the instruction, requirements and required sections.',
      details: verification
        ? [
            ...verification.contentChecks,
            `${verification.deterministicChecks.filter((check) => check.passed).length} of ${verification.deterministicChecks.length} automated file checks passed.`,
          ]
        : [],
      issues: verification && verification.verdict === 'FAIL' ? verification.issues.map((issue) => `${issue.file}: ${issue.issue}`) : [],
      queuedText: 'Waiting for the Creation Agent to finish the files…',
    },
  ]

  return (
    <Panel className="p-5 sm:p-6">
      <PanelHeading
        eyebrow="Agent passes"
        title="Orchestrator, Research, Creation & Verification"
        description="Each card fills in only after that agent's real AI handoff completes on the server (Gemini AI drafts, Sarvam AI reviews and finalises). Timings are measured from the run, not animated."
        action={<Badge tone="neutral">{passes.filter((pass) => pass.state === 'done').length} of 3 complete</Badge>}
      />
      <ol className="mt-4 space-y-2.5">
        {passes.map((pass, index) => {
          const meta = pass.badge ? { label: pass.badge.label, tone: pass.badge.tone } : STATE_META[pass.state]
          return (
            <li key={pass.role} className="rounded-xl border border-border bg-background/35 px-3.5 py-3">
              <div className="flex items-center gap-3">
                <AgentGlyph agentId={pass.agentId} size="md" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{pass.name}</p>
                  <p className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">{pass.meta}</p>
                </div>
                <Badge tone={meta.tone} dot pulse={pass.state === 'active'}>
                  {meta.label}
                </Badge>
              </div>
              {pass.state === 'queued' ? (
                <p className="mt-2.5 text-xs leading-relaxed text-muted-foreground">{pass.queuedText}</p>
              ) : (
                <>
                  <p className="mt-2.5 text-xs leading-relaxed text-foreground/85">{pass.summary}</p>
                  {pass.details.length > 0 ? (
                    <ul className="mt-2 list-disc space-y-1 pl-4 text-xs leading-relaxed text-muted-foreground">
                      {pass.details.slice(0, 6).map((detail, detailIndex) => (
                        <li key={`${pass.role}-${detailIndex}`}>{detail}</li>
                      ))}
                    </ul>
                  ) : null}
                  {pass.links && pass.links.length > 0 ? (
                    <div className="mt-2.5 rounded-lg border border-border bg-background/35 px-3 py-2.5">
                      <p className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
                        Sources retrieved
                      </p>
                      <ul className="mt-1.5 space-y-1">
                        {pass.links.map((link) => (
                          <li key={link.href} className="flex flex-wrap items-baseline gap-x-2 text-xs leading-relaxed">
                            <a
                              href={link.href}
                              target="_blank"
                              rel="noopener noreferrer nofollow"
                              className="inline-flex items-start gap-1 rounded text-foreground/90 underline-offset-4 outline-none hover:text-accent hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              <span>{link.label}</span>
                              <ExternalLink aria-hidden="true" className="mt-0.5 size-3 shrink-0 text-muted-foreground" />
                              <span className="sr-only"> (opens the original source in a new tab)</span>
                            </a>
                            {link.meta ? (
                              <span className="font-mono text-[10px] tracking-[0.1em] text-muted-foreground uppercase">
                                {link.meta}
                              </span>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </>
              )}
              {pass.issues && pass.issues.length > 0 ? (
                <div className="mt-2.5 rounded-lg border border-warning/25 bg-warning/8 px-3 py-2">
                  <p className="font-mono text-[10px] tracking-[0.14em] text-warning uppercase">
                    Issues flagged — round {latestRound}
                  </p>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-xs leading-relaxed text-foreground/85">
                    {pass.issues.slice(0, 4).map((issue, issueIndex) => (
                      <li key={`${pass.role}-issue-${issueIndex}`}>{issue}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {index === passes.length - 1 && run.status === 'revising' ? (
                <p className="mt-2.5 text-xs leading-relaxed text-muted-foreground">
                  The latest verification failed, so the Creation Agent is revising the files and the Verification Agent will
                  inspect them again from their new bytes.
                </p>
              ) : null}
            </li>
          )
        })}
      </ol>
      <p className="mt-4 text-[11px] leading-relaxed text-muted-foreground">
        The Orchestrator plans the mission and assigns each agent. The Research Agent searches the live web through Tavily on
        the server and the brief cites only the pages it actually retrieved; if the search fails the run stops with a clear
        error instead of inventing sources. Failed verification triggers a real revision loop with the Creation Agent before a
        run can complete.
      </p>
    </Panel>
  )
}
