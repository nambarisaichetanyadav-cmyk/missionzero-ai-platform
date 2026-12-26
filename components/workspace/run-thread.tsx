'use client'

import Link from 'next/link'
import { ArrowUpRight, CircleAlert, CircleCheck, LoaderCircle, RotateCw } from 'lucide-react'
import { BrandMark } from '@/components/shared/brand'
import { TimeAgo } from '@/components/shared/time-ago'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { RUN_STAGE_LABEL, RUN_STAGE_TONE } from '@/lib/agents/labels'
import { isTerminalStage, type MissionRunRecord } from '@/lib/agents/types'
import { formatClock } from '@/lib/format'

function activityLine(run: MissionRunRecord): string {
  const running = run.plan?.steps.find((step) => step.status === 'running')
  switch (run.status) {
    case 'received':
      return 'Task received and saved. Waiting for the Orchestrator to start planning.'
    case 'planning':
      return 'The Orchestrator is planning the mission: requirements, research focus and deliverables.'
    case 'research':
      return running
        ? `The Research Agent is searching the live web with Tavily: ${run.plan?.researchFocus.slice(0, 2).join('; ') || running.title}.`
        : 'The Research Agent is searching the live web with Tavily and reading the pages it retrieved.'
    case 'creation':
      return running ? `The Creation Agent is working on ${running.title.replace(/^Create /i, '')}.` : 'The Creation Agent is generating the deliverables.'
    case 'verification':
      return 'The Verification Agent is inspecting the generated files from their actual bytes.'
    case 'revising':
      return running ? `${running.title} — the Creation Agent is applying the Verification Agent’s fixes.` : 'The Creation Agent is revising deliverables after verification feedback.'
    case 'completed':
      return 'Every deliverable was generated, inspected and passed verification.'
    case 'failed':
      return 'The run stopped before its deliverables could be verified.'
  }
}

