'use client'

import { useCallback, useMemo, useState } from 'react'
import { CircleAlert, Plus, RotateCcw } from 'lucide-react'
import { useMissionActions, useMissionState } from '@/components/providers/mission-provider'
import { PageHeader } from '@/components/shell/page-header'
import { NewTaskModal } from '@/components/tasks/new-task-modal'
import { TaskCard } from '@/components/tasks/task-card'
import { TaskDrawer } from '@/components/tasks/task-drawer'
import { Badge, ToneDot } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { SearchInput, Segmented, Select } from '@/components/ui/controls'
import { Notice, Panel } from '@/components/ui/panel'
import { agents } from '@/lib/demo-data'
import { TASK_STATUS_LABELS } from '@/lib/selectors'
import type { AgentId, Priority, TaskStatus, Tone } from '@/lib/types'
import { cn } from '@/lib/utils'

const COLUMNS: { status: TaskStatus; tone: Tone }[] = [
  { status: 'pending', tone: 'neutral' },
  { status: 'executing', tone: 'primary' },
  { status: 'completed', tone: 'positive' },
  { status: 'failed', tone: 'danger' },
]

type StatusFilter = 'all' | TaskStatus
type AgentFilter = 'all' | AgentId
type PriorityFilter = 'all' | Priority

