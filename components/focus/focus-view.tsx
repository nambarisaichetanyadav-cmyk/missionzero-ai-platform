'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowRight, ArrowUpRight, MessageSquareText, Sparkles, Target } from 'lucide-react'
import { FocusSprintCard } from '@/components/dashboard/focus-sprint-card'
import { useMissionState } from '@/components/providers/mission-provider'
import { PageHeader } from '@/components/shell/page-header'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Panel, PanelHeading } from '@/components/ui/panel'
import { formatDue } from '@/lib/format'
import { PRIORITY_LABELS } from '@/lib/selectors'
import { priorityTone } from '@/lib/tone'
import { cn } from '@/lib/utils'

/** Dedicated distraction-free Stop Procrastinating studio uniting Focus Sprints, Task Rescue, and Sarvam AI. */
export function FocusView({ initialGoal, initialTaskId }: { initialGoal: string; initialTaskId: string | null }) {
  const router = useRouter()
  const tasks = useMissionState((state) => state.tasks)
  const pending = tasks.filter((task) => task.status === 'pending' || task.status === 'failed')

  return (
    <>
      <PageHeader
        eyebrow="Stop procrastinating"
        title="Focus Mode & Task Rescue."
        description="Turn avoided tasks into immediate momentum. Start a 5-minute sprint, let Sarvam AI split overwhelming work into 3 tiny steps, or hand the first draft directly to MissionZero's agents."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/chat" className={buttonVariants({ variant: 'glass', size: 'sm' })}>
              <MessageSquareText />
              Voice Coach (/chat)
            </Link>
            <Link href="/workspace" className={buttonVariants({ variant: 'primary', size: 'sm' })}>
              Draft deliverable
              <ArrowUpRight />
            </Link>
          </div>
        }
      />

      <div className="space-y-5">
        <FocusSprintCard initialGoal={initialGoal} initialTaskId={initialTaskId} showRecent />

        <Panel className="p-5 sm:p-6">
          <PanelHeading
            eyebrow="Anti-procrastination queue"
            title="Stuck & pending tasks"
            description="Every pending or failed task from your Task Centre with one-click rescue actions."
            action={
              <Badge tone="neutral">
                {pending.length} {pending.length === 1 ? 'task' : 'tasks'}
              </Badge>
            }
          />

          {pending.length === 0 ? (
            <div className="mt-5 flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-white/12 px-4 py-10 text-center">
              <span className="inline-flex size-10 items-center justify-center rounded-lg border border-positive/25 bg-positive/10 text-positive">
                <Target className="size-5" aria-hidden="true" />
              </span>
              <div className="space-y-1">
                <p className="text-sm font-medium text-white">No delayed tasks right now</p>
                <p className="max-w-md text-xs leading-relaxed text-zinc-400">
                  Add tasks in the Task Centre or type any goal into the Action Focus Sprint above to break it down with Sarvam AI.
                </p>
              </div>
              <Link href="/tasks" className={cn(buttonVariants({ variant: 'glass', size: 'sm' }), 'mt-1')}>
                Open Task Centre
                <ArrowUpRight />
              </Link>
            </div>
          ) : (
            <ul className="mt-5 grid gap-3 md:grid-cols-2">
              {pending.map((task) => {
                const due = formatDue(task.due)
                return (
                  <li
                    key={task.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#09090c] p-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <Badge tone={priorityTone[task.priority]} dot>
                          {PRIORITY_LABELS[task.priority]}
                        </Badge>
                        <span
                          className={cn(
                            'font-mono text-[10px] tracking-[0.06em] uppercase',
                            due.overdue ? 'text-destructive' : due.urgent ? 'text-warning' : 'text-zinc-500',
                          )}
                        >
                          {due.label}
                        </span>
                      </div>
                      <p className="text-sm font-medium text-white">{task.title}</p>
                      {task.summary ? (
                        <p className="line-clamp-2 text-xs leading-relaxed text-zinc-400">{task.summary}</p>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 border-t border-white/[0.06] pt-3">
                      <Button
                        size="sm"
                        onClick={() =>
                          router.push(
                            `/chat?prompt=${encodeURIComponent(`I am procrastinating on "${task.title}". Give me 3 tiny 5-minute starter steps I can do right now.`)}`,
                          )
                        }
                      >
                        <Sparkles />
                        3 tiny steps
                      </Button>
                      <Button
                        variant="glass"
                        size="sm"
                        onClick={() =>
                          router.push(
                            `/workspace?prompt=${encodeURIComponent(`Help me finish: ${task.title}. Create a concise action checklist and starter deliverable.`)}&lang=auto`,
                          )
                        }
                      >
                        Draft deliverable
                        <ArrowRight />
                      </Button>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </Panel>
      </div>
    </>
  )
}
