'use client'

import { useAuth } from '@clerk/nextjs'
import { useState } from 'react'
import useSWR from 'swr'
import {
  CalendarDays,
  Check,
  Database,
  Globe,
  LoaderCircle,
  Mail,
  Plus,
  Share2,
  ShieldCheck,
  X,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { PageHeader } from '@/components/shell/page-header'
import { TimeAgo } from '@/components/shared/time-ago'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Segmented } from '@/components/ui/controls'
import { Notice, Panel } from '@/components/ui/panel'
import { ApiError, apiGet } from '@/lib/api-client'
import { agentMap } from '@/lib/demo-data'
import { approvalStatusTone, toneSoft } from '@/lib/tone'
import type { Approval, ApprovalStatus, Tone } from '@/lib/types'
import { cn } from '@/lib/utils'

interface ApprovalsResponse {
  ok: true
  approvals: Approval[]
}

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
  const { userId, isLoaded } = useAuth()
  const [tab, setTab] = useState<Tab>('pending')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [lastDecision, setLastDecision] = useState<{ title: string; decision: ApprovalStatus } | null>(null)
  const [showCreate, setShowCreate] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [newCategory, setNewCategory] = useState<Approval['category']>('file')
  const [newRisk, setNewRisk] = useState<Approval['risk']>('medium')
  const [newWhatHappens, setNewWhatHappens] = useState('')
  const [creating, setCreating] = useState(false)

  const approvalsKey = isLoaded && userId ? (['/api/approvals', userId] as const) : null
  const { data, error, isLoading, mutate } = useSWR<ApprovalsResponse>(
    approvalsKey,
    ([url]: readonly [string, string]) => apiGet<ApprovalsResponse>(url),
    {
      revalidateOnFocus: true,
      shouldRetryOnError: (err) => !(err instanceof ApiError) || (err.status !== 401 && err.status !== 403),
    },
  )

  const approvals = data?.approvals ?? []
  const pending = approvals.filter((approval) => approval.status === 'pending')
  const history = approvals
    .filter((approval) => approval.status !== 'pending')
    .sort((a, b) => (b.resolvedAt ?? '').localeCompare(a.resolvedAt ?? ''))
  const visible = tab === 'pending' ? pending : history

  async function decide(approval: Approval, decision: 'approved' | 'rejected') {
    setBusyId(approval.id)
    setErrorMsg(null)
    try {
      const res = await fetch(`/api/approvals/${approval.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision }),
      })
      const payload = (await res.json().catch(() => null)) as { ok?: boolean; approval?: Approval; message?: string } | null
      if (!res.ok || !payload?.ok || !payload.approval) {
        throw new Error(payload?.message || `Could not save decision (HTTP ${res.status}).`)
      }
      setLastDecision({ title: approval.title, decision })
      await mutate()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save decision.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleCreate(event: React.FormEvent) {
    event.preventDefault()
    if (newTitle.trim().length < 4 || newWhatHappens.trim().length < 6) return
    setCreating(true)
    setErrorMsg(null)
    try {
      const res = await fetch('/api/approvals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: newTitle.trim(),
          category: newCategory,
          risk: newRisk,
          agentId: 'verification',
          relatedTask: 'Manual approval gate',
          whatHappens: newWhatHappens.trim(),
        }),
      })
      const payload = (await res.json().catch(() => null)) as { ok?: boolean; message?: string } | null
      if (!res.ok || !payload?.ok) {
        throw new Error(payload?.message || `Could not create approval (HTTP ${res.status}).`)
      }
      setNewTitle('')
      setNewWhatHappens('')
      setShowCreate(false)
      setTab('pending')
      await mutate()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not create approval request.')
    } finally {
      setCreating(false)
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Approval Centre"
        title="Nothing leaves your workspace without you."
        description="Persistent human-in-the-loop approval gates stored privately in Neon Postgres. Approve or reject consequential actions with a permanent decision history."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="glass" size="sm" onClick={() => setShowCreate((open) => !open)}>
              <Plus />
              {showCreate ? 'Cancel' : 'New approval gate'}
            </Button>
            <Badge tone={pending.length > 0 ? 'warning' : 'positive'} dot pulse={pending.length > 0}>
              {pending.length > 0 ? `${pending.length} waiting` : 'All clear'}
            </Badge>
          </div>
        }
      />

      {showCreate ? (
        <Panel className="mb-5 p-5 sm:p-6">
          <form onSubmit={handleCreate} className="space-y-3.5">
            <p className="text-sm font-semibold text-white">Create a persistent approval gate</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="text"
                required
                minLength={4}
                maxLength={160}
                value={newTitle}
                onChange={(event) => setNewTitle(event.target.value)}
                placeholder="e.g. Share Healthcare AI PPTX with professor"
                className="h-9.5 rounded-lg border border-white/12 bg-[#09090c] px-3 text-xs text-white placeholder:text-zinc-500 outline-none focus:border-white/30"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={newCategory}
                  onChange={(event) => setNewCategory(event.target.value as Approval['category'])}
                  className="h-9.5 rounded-lg border border-white/12 bg-[#09090c] px-3 text-xs text-white outline-none focus:border-white/30"
                >
                  <option value="file">Share file</option>
                  <option value="email">Send email</option>
                  <option value="publish">Publish publicly</option>
                  <option value="calendar">Calendar change</option>
                  <option value="data">Data change</option>
                </select>
                <select
                  value={newRisk}
                  onChange={(event) => setNewRisk(event.target.value as Approval['risk'])}
                  className="h-9.5 rounded-lg border border-white/12 bg-[#09090c] px-3 text-xs text-white outline-none focus:border-white/30"
                >
                  <option value="low">Low risk</option>
                  <option value="medium">Medium risk</option>
                  <option value="high">High risk</option>
                </select>
              </div>
            </div>
            <textarea
              required
              minLength={6}
              maxLength={500}
              rows={2}
              value={newWhatHappens}
              onChange={(event) => setNewWhatHappens(event.target.value)}
              placeholder="Describe exactly what happens if you approve this action…"
              className="w-full rounded-lg border border-white/12 bg-[#09090c] px-3 py-2 text-xs text-white placeholder:text-zinc-500 outline-none focus:border-white/30"
            />
            <div className="flex justify-end">
              <Button type="submit" size="sm" disabled={creating}>
                {creating ? <LoaderCircle className="animate-spin" /> : <Plus />}
                Save pending approval
              </Button>
            </div>
          </form>
        </Panel>
      ) : null}

      {errorMsg || error ? (
        <div className="mb-4">
          <Notice tone="warning">{errorMsg || error?.message}</Notice>
        </div>
      ) : null}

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
            “{lastDecision.title}” saved to Neon Postgres as {lastDecision.decision}.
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

      {isLoading && approvals.length === 0 ? (
        <Panel className="flex items-center justify-center gap-2 p-10 text-sm text-muted-foreground">
          <LoaderCircle className="size-4 animate-spin text-accent" />
          Loading approvals…
        </Panel>
      ) : visible.length === 0 ? (
        <Panel className="flex flex-col items-center gap-3 p-10 text-center">
          <span className="inline-flex size-11 items-center justify-center rounded-2xl border border-positive/30 bg-positive/10 text-positive">
            <ShieldCheck className="size-5" />
          </span>
          <p className="text-sm font-medium">
            {tab === 'pending' ? 'Nothing is waiting for your approval.' : 'No decisions have been recorded yet.'}
          </p>
          <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
            {tab === 'pending'
              ? 'Real approval gates created here or by consequential mission steps stay saved privately until you approve or reject them.'
              : 'Approve or reject a pending request and it will be permanently recorded in this history.'}
          </p>
        </Panel>
      ) : tab === 'pending' ? (
        <ul className="space-y-4">
          {pending.map((approval, index) => {
            const meta = CATEGORY_META[approval.category]
            const Icon = meta.icon
            const busy = busyId === approval.id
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
                        {approval.details.length > 0 ? (
                          <ul className="space-y-1.5">
                            {approval.details.map((detail) => (
                              <li key={detail} className="flex items-start gap-2.5 text-[13px] leading-relaxed text-muted-foreground">
                                <span aria-hidden="true" className="mt-[7px] size-1 shrink-0 rounded-full bg-accent" />
                                {detail}
                              </li>
                            ))}
                          </ul>
                        ) : null}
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
                        Decisions persist in Neon Postgres under your private Clerk account.
                      </p>
                      <div className="flex items-center gap-2">
                        <Button variant="danger" disabled={busy} onClick={() => void decide(approval, 'rejected')}>
                          <X />
                          Reject
                        </Button>
                        <Button disabled={busy} onClick={() => void decide(approval, 'approved')}>
                          {busy ? <LoaderCircle className="animate-spin" /> : <Check />}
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
                        {approval.outcome ?? (approval.status === 'approved' ? approval.ifApproved : approval.ifRejected)}
                      </p>
                    </div>
                  </div>
                </Panel>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