export function RunThread({
  run,
  onRetry,
  retrying,
}: {
  run: MissionRunRecord
  onRetry: () => void
  retrying: boolean
}) {
  const active = !isTerminalStage(run.status)
  const failedVerification = run.status === 'failed' && run.error?.code === 'verification_failed'
  const failedResearch = run.status === 'failed' && (run.error?.code ?? '').startsWith('research_')
  const fileCount = run.files.length
  const rounds = run.verificationHistory.length

  return (
    <>
      <li className="flex flex-col items-end gap-1.5">
        <div className="max-w-[92%] rounded-2xl rounded-br-md border border-primary/25 bg-primary/12 px-4 py-3 text-sm leading-relaxed text-foreground/95">
          {run.prompt}
        </div>
        <span className="flex items-center gap-1.5 font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
          You · <TimeAgo iso={run.createdAt} />
        </span>
      </li>

      <li className="flex gap-3">
        <BrandMark className="mt-0.5 size-7 shrink-0 text-foreground" />
        <div className="min-w-0 flex-1 space-y-3">
          <div className="rounded-2xl rounded-tl-md border border-border bg-elevated/40 px-4 py-3.5">
            <div className="flex flex-wrap items-center gap-2 pb-2">
              <span className="text-xs font-medium">MissionZero</span>
              <span className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
                {run.model || 'Gemini + Sarvam'}
              </span>
              <Badge tone={RUN_STAGE_TONE[run.status]} dot pulse={active} className="ml-auto">
                {RUN_STAGE_LABEL[run.status]}
              </Badge>
            </div>

            <p className="text-sm leading-relaxed">
              <span className="font-medium">{run.title || 'Planning the mission'}</span>
              {run.summary ? <span className="text-muted-foreground"> {run.summary}</span> : null}
            </p>

            <p className="mt-2 flex items-start gap-2 text-sm leading-relaxed text-foreground/85" role="status" aria-live="polite">
              {active ? (
                <LoaderCircle aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 animate-spin text-accent" />
              ) : run.status === 'completed' ? (
                <CircleCheck aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-positive" />
              ) : (
                <CircleAlert aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-destructive" />
              )}
              <span>{activityLine(run)}</span>
            </p>

            {run.plan ? (
              <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
                <li className="font-mono text-[10px] tracking-[0.12em] text-muted-foreground/90 uppercase">
                  {run.plan.steps.length} steps
                </li>
                <li className="font-mono text-[10px] tracking-[0.12em] text-muted-foreground/90 uppercase">
                  {run.plan.deliverables.length} deliverable{run.plan.deliverables.length === 1 ? '' : 's'}
                </li>
                <li className="font-mono text-[10px] tracking-[0.12em] text-muted-foreground/90 uppercase">
                  {run.plan.requirements.length} requirements
                </li>
                <li className="font-mono text-[10px] tracking-[0.12em] text-muted-foreground/90 uppercase">
                  {rounds || 0} verification pass{rounds === 1 ? '' : 'es'}
                </li>
              </ul>
            ) : null}
          </div>

          {run.status === 'completed' ? (
            <div className="rounded-2xl rounded-tl-md border border-positive/25 bg-positive/8 px-4 py-3.5">
              <p className="flex items-center gap-2 text-sm font-medium text-positive">
                <CircleCheck aria-hidden="true" className="size-4" />
                Mission complete — verified
              </p>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                Finished in {formatClock(run.durationMs ?? 0)} of real execution with{' '}
                {(run.creation?.attempts ?? 1) === 1 ? 'one creation pass' : `${run.creation?.attempts} creation rounds`} and{' '}
                {rounds} verification {rounds === 1 ? 'pass' : 'passes'}. {fileCount} verified{' '}
                {fileCount === 1 ? 'file was' : 'files were'} saved to your File Vault.
              </p>
              {run.verification?.summary ? (
                <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                  Verification Agent: {run.verification.summary}
                </p>
              ) : null}
              <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5">
                <Link
                  href="/vault"
                  className="inline-flex items-center gap-1 text-xs font-medium text-accent underline-offset-4 hover:underline"
                >
                  Open File Vault
                  <ArrowUpRight className="size-3" />
                </Link>
                <Link
                  href="/history"
                  className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                >
                  Execution history
                  <ArrowUpRight className="size-3" />
                </Link>
              </div>
            </div>
          ) : null}

          {run.status === 'failed' ? (
            <div
              role="alert"
              className="rounded-2xl rounded-tl-md border border-destructive/25 bg-destructive/8 px-4 py-3.5"
            >
              <p className="flex items-center gap-2 text-sm font-medium text-destructive">
                <CircleAlert aria-hidden="true" className="size-4" />
                {failedVerification
                  ? 'Deliverables failed verification'
                  : failedResearch
                    ? 'Web research failed'
                    : 'Run failed'}
              </p>
              <p className="mt-1 text-sm leading-relaxed text-foreground/90">
                {run.error?.message ?? 'The run stopped before finishing.'}
              </p>
              {failedVerification && run.verification && run.verification.issues.length > 0 ? (
                <ul className="mt-2 list-disc space-y-1 pl-4 text-xs leading-relaxed text-muted-foreground">
                  {run.verification.issues.slice(0, 3).map((issue, index) => (
                    <li key={`${issue.file}-${index}`}>
                      <span className="text-foreground/85">{issue.file}:</span> {issue.issue}
                    </li>
                  ))}
                </ul>
              ) : null}
              {fileCount > 0 ? (
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                  {fileCount} draft {fileCount === 1 ? 'file was' : 'files were'} kept in the File Vault, marked unverified.
                </p>
              ) : null}
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <Button variant="glass" size="sm" disabled={retrying} onClick={onRetry}>
                  <RotateCw />
                  {retrying ? 'Starting…' : 'Run again'}
                </Button>
                <Link
                  href="/history"
                  className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                >
                  Execution history
                  <ArrowUpRight className="size-3" />
                </Link>
              </div>
            </div>
          ) : null}
        </div>
      </li>
    </>
  )
}
