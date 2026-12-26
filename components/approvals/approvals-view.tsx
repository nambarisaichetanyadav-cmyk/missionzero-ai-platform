'use client'

import { useState } from 'react'
import {
  CalendarDays,
  Check,
  Database,
  Globe,
  Info,
  Mail,
  Share2,
  ShieldCheck,
  X,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { PageHeader } from '@/components/shell/page-header'
import { useMissionActions, useMissionState } from '@/components/providers/mission-provider'
import { TimeAgo } from '@/components/shared/time-ago'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Segmented } from '@/components/ui/controls'
import { Notice, Panel } from '@/components/ui/panel'
import { agentMap } from '@/lib/demo-data'
import { approvalStatusTone, toneSoft } from '@/lib/tone'
import type { Approval, ApprovalStatus, Tone } from '@/lib/types'
import { cn } from '@/lib/utils'

const CATEGORY_META: Record<Approval['category'], { icon: LucideIcon; label: string; tone: Tone }> = {
  email: { icon: Mail, label: 'Send email', tone: 'accent' },
  file: { icon: Share2, label: 'Share file', tone: 'primary' },
  publish: { icon: Globe, label: 'Publish publicly', tone: 'warning' },
  calendar: { icon: CalendarDays, label: 'Calendar change', tone: 'positive' },
  data: { icon: Database, label: 'Data change', tone: 'danger' },
}

const RISK_TONE: Record<Approval['risk'], Tone> = { low: 'positive', medium: 'warning', high: 'danger' }

type Tab = 'pending' | 'history'

