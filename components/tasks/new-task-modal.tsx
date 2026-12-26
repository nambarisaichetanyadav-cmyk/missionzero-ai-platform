'use client'

import { useState } from 'react'
import { useMissionActions, useMissionState } from '@/components/providers/mission-provider'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/controls'
import { Modal } from '@/components/ui/overlay'
import { Notice } from '@/components/ui/panel'
import { agents } from '@/lib/demo-data'
import type { AgentId, Priority } from '@/lib/types'

const FIELD_CLASS =
  'w-full rounded-xl border border-border bg-background/50 px-3.5 py-2.5 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground/60 hover:border-white/20 focus-visible:ring-2 focus-visible:ring-ring'

function defaultDueDate(): string {
  return new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10)
}

export function NewTaskModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { addTask } = useMissionActions()
  const tasksPersistent = useMissionState((state) => state.tasksPersistent)
  const [title, setTitle] = useState('')
  const [summary, setSummary] = useState('')
  const [agentId, setAgentId] = useState<AgentId>('research')
  const [priority, setPriority] = useState<Priority>('medium')
  const [dueDate, setDueDate] = useState(defaultDueDate)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  function reset() {
    setTitle('')
    setSummary('')
    setAgentId('research')
    setPriority('medium')
    setDueDate(defaultDueDate())
    setError(null)
  }

  function handleClose() {
    if (submitting) return
    setError(null)
    onClose()
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    const cleanTitle = title.trim()
    if (cleanTitle.length < 4) {
      setError('Give the task a title of at least 4 characters.')
      return
    }
    const due = new Date(`${dueDate}T18:00:00.000Z`)
    if (Number.isNaN(due.getTime())) {
      setError('Pick a valid deadline.')
      return
    }
    setError(null)
    setSubmitting(true)
    try {
      await addTask({
        title: cleanTitle,
        summary: summary.trim() || 'No description added. Open the task to add steps as it progresses.',
        priority,
        agentId,
        due: due.toISOString(),
      })
      reset()
      onClose()
    } catch (submitError) {
      setError(
        submitError instanceof Error && submitError.message
          ? submitError.message
          : 'The task could not be saved. Please try again.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={handleClose}
      eyebrow="Task Centre"
      title="Add a task"
      description="Queue a piece of work for one of your agents. It will start in Pending."
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <label htmlFor="task-title" className="font-mono text-[10px] tracking-[0.16em] text-muted-foreground uppercase">
            Title
          </label>
          <input
            id="task-title"
            value={title}
            onChange={(event) => {
              setTitle(event.target.value)
              if (error) setError(null)
            }}
            placeholder="e.g. Summarise the Q3 customer interviews"
            maxLength={120}
            aria-invalid={Boolean(error)}
            className={FIELD_CLASS}
            autoComplete="off"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="task-summary" className="font-mono text-[10px] tracking-[0.16em] text-muted-foreground uppercase">
            Description <span className="tracking-normal normal-case">(optional)</span>
          </label>
          <textarea
            id="task-summary"
            value={summary}
            onChange={(event) => setSummary(event.target.value)}
            rows={3}
            maxLength={400}
            placeholder="What should the agent focus on?"
            className={`${FIELD_CLASS} resize-none`}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-[1.5fr_1fr_1.15fr]">
          <div className="space-y-1.5">
            <label htmlFor="task-agent" className="font-mono text-[10px] tracking-[0.16em] text-muted-foreground uppercase">
              Agent
            </label>
            <Select
              id="task-agent"
              wrapperClassName="w-full"
              value={agentId}
              onChange={(event) => setAgentId(event.target.value as AgentId)}
              className="h-10 w-full rounded-xl pl-3.5 text-sm"
            >
              {agents.map((agent) => (
                <option key={agent.id} value={agent.id}>
                  {agent.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="task-priority" className="font-mono text-[10px] tracking-[0.16em] text-muted-foreground uppercase">
              Priority
            </label>
            <Select
              id="task-priority"
              wrapperClassName="w-full"
              value={priority}
              onChange={(event) => setPriority(event.target.value as Priority)}
              className="h-10 w-full rounded-xl pl-3.5 text-sm"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="critical">Critical</option>
            </Select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="task-due" className="font-mono text-[10px] tracking-[0.16em] text-muted-foreground uppercase">
              Deadline
            </label>
            <input
              id="task-due"
              type="date"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
              className={`${FIELD_CLASS} h-10 px-2.5`}
            />
          </div>
        </div>

        {error ? (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        ) : null}

        <Notice>
          {tasksPersistent
            ? 'New tasks are saved to your workspace database and restored when you return. Assigning an agent does not dispatch real work.'
            : 'Tasks cannot be saved right now, so new tasks live in this browser tab only. Assigning an agent does not dispatch real work.'}
        </Notice>

        <div className="flex items-center justify-end gap-2 pt-1">
          <Button variant="ghost" onClick={handleClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? 'Saving…' : 'Add task'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
