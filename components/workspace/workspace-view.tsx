'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowUpRight, CircleAlert, Info, LoaderCircle, RotateCw } from 'lucide-react'
import { PageHeader } from '@/components/shell/page-header'
import { BrandMark } from '@/components/shared/brand'
import { CommandComposer } from '@/components/shared/command-composer'
import { AgentAssignment } from '@/components/workspace/agent-assignment'
import { LiveAgentNetwork } from '@/components/workspace/live-agent-network'
import { MissionControl } from '@/components/workspace/mission-control'
import { MissionTimeline } from '@/components/workspace/mission-timeline'
import { OrchestratorPasses } from '@/components/workspace/orchestrator-passes'
import { PlanSteps } from '@/components/workspace/plan-steps'
import { PlanningIndicator } from '@/components/workspace/planning-indicator'
import { ResultsPanel } from '@/components/workspace/results-panel'
import { ResearchSources } from '@/components/workspace/research-sources'
import { RunThread } from '@/components/workspace/run-thread'
import { WorkspaceReady } from '@/components/workspace/workspace-ready'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Notice, Panel, PanelHeading } from '@/components/ui/panel'
import { RUN_STAGE_LABEL, RUN_STAGE_TONE } from '@/lib/agents/labels'
import { isTerminalStage } from '@/lib/agents/types'
import { useMissionRun } from '@/lib/hooks/use-mission-run'
import { demoLanguageTag, SUPPORTED_LANGUAGES } from '@/lib/integrations/demo-planner'
import { collaborationEnvironmentLabel } from '@/lib/integrations/status-client'
import type { IntegrationStatus } from '@/lib/integrations/types'
import type { Tone } from '@/lib/types'

interface LaunchRequest {
  prompt: string
  language: string
}

interface LaunchError {
  message: string
  request: LaunchRequest
}

const RUN_ID_PATTERN = /^run_[a-z0-9]{6,32}$/