export function TasksView({ initialAgent = 'all' }: { initialAgent?: AgentFilter }) {
  const { moveTask, toggleSubtask, deleteTask } = useMissionActions()
  const tasks = useMissionState((state) => state.tasks)
  const tasksStatus = useMissionState((state) => state.tasksStatus)
  const tasksError = useMissionState((state) => state.tasksError)
  const tasksWriteError = useMissionState((state) => state.tasksWriteError)
  const tasksPersistent = useMissionState((state) => state.tasksPersistent)
  const liveMissionId = useMissionState((state) =>
    state.mission.status === 'running' || state.mission.status === 'paused' ? state.mission.id : null,
  )

  const [query, setQuery] = useState('')
  const [priority, setPriority] = useState<PriorityFilter>('all')
  const [agent, setAgent] = useState<AgentFilter>(initialAgent)
  const [status, setStatus] = useState<StatusFilter>('all')
  const [openTaskId, setOpenTaskId] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [dragOver, setDragOver] = useState<TaskStatus | null>(null)

  const baseFiltered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return tasks.filter((task) => {
      if (priority !== 'all' && task.priority !== priority) return false
      if (agent !== 'all' && task.agentId !== agent) return false
      if (needle) {
        const haystack = `${task.title} ${task.summary} ${task.tags.join(' ')}`.toLowerCase()
        if (!haystack.includes(needle)) return false
      }
      return true
    })
  }, [tasks, priority, agent, query])

  const counts: Record<StatusFilter, number> = {
    all: baseFiltered.length,
    pending: baseFiltered.filter((task) => task.status === 'pending').length,
    executing: baseFiltered.filter((task) => task.status === 'executing').length,
    completed: baseFiltered.filter((task) => task.status === 'completed').length,
    failed: baseFiltered.filter((task) => task.status === 'failed').length,
  }

  const visibleColumns = status === 'all' ? COLUMNS : COLUMNS.filter((column) => column.status === status)
  const filtersActive = query !== '' || priority !== 'all' || agent !== 'all' || status !== 'all'
  const selectedTask = tasks.find((task) => task.id === openTaskId) ?? null

  const handleDragEnd = useCallback(() => {
    setDraggingId(null)
    setDragOver(null)
  }, [])

  const handleDeleteTask = useCallback(
    async (id: string) => {
      const ok = await deleteTask(id)
      if (ok) {
        setOpenTaskId((current) => (current === id ? null : current))
      }
      return ok
    },
    [deleteTask],
  )

  function clearFilters() {
    setQuery('')
    setPriority('all')
    setAgent('all')
    setStatus('all')
  }

  return (
    <>
      <PageHeader
        eyebrow="Task Centre"
        title="Every mission, every step, accounted for."
        description="Pending work, live executions, finished deliverables and anything that stopped — on one board. Drag a card between columns, or open it to see its steps, agent and deadline."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {tasksStatus === 'loading' ? (
              <Badge tone="accent" dot pulse>
                Loading saved tasks…
              </Badge>
            ) : null}
            <Button onClick={() => setAdding(true)}>
              <Plus />
              New task
            </Button>
          </div>
        }
      />

      {tasksError ? (
        <Notice tone="warning" icon={<CircleAlert />} className="mb-5">
          {tasksError}
        </Notice>
      ) : tasksWriteError ? (
        <Notice tone="warning" icon={<CircleAlert />} className="mb-5">
          {tasksWriteError} The board was refreshed from your saved tasks.
        </Notice>
      ) : null}

      <Panel className="mb-5 p-4 sm:p-5">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search tasks, summaries or tags…"
            ariaLabel="Search tasks"
            className="xl:max-w-sm"
          />
          <div className="flex flex-wrap items-center gap-2">
            <Select
              aria-label="Filter by priority"
              value={priority}
              onChange={(event) => setPriority(event.target.value as PriorityFilter)}
            >
              <option value="all">All priorities</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </Select>
            <Select
              aria-label="Filter by agent"
              value={agent}
              onChange={(event) => setAgent(event.target.value as AgentFilter)}
            >
              <option value="all">All agents</option>
              {agents.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </Select>
            {filtersActive ? (
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                <RotateCcw />
                Clear filters
              </Button>
            ) : null}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <Segmented<StatusFilter>
            ariaLabel="Filter tasks by status"
            value={status}
            onChange={setStatus}
            options={[
              { value: 'all', label: 'All', count: counts.all },
              { value: 'pending', label: 'Pending', count: counts.pending },
              { value: 'executing', label: 'Executing', count: counts.executing },
              { value: 'completed', label: 'Completed', count: counts.completed },
              { value: 'failed', label: 'Failed', count: counts.failed },
            ]}
          />
          <div className="flex items-center gap-2">
            {agent !== 'all' ? <Badge tone="accent">Agent filter on</Badge> : null}
            <span className="text-xs text-muted-foreground">
              <span className="nums">{baseFiltered.length}</span> of <span className="nums">{tasks.length}</span> tasks
            </span>
          </div>
        </div>
      </Panel>

      {baseFiltered.length === 0 ? (
        <Panel className="flex flex-col items-center gap-3 p-10 text-center">
          <p className="text-sm font-medium">
            {tasks.length === 0 ? 'No tasks yet.' : 'No tasks match these filters.'}
          </p>
          <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
            {tasks.length === 0
              ? 'Create your first task to track work privately in your MissionZero workspace.'
              : 'Try a different search term, or clear the filters to see the whole board again.'}
          </p>
          {tasks.length === 0 ? (
            <Button size="sm" onClick={() => setAdding(true)}>
              <Plus />
              New task
            </Button>
          ) : (
            <Button variant="glass" size="sm" onClick={clearFilters}>
              <RotateCcw />
              Clear filters
            </Button>
          )}
        </Panel>
      ) : (
        <div
          className={cn(
            'grid items-start gap-4',
            status === 'all' ? 'md:grid-cols-2 xl:grid-cols-4' : 'md:grid-cols-2 xl:grid-cols-3',
          )}
        >
          {visibleColumns.map((column) => {
            const columnTasks = baseFiltered.filter((task) => task.status === column.status)
            return (
              <section
                key={column.status}
                aria-label={`${TASK_STATUS_LABELS[column.status]} tasks`}
                onDragOver={(event) => {
                  if (!draggingId) return
                  event.preventDefault()
                  event.dataTransfer.dropEffect = 'move'
                  if (dragOver !== column.status) setDragOver(column.status)
                }}
                onDragLeave={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                    setDragOver((previous) => (previous === column.status ? null : previous))
                  }
                }}
                onDrop={(event) => {
                  event.preventDefault()
                  const id = event.dataTransfer.getData('text/plain') || draggingId
                  if (id) moveTask(id, column.status)
                  setDraggingId(null)
                  setDragOver(null)
                }}
                className={cn(
                  'flex min-h-64 flex-col rounded-2xl border bg-card/40 p-3 transition-colors duration-200',
                  dragOver === column.status && draggingId
                    ? 'border-primary/60 bg-primary/8'
                    : 'border-border',
                )}
              >
                <header className="flex items-center justify-between gap-2 px-1.5 pt-1 pb-3">
                  <span className="flex items-center gap-2">
                    <ToneDot tone={column.tone} />
                    <h2 className="text-sm font-medium">{TASK_STATUS_LABELS[column.status]}</h2>
                  </span>
                  <span className="nums rounded-full border border-border bg-background/50 px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
                    {columnTasks.length}
                  </span>
                </header>

                <div className="flex flex-1 flex-col gap-2.5">
                  {columnTasks.map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      dragging={draggingId === task.id}
                      onOpen={setOpenTaskId}
                      onDelete={handleDeleteTask}
                      onDragStart={setDraggingId}
                      onDragEnd={handleDragEnd}
                    />
                  ))}
                  {columnTasks.length === 0 ? (
                    <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-border px-4 py-10 text-center text-xs leading-relaxed text-muted-foreground">
                      {draggingId
                        ? 'Drop here to move this task'
                        : column.status === 'failed'
                          ? 'Nothing has failed.'
                          : 'No tasks in this column.'}
                    </div>
                  ) : null}
                </div>
              </section>
            )
          })}
        </div>
      )}

      <p className="pt-5 text-xs leading-relaxed text-muted-foreground">
        Drag a card onto another column to change its status, or open it and use <span className="text-foreground/80">Move to</span>.{' '}
        {tasksStatus === 'loading'
          ? 'Loading your saved tasks…'
          : tasksPersistent
            ? 'All tasks are saved privately to your account in Neon Postgres and restored whenever you sign back in.'
            : 'Saved tasks could not be loaded right now. Please try again in a moment.'}
      </p>

      <TaskDrawer
        task={selectedTask}
        open={Boolean(selectedTask)}
        onClose={() => setOpenTaskId(null)}
        onMove={moveTask}
        onToggleSubtask={toggleSubtask}
        onDelete={handleDeleteTask}
        liveMissionId={liveMissionId}
      />

      <NewTaskModal open={adding} onClose={() => setAdding(false)} />
    </>
  )
}