export function ApprovalsView() {
  const approvals = useMissionState((state) => state.approvals)
  const { resolveApproval } = useMissionActions()
  const [tab, setTab] = useState<Tab>('pending')
  const [lastDecision, setLastDecision] = useState<{ title: string; decision: ApprovalStatus } | null>(null)

  const pending = approvals.filter((approval) => approval.status === 'pending')
  const history = approvals
    .filter((approval) => approval.status !== 'pending')
    .sort((a, b) => (b.resolvedAt ?? '').localeCompare(a.resolvedAt ?? ''))
  const visible = tab === 'pending' ? pending : history

  function decide(approval: Approval, decision: 'approved' | 'rejected') {
    resolveApproval(approval.id, decision)
    setLastDecision({ title: approval.title, decision })
  }

  return (
    <>
      <PageHeader
        eyebrow="Approval Centre"
        title="Nothing leaves your workspace without you."
        description="Whenever an agent is about to send, share, publish or schedule something, it stops here first. Each request spells out exactly what will happen before you decide."
        actions={
          <Badge tone={pending.length > 0 ? 'warning' : 'positive'} dot pulse={pending.length > 0}>
            {pending.length > 0 ? `${pending.length} waiting` : 'All clear'}
          </Badge>
        }
      />

      <Notice tone="warning" icon={<Info />} className="mb-5">
        Demo mode: approving or rejecting only records your decision in this browser. No email is sent, no file is
        shared, nothing is published or scheduled.
      </Notice>

      {lastDecision ? (
        <div
          role="status"
          className={cn(
            'mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm animate-in fade-in slide-in-from-top-1 duration-300',
            lastDecision.decision === 'approved'
              ? 'border-positive/30 bg-positive/8 text-positive'
              : 'border-destructive/30 bg-destructive/8 text-destructive',
          )}
        >
          <span className="flex items-center gap-2">
            {lastDecision.decision === 'approved' ? <Check className="size-4" /> : <X className="size-4" />}
            “{lastDecision.title}” recorded as {lastDecision.decision}. Nothing was executed in demo mode.
          </span>
          <button
            type="button"
            onClick={() => setLastDecision(null)}
            className="cursor-pointer text-xs underline underline-offset-4 opacity-80 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      <div className="pb-5">
        <Segmented<Tab>
          ariaLabel="Filter approvals"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'pending', label: 'Waiting for you', count: pending.length },
            { value: 'history', label: 'Decision history', count: history.length },
          ]}
        />
      </div>

      {visible.length === 0 ? (
        <Panel className="flex flex-col items-center gap-3 p-10 text-center">
          <span className="inline-flex size-11 items-center justify-center rounded-2xl border border-positive/30 bg-positive/10 text-positive">
            <ShieldCheck className="size-5" />
          </span>
          <p className="text-sm font-medium">
            {tab === 'pending' ? 'Nothing is waiting for your approval.' : 'No decisions have been recorded yet.'}
          </p>
          <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
            {tab === 'pending'
              ? 'Agents will raise a request here the moment a mission wants to send, share or publish something.'
              : 'Approve or reject a pending request and it will move into this history.'}
          </p>
        </Panel>
      ) : tab === 'pending' ? (
        <ul className="space-y-4">
          {pending.map((approval, index) => {
            const meta = CATEGORY_META[approval.category]
            const Icon = meta.icon
            return (
              <li key={approval.id} className="animate-rise" style={{ animationDelay: `${index * 30}ms` }}>
                <Panel className="overflow-hidden">
                  <div className="space-y-5 p-5 sm:p-6">
                    <div className="flex items-start gap-4">
                      <span
                        aria-hidden="true"
                        className={cn(
                          'inline-flex size-11 shrink-0 items-center justify-center rounded-xl border',
                          toneSoft[meta.tone],
                        )}
                      >
                        <Icon className="size-5" />
                      </span>
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone={meta.tone}>{meta.label}</Badge>
                          <Badge tone={RISK_TONE[approval.risk]} dot>
                            {approval.risk} risk
                          </Badge>
                        </div>
                        <h2 className="text-lg leading-snug font-medium tracking-tight text-balance sm:text-xl">
                          {approval.title}
                        </h2>
                        <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
                          <span>Requested by {agentMap[approval.agentId].name}</span>
                          <span aria-hidden="true">·</span>
                          <span>for “{approval.relatedTask}”</span>
                          <span aria-hidden="true">·</span>
                          <TimeAgo iso={approval.requestedAt} />
                        </p>
                      </div>
                    </div>

                    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
                      <div className="space-y-3">
                        <p className="font-mono text-[10px] tracking-[0.2em] text-muted-foreground uppercase">
                          What will happen
                        </p>
                        <p className="text-sm leading-relaxed text-foreground/90">{approval.whatHappens}</p>
                        <ul className="space-y-1.5">
                          {approval.details.map((detail) => (
                            <li key={detail} className="flex items-start gap-2.5 text-[13px] leading-relaxed text-muted-foreground">
                              <span aria-hidden="true" className="mt-[7px] size-1 shrink-0 rounded-full bg-accent" />
                              {detail}
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="space-y-2.5">
                        <div className="rounded-xl border border-positive/25 bg-positive/7 px-3.5 py-3">
                          <p className="font-mono text-[10px] tracking-[0.16em] text-positive uppercase">If you approve</p>
                          <p className="mt-1 text-[13px] leading-relaxed text-foreground/85">{approval.ifApproved}</p>
                        </div>
                        <div className="rounded-xl border border-border bg-background/35 px-3.5 py-3">
                          <p className="font-mono text-[10px] tracking-[0.16em] text-muted-foreground uppercase">If you reject</p>
                          <p className="mt-1 text-[13px] leading-relaxed text-foreground/85">{approval.ifRejected}</p>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                      <p className="text-[11px] leading-relaxed text-muted-foreground">
                        Recording a decision here does not execute anything in this demo.
                      </p>
                      <div className="flex items-center gap-2">
                        <Button variant="danger" onClick={() => decide(approval, 'rejected')}>
                          <X />
                          Reject
                        </Button>
                        <Button onClick={() => decide(approval, 'approved')}>
                          <Check />
                          Approve
                        </Button>
                      </div>
                    </div>
                  </div>
                </Panel>
              </li>
            )
          })}
        </ul>
      ) : (
        <ul className="space-y-3">
          {history.map((approval) => {
            const meta = CATEGORY_META[approval.category]
            const Icon = meta.icon
            return (
              <li key={approval.id}>
                <Panel className="p-5">
                  <div className="flex items-start gap-4">
                    <span
                      aria-hidden="true"
                      className={cn(
                        'inline-flex size-10 shrink-0 items-center justify-center rounded-xl border',
                        toneSoft[meta.tone],
                      )}
                    >
                      <Icon className="size-4.5" />
                    </span>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={approvalStatusTone[approval.status]} dot>
                          {approval.status}
                        </Badge>
                        <span className="text-xs text-muted-foreground">
                          {agentMap[approval.agentId].name} · resolved <TimeAgo iso={approval.resolvedAt ?? approval.requestedAt} />
                        </span>
                      </div>
                      <h2 className="text-[15px] leading-snug font-medium tracking-tight text-balance sm:text-base">
                        {approval.title}
                      </h2>
                      <p className="text-[13px] leading-relaxed text-muted-foreground">
                        {approval.outcome ?? `${approval.status === 'approved' ? approval.ifApproved : approval.ifRejected}`}
                      </p>
                    </div>
                  </div>
                </Panel>
              </li>
            )
          })}
        </ul>
      )}

      <p className="pt-5 text-xs leading-relaxed text-muted-foreground">
        Approval requests from missions appear here automatically — including ones raised while you watch the run.
      </p>
    </>
  )
}