export function WorkspaceView({
  initialPrompt,
  initialLanguage,
  initialRunId,
  initialStatus,
}: {
  initialPrompt: string
  initialLanguage: string
  initialRunId: string
  initialStatus: IntegrationStatus
}) {
  const router = useRouter()
  const [runId, setRunId] = useState<string | null>(RUN_ID_PATTERN.test(initialRunId) ? initialRunId : null)
  const [submitting, setSubmitting] = useState<LaunchRequest | null>(null)
  const [launchError, setLaunchError] = useState<LaunchError | null>(null)
  const startedFromQueryRef = useRef(false)
  const threadRef = useRef<HTMLOListElement>(null)
  const { run, error: runError, refresh } = useMissionRun(runId)
  const submittingRef = useRef(false)

  // Navigating to /workspace (New mission) clears the open run; navigating to
  // /workspace?run=... reopens a saved run.
  useEffect(() => {
    setRunId(RUN_ID_PATTERN.test(initialRunId) ? initialRunId : null)
  }, [initialRunId])

  const launch = useCallback(
    async (request: LaunchRequest) => {
      if (submittingRef.current) {
        throw new Error('A run is already being started. Give it a moment.')
      }
      submittingRef.current = true
      setLaunchError(null)
      setSubmitting(request)
      try {
        const response = await fetch('/api/missions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(request),
        })
        const payload = (await response.json().catch(() => null)) as
          | { ok?: boolean; runId?: string; message?: string }
          | null
        if (!response.ok || !payload?.ok || typeof payload.runId !== 'string') {
          throw new Error(payload?.message || `The orchestration request failed (HTTP ${response.status}).`)
        }
        setRunId(payload.runId)
        router.replace(`/workspace?run=${payload.runId}`, { scroll: false })
      } catch (error) {
        const message = error instanceof Error && error.message ? error.message : 'The orchestration request failed.'
        setLaunchError({ message, request })
        throw error
      } finally {
        submittingRef.current = false
        setSubmitting((current) => (current === request ? null : current))
      }
    },
    [router],
  )

  // Dashboard quick actions arrive as /workspace?prompt=... and launch once.
  useEffect(() => {
    if (startedFromQueryRef.current || initialRunId) return
    const prompt = initialPrompt.trim().slice(0, 2000)
    if (prompt.length < 8) return
    startedFromQueryRef.current = true
    const language = SUPPORTED_LANGUAGES.some((item) => item.code === initialLanguage) ? initialLanguage : 'auto'
    void launch({ prompt, language }).catch(() => {})
  }, [initialPrompt, initialLanguage, initialRunId, launch])

  const eventCount = run?.events.length ?? 0
  useEffect(() => {
    const thread = threadRef.current
    if (thread) thread.scrollTop = thread.scrollHeight
  }, [submitting, launchError, runId, run?.status, eventCount])

  async function handleSubmit(prompt: string, language: string) {
    await launch({ prompt, language })
  }

  function handleRunExample(prompt: string) {
    void launch({ prompt, language: 'auto' }).catch(() => {})
  }

  const activeRun = Boolean(run && !isTerminalStage(run.status))
  const providerLabel = run?.model || collaborationEnvironmentLabel(initialStatus.providers)
  const headerBadge: { label: string; tone: Tone; pulse: boolean } = submitting
    ? { label: `${providerLabel} · starting`, tone: 'primary', pulse: true }
    : run
      ? {
          label: `${providerLabel} · ${RUN_STAGE_LABEL[run.status].toLowerCase()}`,
          tone: RUN_STAGE_TONE[run.status],
          pulse: activeRun,
        }
      : runId
        ? { label: `${providerLabel} · loading run`, tone: 'accent', pulse: true }
        : { label: `${providerLabel} · ready`, tone: 'accent', pulse: false }

  const languageTag = run
    ? demoLanguageTag(run.language)
    : submitting
      ? demoLanguageTag(submitting.language)
      : 'Any language'

  return (
    <>
      <PageHeader
        eyebrow="AI Workspace"
        title="Give an instruction. Watch it get done."
        description="Type or dictate a mission in your language. The Orchestrator plans it, the Research Agent searches the live web with Tavily and cites the pages it retrieved, then the Creation and Verification Agents work as a two-model team — Gemini AI drafts each step and Sarvam AI reviews and finalises it — generating real PDF, DOCX or PPTX files and checking claims against those sources before the run is marked complete. Every step is saved with the run."
        actions={
          <Badge tone={headerBadge.tone} dot pulse={headerBadge.pulse}>
            {headerBadge.label}
          </Badge>
        }
      />

      <div className="grid gap-5 xl:grid-cols-12">
        <Panel className="flex flex-col p-5 sm:p-6 xl:sticky xl:top-20 xl:col-span-5 xl:max-h-[calc(100svh-6.5rem)] xl:self-start">
          <PanelHeading
            eyebrow="Command thread"
            title="Conversation"
            description="One instruction in; the saved run, its live status and its result out."
            action={
              <span className="inline-flex items-center rounded-full border border-border bg-elevated/70 px-2.5 py-1 text-[11px] text-muted-foreground">
                {languageTag}
              </span>
            }
          />

          <ol
            ref={threadRef}
            className="mt-5 min-h-0 flex-1 space-y-5 overflow-y-auto pr-1 xl:max-h-[22rem]"
            aria-label="Mission conversation"
          >
            {!runId && !submitting && !launchError ? (
              <li className="flex gap-3">
                <BrandMark className="mt-0.5 size-7 shrink-0 text-foreground" />
                <div className="min-w-0 flex-1 space-y-3">
                  <div className="glass-inset rounded-2xl rounded-tl-md px-4 py-3.5">
                    <div className="flex flex-wrap items-center gap-2 pb-2">
                      <span className="text-xs font-medium">MissionZero</span>
                      <span className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
                        {collaborationEnvironmentLabel(initialStatus.providers)}
                      </span>
                      <Badge tone="accent" dot className="ml-auto">
                        Ready
                      </Badge>
                    </div>
                    <p className="text-sm leading-relaxed">
                      <span className="font-medium">No run open in this workspace.</span> Send an instruction and the
                      Orchestrator plans it, the Research and Creation Agents do the work, and the Verification Agent inspects
                      the real generated files before anything is marked complete.
                    </p>
                  </div>

                  <Notice icon={<Info />}>
                    Runs are saved to Execution History the moment they are received. Refreshing this page, or opening a
                    previous run from history, shows the same live state and deliverables.
                  </Notice>
                </div>
              </li>
            ) : null}

            {run ? (
              <RunThread
                run={run}
                retrying={submitting !== null}
                onRetry={() => {
                  void launch({ prompt: run.prompt, language: run.language }).catch(() => {})
                }}
              />
            ) : null}

            {runId && !run && !runError ? (
              <li className="flex gap-3" role="status">
                <BrandMark className="mt-0.5 size-7 animate-pulse text-foreground" />
                <div className="glass-inset min-w-0 flex-1 rounded-2xl rounded-tl-md px-4 py-3.5">
                  <p className="flex items-center gap-2 text-sm leading-relaxed">
                    <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin text-accent" />
                    Reopening the saved run…
                  </p>
                </div>
              </li>
            ) : null}

            {runId && !run && runError ? (
              <li className="flex gap-3">
                <span
                  aria-hidden="true"
                  className="mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-lg border border-destructive/30 bg-destructive/10 text-destructive"
                >
                  <CircleAlert className="size-3.5" />
                </span>
                <div
                  role="alert"
                  className="min-w-0 flex-1 rounded-2xl rounded-tl-md border border-destructive/25 bg-destructive/8 px-4 py-3.5"
                >
                  <p className="text-xs font-medium text-destructive">The run could not be loaded</p>
                  <p className="mt-1 text-sm leading-relaxed text-foreground/90">{runError.message}</p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <Button
                      variant="glass"
                      size="sm"
                      onClick={() => {
                        void refresh()
                      }}
                    >
                      <RotateCw />
                      Try again
                    </Button>
                    <Link
                      href="/workspace"
                      className="inline-flex items-center gap-1 text-xs font-medium text-accent underline-offset-4 hover:underline"
                    >
                      Start a new mission
                      <ArrowUpRight className="size-3" />
                    </Link>
                  </div>
                </div>
              </li>
            ) : null}

            {submitting ? <PlanningIndicator prompt={submitting.prompt} /> : null}

            {launchError && !submitting ? (
              <li className="flex gap-3">
                <span
                  aria-hidden="true"
                  className="mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-lg border border-destructive/30 bg-destructive/10 text-destructive"
                >
                  <CircleAlert className="size-3.5" />
                </span>
                <div
                  role="alert"
                  className="min-w-0 flex-1 rounded-2xl rounded-tl-md border border-destructive/25 bg-destructive/8 px-4 py-3.5"
                >
                  <p className="text-xs font-medium text-destructive">The run could not be started</p>
                  <p className="mt-1 text-sm leading-relaxed text-foreground/90">{launchError.message}</p>
                  <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                    “{launchError.request.prompt}”
                  </p>
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    No demo response was substituted. Fix the issue above or retry the same instruction.
                  </p>
                  <Button
                    variant="glass"
                    size="sm"
                    className="mt-2.5"
                    disabled={submitting !== null}
                    onClick={() => {
                      void launch(launchError.request).catch(() => {})
                    }}
                  >
                    <RotateCw />
                    Try again
                  </Button>
                </div>
              </li>
            ) : null}

            {run && runError && !isTerminalStage(run.status) ? (
              <li>
                <Notice tone="warning" icon={<CircleAlert />}>
                  Live updates were interrupted ({runError.message}). Retrying automatically — the run keeps executing on the
                  server.
                </Notice>
              </li>
            ) : null}
          </ol>

          <div className="mt-5 border-t border-border pt-4">
            <CommandComposer
              variant="compact"
              onSubmit={handleSubmit}
              submitLabel={submitting ? 'Starting…' : 'Send'}
              busy={submitting !== null}
            />
            <p className="mt-2 px-1 text-[11px] leading-relaxed text-muted-foreground">
              {runId ? (
                <>
                  Saved to Execution History.{' '}
                  <Link href="/history" className="text-accent underline-offset-4 hover:underline">
                    View all runs
                  </Link>
                </>
              ) : (
                'Every instruction is saved with its plan, agent logs, verification evidence and files.'
              )}
            </p>
          </div>
        </Panel>

        <div className="space-y-5 xl:col-span-7">
          {run ? (
            <>
              <LiveAgentNetwork run={run} />

              <MissionControl run={run} />

              <ResearchSources run={run} />

              <OrchestratorPasses run={run} />

              <PlanSteps run={run} />

              <div className="grid gap-5 lg:grid-cols-2">
                <AgentAssignment run={run} />
                <MissionTimeline run={run} />
              </div>

              <ResultsPanel run={run} />
            </>
          ) : runId && runError ? (
            <Panel className="p-5 sm:p-6">
              <p className="flex items-center gap-2 text-sm font-medium text-destructive">
                <CircleAlert aria-hidden="true" className="size-4" />
                This run could not be loaded
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{runError.message}</p>
              <Button
                variant="glass"
                size="sm"
                className="mt-3"
                onClick={() => {
                  void refresh()
                }}
              >
                <RotateCw />
                Try again
              </Button>
            </Panel>
          ) : runId ? (
            <Panel className="flex items-center gap-3 p-5 text-sm text-muted-foreground sm:p-6">
              <LoaderCircle aria-hidden="true" className="size-4 animate-spin text-accent" />
              Loading the saved run and its deliverables…
            </Panel>
          ) : (
            <>
              <LiveAgentNetwork run={null} />
              <WorkspaceReady onRunExample={handleRunExample} busy={submitting !== null} />
            </>
          )}
        </div>
      </div>
    </>
  )
}
