import { randomUUID } from 'node:crypto'
import { and, desc, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { tasks as tasksTable, type TaskRow } from '@/lib/db/schema'
import type { AgentId, Priority, Subtask, Task, TaskStatus } from '@/lib/types'

export const TASK_ID_PATTERN = /^task_[a-z0-9]{6,32}$/

const TASK_STATUSES = new Set<TaskStatus>(['pending', 'executing', 'completed', 'failed'])
const TASK_PRIORITIES = new Set<Priority>(['low', 'medium', 'high', 'critical'])
const AGENT_IDS = new Set<AgentId>(['research', 'document', 'study', 'communication', 'verification'])

const DEFAULT_SUMMARY = 'No description added. Open the task to add steps as it progresses.'

export class TaskInputError extends Error {
  readonly code = 'invalid_task'

  constructor(message: string) {
    super(message)
    this.name = 'TaskInputError'
  }
}

export interface CreateTaskInput {
  title: string
  summary: string
  priority: Priority
  agentId: AgentId
  due: string
}

export interface UpdateTaskInput {
  status?: TaskStatus
  subtasks?: Subtask[]
}

function rowToTask(row: TaskRow): Task {
  return {
    id: row.id,
    title: row.title,
    summary: row.summary,
    status: row.status,
    priority: row.priority,
    agentId: row.agentId,
    due: new Date(row.due).toISOString(),
    createdAt: new Date(row.createdAt).toISOString(),
    progress: row.progress,
    subtasks: Array.isArray(row.subtasks) ? row.subtasks : [],
    source: row.source,
    tags: Array.isArray(row.tags) ? row.tags : [],
    outcome: row.outcome ?? undefined,
    approvalId: row.approvalId ?? undefined,
    missionId: row.missionId ?? undefined,
  }
}

export function parseCreateTaskInput(body: unknown): CreateTaskInput {
  const input = (body ?? {}) as Record<string, unknown>

  const title = typeof input.title === 'string' ? input.title.trim() : ''
  if (title.length < 4 || title.length > 120) {
    throw new TaskInputError('The task title must be between 4 and 120 characters.')
  }

  const summaryRaw = typeof input.summary === 'string' ? input.summary.trim() : ''
  if (summaryRaw.length > 400) {
    throw new TaskInputError('The description must be 400 characters or fewer.')
  }

  const priority = input.priority as Priority
  if (typeof priority !== 'string' || !TASK_PRIORITIES.has(priority)) {
    throw new TaskInputError('Choose a valid priority.')
  }

  const agentId = input.agentId as AgentId
  if (typeof agentId !== 'string' || !AGENT_IDS.has(agentId)) {
    throw new TaskInputError('Choose a valid agent.')
  }

  if (typeof input.due !== 'string' || !input.due.trim()) {
    throw new TaskInputError('Pick a valid deadline.')
  }
  const due = new Date(input.due)
  if (Number.isNaN(due.getTime())) {
    throw new TaskInputError('Pick a valid deadline.')
  }

  return {
    title,
    summary: summaryRaw || DEFAULT_SUMMARY,
    priority,
    agentId,
    due: due.toISOString(),
  }
}

export function parseUpdateTaskInput(body: unknown): UpdateTaskInput {
  const input = (body ?? {}) as Record<string, unknown>
  const patch: UpdateTaskInput = {}

  if (input.status !== undefined) {
    if (typeof input.status !== 'string' || !TASK_STATUSES.has(input.status as TaskStatus)) {
      throw new TaskInputError('That task status is not supported.')
    }
    patch.status = input.status as TaskStatus
  }

  if (input.subtasks !== undefined) {
    if (!Array.isArray(input.subtasks) || input.subtasks.length > 100) {
      throw new TaskInputError('Subtasks must be a list of at most 100 items.')
    }
    patch.subtasks = input.subtasks.map((item, index) => {
      const subtask = (item ?? {}) as Record<string, unknown>
      const id = typeof subtask.id === 'string' ? subtask.id.trim().slice(0, 80) : ''
      const title = typeof subtask.title === 'string' ? subtask.title.trim().slice(0, 200) : ''
      if (!id || !title) {
        throw new TaskInputError(`Subtask ${index + 1} is missing an id or title.`)
      }
      return { id, title, done: subtask.done === true }
    })
  }

  if (patch.status === undefined && patch.subtasks === undefined) {
    throw new TaskInputError('Nothing to update.')
  }

  return patch
}

export async function listTasks(userId: string, limit = 200): Promise<Task[]> {
  const rows = await db
    .select()
    .from(tasksTable)
    .where(eq(tasksTable.userId, userId))
    .orderBy(desc(tasksTable.createdAt))
    .limit(limit)
  return rows.map(rowToTask)
}

export async function createTask(input: CreateTaskInput, userId: string): Promise<Task> {
  const id = `task_${randomUUID().replace(/-/g, '').slice(0, 16)}`
  const at = new Date().toISOString()

  const [row] = await db
    .insert(tasksTable)
    .values({
      id,
      userId,
      title: input.title,
      summary: input.summary,
      status: 'pending',
      priority: input.priority,
      agentId: input.agentId,
      due: input.due,
      progress: 0,
      subtasks: [],
      tags: ['manual'],
      source: 'user',
      outcome: null,
      approvalId: null,
      missionId: null,
      createdAt: at,
      updatedAt: at,
    })
    .returning()

  return rowToTask(row)
}

export async function updateTask(id: string, userId: string, patch: UpdateTaskInput): Promise<Task | null> {
  const [row] = await db
    .select()
    .from(tasksTable)
    .where(and(eq(tasksTable.id, id), eq(tasksTable.userId, userId)))
    .limit(1)
  if (!row) return null
  if (row.source !== 'user') {
    throw new TaskInputError('Only tasks you created can be changed.')
  }

  let status = row.status
  let subtasks = Array.isArray(row.subtasks) ? row.subtasks : []
  let progress = row.progress
  let outcome = row.outcome

  if (patch.status && patch.status !== row.status) {
    status = patch.status
    if (status === 'completed') {
      progress = 100
      subtasks = subtasks.map((subtask) => ({ ...subtask, done: true }))
      outcome = row.outcome ?? 'Marked complete by you.'
    } else if (status === 'pending') {
      progress = 0
    } else if (status === 'executing') {
      progress = row.progress > 0 && row.progress < 100 ? row.progress : 15
    } else if (status === 'failed') {
      outcome = row.outcome ?? 'Marked failed by you.'
    }
  }

  if (patch.subtasks) {
    subtasks = patch.subtasks
    if (status === 'executing' && subtasks.length > 0) {
      const done = subtasks.filter((subtask) => subtask.done).length
      progress = Math.round((done / subtasks.length) * 100)
    }
  }

  const [updated] = await db
    .update(tasksTable)
    .set({ status, progress, subtasks, outcome, updatedAt: new Date().toISOString() })
    .where(and(eq(tasksTable.id, id), eq(tasksTable.userId, userId)))
    .returning()

  return updated ? rowToTask(updated) : null
}

/** Deletes a task owned by the authenticated user. Returns false when missing or owned by another account. */
export async function deleteTask(id: string, userId: string): Promise<boolean> {
  const [deleted] = await db
    .delete(tasksTable)
    .where(and(eq(tasksTable.id, id), eq(tasksTable.userId, userId)))
    .returning({ id: tasksTable.id })
  return Boolean(deleted)
}
