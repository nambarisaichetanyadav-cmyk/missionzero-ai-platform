'use client'

import Link from 'next/link'
import { memo, useEffect, useState } from 'react'
import { Layers, LoaderCircle, Target, Trash2, X } from 'lucide-react'
import { AgentGlyph } from '@/components/shared/brand'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { agentMap } from '@/lib/demo-data'
import { formatDue } from '@/lib/format'
import { PRIORITY_LABELS } from '@/lib/selectors'
import { priorityTone } from '@/lib/tone'
import type { Task } from '@/lib/types'
import { cn } from '@/lib/utils'

export const TaskCard = memo(function TaskCard({
  task,
  onOpen,
  onDelete,
  onDragStart,
  onDragEnd,
  dragging,
}: {
  task: Task
  onOpen: (id: string) => void
  onDelete?: (id: string) => Promise<boolean>
  onDragStart: (id: string) => void
  onDragEnd: () => void
  dragging: boolean
}) {
  const due = formatDue(task.due)
  const doneSubtasks = task.subtasks.filter((subtask) => subtask.done).length
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    if (!confirmingDelete || deleting) return
    const timer = window.setTimeout(() => setConfirmingDelete(false), 4000)
    return () => window.clearTimeout(timer)
  }, [confirmingDelete, deleting])

  async function handleConfirmDelete(event: React.MouseEvent) {
    event.stopPropagation()
    if (!onDelete || deleting) return
    setDeleting(true)
    const ok = await onDelete(task.id)
    if (!ok) {
      setDeleting(false)
      setConfirmingDelete(false)
    }
  }

  return (
    <article
      draggable={!deleting}
      onDragStart={(event) => {
        event.dataTransfer.setData('text/plain', task.id)
        event.dataTransfer.effectAllowed = 'move'
        onDragStart(task.id)
      }}
      onDragEnd={onDragEnd}
      onClick={() => onOpen(task.id)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onOpen(task.id)
        }
      }}
      role="button"
      tabIndex={0}
      aria-label={`Open task: ${task.title}`}
      className={cn(
        'group cursor-grab rounded-xl border border-border bg-card/85 p-3.5 shadow-[inset_0_1px_0_0_oklch(1_0_0/5%)] transition-all duration-200 outline-none hover:-translate-y-0.5 hover:border-white/20 hover:bg-elevated/70 focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing',
        dragging && 'opacity-40',
        deleting && 'pointer-events-none opacity-55',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <Badge tone={priorityTone[task.priority]} dot>
          {PRIORITY_LABELS[task.priority]}
        </Badge>
        <div className="flex items-center gap-1.5">
          <span
            className={cn(
              'inline-flex items-center gap-1 font-mono text-[10px] tracking-[0.06em] whitespace-nowrap uppercase',
              due.overdue ? 'text-destructive' : due.urgent ? 'text-warning' : 'text-muted-foreground',
            )}
          >
            {due.label}
          </span>
          {onDelete ? (
            confirmingDelete ? (
              <div
                className="inline-flex items-center gap-1"
                onClick={(event) => event.stopPropagation()}
                onKeyDown={(event) => event.stopPropagation()}
              >
                <button
                  type="button"
                  disabled={deleting}
                  onClick={(event) => void handleConfirmDelete(event)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-destructive/50 bg-destructive/15 px-1.5 py-0.5 font-mono text-[9.5px] tracking-[0.04em] text-destructive uppercase transition-colors hover:bg-destructive/25 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-60"
                  aria-label={`Confirm delete task: ${task.title}`}
                >
                  {deleting ? <LoaderCircle aria-hidden="true" className="size-2.5 animate-spin" /> : null}
                  {deleting ? '…' : 'Delete'}
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={(event) => {
                    event.stopPropagation()
                    setConfirmingDelete(false)
                  }}
                  className="inline-flex size-5 cursor-pointer items-center justify-center rounded-md border border-border bg-background/60 text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  aria-label={`Cancel deleting task: ${task.title}`}
                >
                  <X aria-hidden="true" className="size-2.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation()
                  setConfirmingDelete(true)
                }}
                onKeyDown={(event) => event.stopPropagation()}
                className="inline-flex size-6 cursor-pointer items-center justify-center rounded-md text-muted-foreground/70 transition-colors hover:bg-destructive/15 hover:text-destructive focus-visible:text-destructive focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:opacity-60 sm:group-hover:opacity-100"
                title="Delete task"
                aria-label={`Delete task: ${task.title}`}
              >
                <Trash2 aria-hidden="true" className="size-3.5" />
              </button>
            )
          ) : null}
        </div>
      </div>

      <p className="mt-2.5 text-sm leading-snug font-medium text-foreground/95">{task.title}</p>

      {task.status === 'executing' ? (
        <div className="mt-3 flex items-center gap-2.5">
          <Progress value={task.progress} className="h-1" label={`${task.title} progress`} />
          <span className="nums w-8 shrink-0 text-right font-mono text-[10px] text-muted-foreground">{task.progress}%</span>
        </div>
      ) : null}

      {task.status === 'completed' && task.outcome ? (
        <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-muted-foreground">{task.outcome}</p>
      ) : null}

      {task.status === 'failed' && task.outcome ? (
        <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-destructive/85">{task.outcome}</p>
      ) : null}

      <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-border/70 pt-3">
        <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
          <AgentGlyph agentId={task.agentId} size="sm" />
          <span className="truncate">{agentMap[task.agentId].shortName}</span>
        </span>
        <div className="flex shrink-0 items-center gap-2">
          {task.status === 'pending' || task.status === 'failed' ? (
            <Link
              href={`/focus?goal=${encodeURIComponent(task.title)}&taskId=${encodeURIComponent(task.id)}`}
              onClick={(event) => event.stopPropagation()}
              onKeyDown={(event) => event.stopPropagation()}
              className="inline-flex items-center gap-1 rounded-md border border-positive/30 bg-positive/10 px-1.5 py-0.5 font-mono text-[9.5px] tracking-[0.06em] text-positive uppercase transition-colors hover:bg-positive/20"
              aria-label={`Rescue task in Focus Mode: ${task.title}`}
            >
              <Target aria-hidden="true" className="size-2.5" />
              Rescue
            </Link>
          ) : null}
          <span className="flex shrink-0 items-center gap-1 font-mono text-[10px] text-muted-foreground">
            <Layers aria-hidden="true" className="size-3" />
            <span className="nums">
              {doneSubtasks}/{task.subtasks.length}
            </span>
          </span>
        </div>
      </div>
    </article>
  )
})
