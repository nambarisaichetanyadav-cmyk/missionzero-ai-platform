'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ArrowUpRight, Check, Info, LoaderCircle, Trash2 } from 'lucide-react'
import { AgentChip } from '@/components/shared/brand'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Notice } from '@/components/ui/panel'
import { Sheet } from '@/components/ui/overlay'
import { Progress } from '@/components/ui/progress'
import { formatDateTime, formatDue } from '@/lib/format'
import { PRIORITY_LABELS, TASK_STATUS_LABELS } from '@/lib/selectors'
import { priorityTone, taskStatusTone } from '@/lib/tone'
import type { Task, TaskStatus } from '@/lib/types'
import { cn } from '@/lib/utils'

const STATUS_ORDER: TaskStatus[] = ['pending', 'executing', 'completed', 'failed']

const SOURCE_LABEL: Record<Task['source'], string> = {
  'demo-seed': 'Sample task',
  'demo-mission': 'Mission run',
  user: 'Added by you',
}

export function TaskDrawer({
  task,
  open,
  onClose,
  onMove,
  onToggleSubtask,
  onDelete,
  liveMissionId,
}: {
  task: Task | null
  open: boolean
  onClose: () => void
  onMove: (id: string, status: TaskStatus) => void
  onToggleSubtask: (taskId: string, subtaskId: string) => void
  onDelete: (id: string) => Promise<boolean>
  liveMissionId: string | null
}) {
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    setConfirmingDelete(false)
    setDeleting(false)
  }, [task?.id, open])

  if (!task) return null

  const due = formatDue(task.due)
  const missionDriven = liveMissionId !== null && task.missionId === liveMissionId
  const doneSubtasks = task.subtasks.filter((subtask) => subtask.done).length

  async function handleConfirmDelete() {
    if (!task || deleting) return
    setDeleting(true)
    const ok = await onDelete(task.id)
    setDeleting(false)
    if (ok) {
      setConfirmingDelete(false)
      onClose()
    } else {
      setConfirmingDelete(false)
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      eyebrow="Task detail"
      title={task.title}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          {confirmingDelete ? (
            <div className="flex items-center gap-2">
              <Button
                variant="danger"
                size="sm"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
              >
                {deleting ? <LoaderCircle className="animate-spin" /> : <Trash2 />}
                {deleting ? 'Deleting…' : 'Confirm delete'}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={deleting}
                onClick={() => setConfirmingDelete(false)}
              >
                Cancel
              </Button>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setConfirmingDelete(true)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-destructive/30 bg-destructive/10 px-3 py-1.5 text-xs font-medium text-destructive transition-colors hover:bg-destructive/20 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <Trash2 aria-hidden="true" className="size-3.5" />
                Delete task
              </button>
              <span className="hidden font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase sm:inline">
                {SOURCE_LABEL[task.source]}
              </span>
            </div>
          )}
          <Button variant="glass" size="sm" onClick={onClose} disabled={deleting}>
            Close
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={taskStatusTone[task.status]} dot pulse={task.status === 'executing'}>
            {TASK_STATUS_LABELS[task.status]}
          </Badge>
          <Badge tone={priorityTone[task.priority]}>{PRIORITY_LABELS[task.priority]} priority</Badge>
          {missionDriven ? <Badge tone="accent">Driven by live mission</Badge> : null}
        </div>

        <p className="text-sm leading-relaxed text-muted-foreground">{task.summary}</p>

        {task.status === 'executing' ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
              <span>Progress</span>
              <span className="nums text-foreground/80">{task.progress}%</span>
            </div>
            <Progress value={task.progress} label={`${task.title} progress`} />
          </div>
        ) : null}

        {missionDriven ? (
          <Notice icon={<Info />}>
            This task is being advanced by the mission running in your workspace.{' '}
            <Link href="/workspace" className="font-medium text-accent underline-offset-4 hover:underline">
              Pause it there
            </Link>{' '}
            to take over manually.
          </Notice>
        ) : null}

        <section aria-labelledby="move-task-heading" className="space-y-2.5">
          <h3 id="move-task-heading" className="font-mono text-[10px] tracking-[0.2em] text-muted-foreground uppercase">
            Move to
          </h3>
          <div role="group" aria-labelledby="move-task-heading" className="grid grid-cols-2 gap-2">
            {STATUS_ORDER.map((status) => {
              const active = task.status === status
              return (
                <button
                  key={status}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onMove(task.id, status)}
                  className={cn(
                    'h-9 cursor-pointer rounded-full border text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    active
                      ? 'border-primary/50 bg-primary/15 text-foreground'
                      : 'border-border bg-background/40 text-muted-foreground hover:border-white/20 hover:text-foreground',
                  )}
                >
                  {TASK_STATUS_LABELS[status]}
                </button>
              )
            })}
          </div>
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            {task.source === 'user'
              ? 'Changes are saved privately to your account.'
              : 'Status changes are local to this run.'}
          </p>
        </section>

        <dl className="grid gap-4 rounded-xl border border-border bg-background/35 p-4 sm:grid-cols-2">
          <div className="space-y-1">
            <dt className="font-mono text-[10px] tracking-[0.16em] text-muted-foreground uppercase">Agent</dt>
            <dd>
              <AgentChip agentId={task.agentId} size="md" />
            </dd>
          </div>
          <div className="space-y-1">
            <dt className="font-mono text-[10px] tracking-[0.16em] text-muted-foreground uppercase">Deadline</dt>
            <dd
              className={cn(
                'text-sm',
                due.overdue ? 'text-destructive' : due.urgent ? 'text-warning' : 'text-foreground/90',
              )}
            >
              {due.label}
            </dd>
          </div>
          <div className="space-y-1">
            <dt className="font-mono text-[10px] tracking-[0.16em] text-muted-foreground uppercase">Created</dt>
            <dd className="nums text-sm text-foreground/90">{formatDateTime(task.createdAt)}</dd>
          </div>
          <div className="space-y-1">
            <dt className="font-mono text-[10px] tracking-[0.16em] text-muted-foreground uppercase">Subtasks</dt>
            <dd className="nums text-sm text-foreground/90">
              {doneSubtasks} of {task.subtasks.length} done
            </dd>
          </div>
        </dl>

        {task.subtasks.length > 0 ? (
          <section aria-labelledby="subtasks-heading" className="space-y-2.5">
            <h3 id="subtasks-heading" className="font-mono text-[10px] tracking-[0.2em] text-muted-foreground uppercase">
              Steps
            </h3>
            <ul className="space-y-1.5">
              {task.subtasks.map((subtask) => (
                <li key={subtask.id}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={subtask.done}
                    onClick={() => onToggleSubtask(task.id, subtask.id)}
                    className="flex w-full cursor-pointer items-start gap-3 rounded-xl border border-border bg-background/35 px-3.5 py-2.5 text-left transition-colors outline-none hover:border-white/20 focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        'mt-px inline-flex size-4 shrink-0 items-center justify-center rounded-[5px] border transition-colors',
                        subtask.done
                          ? 'border-positive/50 bg-positive/20 text-positive'
                          : 'border-white/20 bg-transparent text-transparent',
                      )}
                    >
                      <Check className="size-3" />
                    </span>
                    <span
                      className={cn(
                        'text-sm leading-snug',
                        subtask.done ? 'text-muted-foreground line-through' : 'text-foreground/90',
                      )}
                    >
                      {subtask.title}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {task.outcome ? (
          <div
            className={cn(
              'rounded-xl border px-4 py-3.5',
              task.status === 'failed'
                ? 'border-destructive/25 bg-destructive/8'
                : task.status === 'completed'
                  ? 'border-positive/25 bg-positive/8'
                  : 'border-border bg-background/35',
            )}
          >
            <p className="font-mono text-[10px] tracking-[0.16em] text-muted-foreground uppercase">
              {task.status === 'failed' ? 'Why it stopped' : 'Outcome'}
            </p>
            <p className="mt-1.5 text-sm leading-relaxed text-foreground/85">{task.outcome}</p>
          </div>
        ) : null}

        {task.approvalId ? (
          <Link
            href="/approvals"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-warning underline-offset-4 hover:underline"
          >
            This task is linked to an approval request
            <ArrowUpRight className="size-3.5" />
          </Link>
        ) : null}
      </div>
    </Sheet>
  )
}
