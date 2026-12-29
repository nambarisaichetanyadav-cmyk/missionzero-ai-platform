'use client'

import { useAuth } from '@clerk/nextjs'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import useSWR, { SWRConfig } from 'swr'
import { ApiError, apiGet } from '@/lib/api-client'
import { agentMap } from '@/lib/demo-data'
import { uid } from '@/lib/format'
import { buildApproval, createSarvamMission, filesFromOutputs, getMissionProgress } from '@/lib/mission-factory'
import type { OrchestratorDraft } from '@/lib/orchestrator/types'
import type {
  ActivityEvent,
  ActivityType,
  AgentId,
  Approval,
  ApprovalStatus,
  MissionRun,
  Priority,
  Subtask,
  Task,
  TaskStatus,
  TimelineEntry,
  VaultFile,
} from '@/lib/types'

export type TasksSyncStatus = 'loading' | 'ready' | 'error'

interface TasksResponse {
  ok: true
  tasks: Task[]
  persistent: boolean
}

export interface MissionState {
  tasks: Task[]
  approvals: Approval[]
  files: VaultFile[]
  activities: ActivityEvent[]
  mission: MissionRun
  tasksStatus: TasksSyncStatus
  tasksError: string | null
  tasksWriteError: string | null
  tasksPersistent: boolean
}

const EMPTY_MISSION: MissionRun = {
  id: 'idle',
  title: 'No active mission',
  prompt: '',
  language: 'auto',
  status: 'cancelled',
  createdAt: new Date(0).toISOString(),
  elapsedMs: 0,
  steps: [],
  timeline: [],
  sources: 'sarvam',
  summary: '',
  plannedOutputs: [],
  approvalRequested: false,
  outputFileIds: [],
  taskId: '',
}

function createInitialState(): MissionState {
  return {
    tasksStatus: 'loading',
    tasksError: null,
    tasksWriteError: null,
    tasksPersistent: false,
    tasks: [],
    approvals: [],
    files: [],
    activities: [],
    mission: EMPTY_MISSION,
  }
}

type Action =
  | { type: 'tick'; deltaMs: number }
  | { type: 'start_mission'; mission: MissionRun; task: Task }
  | { type: 'pause_mission' }
  | { type: 'resume_mission' }
  | { type: 'cancel_mission' }
  | { type: 'resolve_approval'; id: string; decision: Extract<ApprovalStatus, 'approved' | 'rejected'> }
  | { type: 'move_task'; id: string; status: TaskStatus }
  | { type: 'toggle_subtask'; taskId: string; subtaskId: string }
  | { type: 'add_task'; task: Task }
  | { type: 'delete_task'; id: string }
  | { type: 'replace_task'; task: Task }
  | { type: 'hydrate_tasks'; tasks: Task[]; persistent: boolean }
  | { type: 'tasks_sync'; status: TasksSyncStatus; error?: string | null }
  | { type: 'tasks_write_error'; error: string | null }
  | { type: 'reset' }

function logActivity(
  activities: ActivityEvent[],
  event: { type: ActivityType; title: string; description: string; agentId?: AgentId; demo?: boolean },
): ActivityEvent[] {
  return [{ id: uid('act'), at: new Date().toISOString(), demo: false, ...event }, ...activities]
}

function tickMission(state: MissionState, deltaMs: number): MissionState {
  const mission = state.mission
  if (mission.status !== 'running') return state

  const steps = mission.steps.map((step) => ({ ...step }))
  const timeline: TimelineEntry[] = [...mission.timeline]
  let approvals = state.approvals
  let approvalRequested = mission.approvalRequested
  let remaining = deltaMs

  let currentIndex = steps.findIndex((step) => step.status === 'active')
  if (currentIndex === -1) {
    currentIndex = steps.findIndex((step) => step.status === 'queued')
    if (currentIndex >= 0) steps[currentIndex].status = 'active'
  }

  let guard = 0
  while (currentIndex >= 0 && remaining > 0 && guard < 32) {
    guard += 1
    const step = steps[currentIndex]
    const room = step.budgetMs - step.elapsedMs
    const applied = Math.min(room, remaining)
    step.elapsedMs += applied
    remaining -= applied

    if (step.elapsedMs < step.budgetMs) break

    step.status = 'done'
    const clock = steps.reduce((sum, item) => sum + Math.min(item.elapsedMs, item.budgetMs), 0)
    timeline.push({
      id: uid('tl'),
      at: clock,
      kind: 'step',
      agentId: step.agentId,
      text: `${agentMap[step.agentId].name} finished “${step.title}”`,
    })

    if (step.requiresApproval && mission.plannedApproval && !approvalRequested) {
      approvalRequested = true
      const approval = buildApproval(mission, step, mission.plannedApproval)
      approvals = [approval, ...approvals]
      timeline.push({
        id: uid('tl'),
        at: clock,
        kind: 'approval',
        agentId: step.agentId,
        text: `Approval requested — “${approval.title}”`,
      })
    }

    const nextIndex = steps.findIndex((item, index) => index > currentIndex && item.status === 'queued')
    if (nextIndex === -1) {
      currentIndex = -1
      break
    }
    steps[nextIndex].status = 'active'
    timeline.push({
      id: uid('tl'),
      at: clock,
      kind: 'info',
      agentId: steps[nextIndex].agentId,
      text: `${agentMap[steps[nextIndex].agentId].name} started “${steps[nextIndex].title}”`,
    })
    currentIndex = nextIndex
  }

  const elapsedMs = steps.reduce((sum, step) => sum + Math.min(step.elapsedMs, step.budgetMs), 0)
  const progress = getMissionProgress({ ...mission, steps })
  const allDone = steps.every((step) => step.status === 'done')

  if (!allDone) {
    let tasksChanged = false
    const tasks = state.tasks.map((task) => {
      if (task.id !== mission.taskId || task.progress === progress) return task
      tasksChanged = true
      return { ...task, progress }
    })
    return {
      ...state,
      approvals,
      mission: { ...mission, steps, timeline, elapsedMs, approvalRequested },
      tasks: tasksChanged ? tasks : state.tasks,
    }
  }

  const newFiles = filesFromOutputs(mission, `file-${mission.id}`)
  const completedTimeline: TimelineEntry[] = [
    ...timeline,
    {
      id: uid('tl'),
      at: elapsedMs,
      kind: 'output',
      text: `Mission completed — ${newFiles.length} ${newFiles.length === 1 ? 'file' : 'files'} added to the vault`,
    },
  ]
  const completedMission: MissionRun = {
    ...mission,
    steps,
    timeline: completedTimeline,
    elapsedMs,
    approvalRequested,
    status: 'completed',
    outputFileIds: newFiles.map((file) => file.id),
  }

  const demoActivity = mission.sources !== 'sarvam'
  let activities = logActivity(state.activities, {
    type: 'completed',
    title: 'Mission completed',
    description: `“${mission.title}” finished ${steps.length} steps and added ${newFiles.length} files to the vault.`,
    agentId: steps[steps.length - 1]?.agentId,
    demo: demoActivity,
  })
  if (newFiles.length > 0) {
    activities = logActivity(activities, {
      type: 'file',
      title: newFiles.length === 1 ? 'File created' : 'Files created',
      description: `${newFiles.map((file) => `“${file.name}”`).join(', ')} saved to the vault.`,
      agentId: 'document',
      demo: demoActivity,
    })
  }

  return {
    ...state,
    approvals,
    activities,
    mission: completedMission,
    files: [...newFiles, ...state.files],
    tasks: state.tasks.map((task) =>
      task.id === mission.taskId
        ? {
            ...task,
            status: 'completed',
            progress: 100,
            outcome: `Completed ${steps.length} steps and produced ${newFiles.length} files in the vault.`,
            subtasks: task.subtasks.map((subtask) => ({ ...subtask, done: true })),
          }
        : task,
    ),
  }
}

function reducer(state: MissionState, action: Action): MissionState {
  switch (action.type) {
    case 'tick':
      return tickMission(state, action.deltaMs)

    case 'start_mission': {
      const { mission, task } = action
      const previous = state.mission
      const previousLive = previous.status === 'running' || previous.status === 'paused'
      const tasks = [
        task,
        ...state.tasks.map((item) =>
          previousLive && item.id === previous.taskId && item.status === 'executing'
            ? { ...item, status: 'failed' as const, outcome: 'Superseded by a newer mission.' }
            : item,
        ),
      ]
      const fromSarvam = mission.sources === 'sarvam'
      return {
        ...state,
        mission,
        tasks,
        activities: logActivity(state.activities, {
          type: 'started',
          title: 'Mission started',
          description: fromSarvam
            ? `Sarvam AI built a ${mission.steps.length}-step plan for “${mission.title}” with the Research, Creation and Verification agents.`
            : `Demo planner built a ${mission.steps.length}-step plan for “${mission.title}”. No model was called.`,
          agentId: mission.steps[0]?.agentId,
          demo: !fromSarvam,
        }),
      }
    }

    case 'pause_mission': {
      if (state.mission.status !== 'running') return state
      return {
        ...state,
        mission: {
          ...state.mission,
          status: 'paused',
          timeline: [
            ...state.mission.timeline,
            { id: uid('tl'), at: state.mission.elapsedMs, kind: 'info', text: 'Paused by you. The current step keeps its place.' },
          ],
        },
      }
    }

    case 'resume_mission': {
      if (state.mission.status !== 'paused') return state
      return {
        ...state,
        mission: {
          ...state.mission,
          status: 'running',
          timeline: [
            ...state.mission.timeline,
            { id: uid('tl'), at: state.mission.elapsedMs, kind: 'info', text: 'Resumed by you.' },
          ],
        },
      }
    }

    case 'cancel_mission': {
      const mission = state.mission
      if (mission.status !== 'running' && mission.status !== 'paused') return state
      return {
        ...state,
        mission: {
          ...mission,
          status: 'cancelled',
          timeline: [
            ...mission.timeline,
            { id: uid('tl'), at: mission.elapsedMs, kind: 'error', text: 'Mission cancelled by you. Remaining steps will not run.' },
          ],
        },
        tasks: state.tasks.map((task) =>
          task.id === mission.taskId && task.status !== 'completed'
            ? { ...task, status: 'failed' as const, outcome: 'Cancelled before completion.' }
            : task,
        ),
        activities: logActivity(state.activities, {
          type: 'failed',
          title: 'Mission cancelled',
          description: `“${mission.title}” was cancelled before it finished. No files were created.`,
        }),
      }
    }

    case 'resolve_approval': {
      const approval = state.approvals.find((item) => item.id === action.id)
      if (!approval || approval.status !== 'pending') return state
      const approved = action.decision === 'approved'
      const resolvedAt = new Date().toISOString()
      const outcome = approved
        ? 'Approved. Action recorded for this mission.'
        : 'Rejected. The agent stopped this branch.'

      return {
        ...state,
        approvals: state.approvals.map((item) =>
          item.id === approval.id ? { ...item, status: action.decision, resolvedAt, outcome } : item,
        ),
        tasks: state.tasks.map((task) => {
          if (task.approvalId !== approval.id) return task
          if (approved) {
            return {
              ...task,
              subtasks: task.subtasks.map((subtask, index) =>
                index === task.subtasks.length - 1 ? { ...subtask, done: true } : subtask,
              ),
            }
          }
          if (task.status === 'completed' || task.status === 'failed') return task
          return { ...task, status: 'failed' as const, outcome: 'Stopped: the approval request was rejected.' }
        }),
        activities: logActivity(state.activities, {
          type: approved ? 'approved' : 'rejected',
          title: approved ? 'Action approved' : 'Action rejected',
          description: `“${approval.title}” was ${action.decision} by you.`,
          agentId: approval.agentId,
        }),
      }
    }

    case 'move_task': {
      const task = state.tasks.find((item) => item.id === action.id)
      if (!task || task.status === action.status) return state
      const progress =
        action.status === 'completed'
          ? 100
          : action.status === 'pending'
            ? 0
            : action.status === 'executing'
              ? task.progress > 0 && task.progress < 100
                ? task.progress
                : 15
              : task.progress
      const activityType: ActivityType =
        action.status === 'completed'
          ? 'completed'
          : action.status === 'failed'
            ? 'failed'
            : action.status === 'executing'
              ? 'started'
              : 'info'
      return {
        ...state,
        tasks: state.tasks.map((item) =>
          item.id !== task.id
            ? item
            : {
                ...item,
                status: action.status,
                progress,
                outcome:
                  action.status === 'completed'
                    ? (item.outcome ?? 'Marked complete by you.')
                    : action.status === 'failed'
                      ? (item.outcome ?? 'Marked failed by you.')
                      : item.outcome,
                subtasks: action.status === 'completed' ? item.subtasks.map((subtask) => ({ ...subtask, done: true })) : item.subtasks,
              },
        ),
        activities: logActivity(state.activities, {
          type: activityType,
          title: `Task moved to ${action.status}`,
          description: `“${task.title}” was moved to ${action.status}.`,
          agentId: task.agentId,
        }),
      }
    }

    case 'toggle_subtask': {
      const task = state.tasks.find((item) => item.id === action.taskId)
      if (!task) return state
      const subtasks = task.subtasks.map((subtask) =>
        subtask.id === action.subtaskId ? { ...subtask, done: !subtask.done } : subtask,
      )
      const doneCount = subtasks.filter((subtask) => subtask.done).length
      const progress =
        task.status === 'executing' && subtasks.length > 0 ? Math.round((doneCount / subtasks.length) * 100) : task.progress
      return {
        ...state,
        tasks: state.tasks.map((item) => (item.id === task.id ? { ...item, subtasks, progress } : item)),
      }
    }

    case 'add_task': {
      const task = action.task
      return {
        ...state,
        tasks: [task, ...state.tasks.filter((item) => item.id !== task.id)],
        activities: logActivity(state.activities, {
          type: 'created',
          title: 'Task created',
          description: `“${task.title}” was added to Pending and assigned to ${agentMap[task.agentId].name}.`,
          agentId: task.agentId,
        }),
      }
    }

    case 'replace_task': {
      let changed = false
      const tasks = state.tasks.map((task) => {
        if (task.id !== action.task.id) return task
        changed = true
        return action.task
      })
      return changed ? { ...state, tasks } : state
    }

    case 'delete_task': {
      const target = state.tasks.find((task) => task.id === action.id)
      if (!target) return state
      return {
        ...state,
        tasks: state.tasks.filter((task) => task.id !== action.id),
        activities: logActivity(state.activities, {
          type: 'info',
          title: 'Task deleted',
          description: `“${target.title}” was removed from your board.`,
          agentId: target.agentId,
        }),
      }
    }

    case 'hydrate_tasks': {
      const remoteIds = new Set(action.tasks.map((task) => task.id))
      const localOnly = state.tasks.filter(
        (task) => !remoteIds.has(task.id) && (!action.persistent || task.source !== 'user'),
      )
      return {
        ...state,
        tasks: [...action.tasks, ...localOnly],
        tasksStatus: 'ready',
        tasksError: null,
        tasksPersistent: action.persistent,
      }
    }

    case 'tasks_sync':
      return { ...state, tasksStatus: action.status, tasksError: action.error ?? null }

    case 'tasks_write_error':
      return state.tasksWriteError === action.error ? state : { ...state, tasksWriteError: action.error }

    case 'reset':
      return createInitialState()

    default:
      return state
  }
}

export interface MissionActions {
  moveTask: (id: string, status: TaskStatus) => void
  toggleSubtask: (taskId: string, subtaskId: string) => void
  addTask: (input: { title: string; summary: string; priority: Priority; agentId: AgentId; due: string }) => Promise<void>
  deleteTask: (id: string) => Promise<boolean>
  resolveApproval: (id: string, decision: 'approved' | 'rejected') => void
  startMission: (prompt: string, language: string, draft: OrchestratorDraft) => void
  pauseMission: () => void
  resumeMission: () => void
  cancelMission: () => void
  resetDemo: () => void
}

interface MissionStore {
  getState: () => MissionState
  getServerSnapshot: () => MissionState
  subscribe: (listener: () => void) => () => void
  tick: () => void
  setTasksRefresher: (refresher: () => void) => void
  applyTasks: (tasks: Task[], persistent: boolean) => void
  setTasksSync: (status: TasksSyncStatus, error?: string | null) => void
  actions: MissionActions
}

const TICK_INTERVAL_MS = 450
const TICK_STEP_MS = 900

function createMissionStore(): MissionStore {
  // The seed mission is already running, so the store starts ticking as soon as the
  // provider mounts. Keeping the opening state as the server snapshot makes hydration
  // render exactly what the server sent, then React syncs to the live state.
  const initialSnapshot = createInitialState()
  let state = initialSnapshot
  const listeners = new Set<() => void>()

  function dispatch(action: Action) {
    const next = reducer(state, action)
    if (next === state) return
    state = next
    listeners.forEach((listener) => listener())
  }

  let refreshTasks: () => void = () => {}
  const patchQueues = new Map<string, Promise<void>>()

  async function sendTaskPatch(
    id: string,
    patch: { status?: TaskStatus; subtasks?: Subtask[] },
  ): Promise<void> {
    try {
      const response = await fetch(`/api/tasks/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      })
      const payload = (await response.json().catch(() => null)) as
        | { ok?: boolean; task?: Task; message?: string }
        | null
      if (!response.ok || !payload?.ok || !payload.task) {
        throw new Error(payload?.message || `The task could not be saved (HTTP ${response.status}).`)
      }
      dispatch({ type: 'tasks_write_error', error: null })
      dispatch({ type: 'replace_task', task: payload.task })
    } catch (error) {
      dispatch({
        type: 'tasks_write_error',
        error: error instanceof Error ? error.message : 'The task could not be saved.',
      })
      refreshTasks()
    }
  }

  // Patches for the same task are sent one at a time so rapid edits cannot
  // overwrite each other out of order in the database.
  function queueTaskPatch(id: string, patch: { status?: TaskStatus; subtasks?: Subtask[] }): void {
    const previous = patchQueues.get(id) ?? Promise.resolve()
    const next = previous.then(() => sendTaskPatch(id, patch))
    patchQueues.set(id, next)
    void next.finally(() => {
      if (patchQueues.get(id) === next) patchQueues.delete(id)
    })
  }

  return {
    getState: () => state,
    getServerSnapshot: () => initialSnapshot,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    tick: () => dispatch({ type: 'tick', deltaMs: TICK_STEP_MS }),
    setTasksRefresher: (refresher) => {
      refreshTasks = refresher
    },
    applyTasks: (tasks, persistent) => dispatch({ type: 'hydrate_tasks', tasks, persistent }),
    setTasksSync: (status, error) => dispatch({ type: 'tasks_sync', status, error }),
    actions: {
      moveTask: (id, status) => {
        const task = state.tasks.find((item) => item.id === id)
        if (!task || task.status === status) return
        dispatch({ type: 'move_task', id, status })
        if (task.source === 'user') {
          queueTaskPatch(id, { status })
        }
      },
      toggleSubtask: (taskId, subtaskId) => {
        const task = state.tasks.find((item) => item.id === taskId)
        if (!task) return
        dispatch({ type: 'toggle_subtask', taskId, subtaskId })
        const updated = state.tasks.find((item) => item.id === taskId)
        if (task.source === 'user' && updated) {
          queueTaskPatch(taskId, { subtasks: updated.subtasks })
        }
      },
      addTask: async (input) => {
        let response: Response
        try {
          response = await fetch('/api/tasks', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(input),
          })
        } catch {
          throw new Error('The task could not be saved because the server could not be reached. Please try again.')
        }

        const payload = (await response.json().catch(() => null)) as
          | { ok?: boolean; task?: Task; error?: string; message?: string }
          | null

        if (!response.ok || !payload?.ok || !payload.task) {
          throw new Error(payload?.message || `The task could not be saved (HTTP ${response.status}).`)
        }
        dispatch({ type: 'tasks_write_error', error: null })
        dispatch({ type: 'add_task', task: payload.task })
        refreshTasks()
      },
      deleteTask: async (id) => {
        const task = state.tasks.find((item) => item.id === id)
        if (!task) return false

        if (task.source === 'user') {
          const pendingPatch = patchQueues.get(id)
          if (pendingPatch) await pendingPatch.catch(() => {})

          let response: Response
          try {
            response = await fetch(`/api/tasks/${encodeURIComponent(id)}`, {
              method: 'DELETE',
            })
          } catch {
            dispatch({
              type: 'tasks_write_error',
              error: 'The task could not be deleted because the server could not be reached.',
            })
            return false
          }

          const payload = (await response.json().catch(() => null)) as
            | { ok?: boolean; message?: string }
            | null

          if (!response.ok || !payload?.ok) {
            dispatch({
              type: 'tasks_write_error',
              error: payload?.message || `The task could not be deleted (HTTP ${response.status}).`,
            })
            refreshTasks()
            return false
          }
          dispatch({ type: 'tasks_write_error', error: null })
          dispatch({ type: 'delete_task', id })
          refreshTasks()
          return true
        }

        dispatch({ type: 'delete_task', id })
        return true
      },
      resolveApproval: (id, decision) => dispatch({ type: 'resolve_approval', id, decision }),
      startMission: (prompt, language, draft) => {
        const { mission, task } = createSarvamMission(prompt, language, draft)
        dispatch({ type: 'start_mission', mission, task })
      },
      pauseMission: () => dispatch({ type: 'pause_mission' }),
      resumeMission: () => dispatch({ type: 'resume_mission' }),
      cancelMission: () => dispatch({ type: 'cancel_mission' }),
      resetDemo: () => dispatch({ type: 'reset' }),
    },
  }
}

const MissionStoreContext = createContext<MissionStore | null>(null)

function useMissionStore(): MissionStore {
  const store = useContext(MissionStoreContext)
  if (!store) throw new Error('Mission hooks must be used inside <MissionProvider>')
  return store
}

export function MissionProvider({ children }: { children: React.ReactNode }) {
  const { userId, isLoaded } = useAuth()
  const storeRef = useRef<MissionStore | null>(null)
  if (!storeRef.current) storeRef.current = createMissionStore()
  const store = storeRef.current
  const prevUserIdRef = useRef<string | null | undefined>(undefined)

  // Clear in-memory state when the signed-in user changes so one user's data
  // never lingers in memory for another user in the same tab.
  useEffect(() => {
    if (!isLoaded) return
    if (prevUserIdRef.current !== undefined && prevUserIdRef.current !== userId) {
      store.actions.resetDemo()
    }
    prevUserIdRef.current = userId ?? null
  }, [isLoaded, userId, store])

  // Saved tasks come from the workspace database through /api/tasks, keyed by
  // Clerk userId so SWR caches stay isolated per account.
  const tasksRequest = useSWR<TasksResponse>(
    isLoaded && userId ? ['/api/tasks', userId] : null,
    ([url]: [string, string]) => apiGet<TasksResponse>(url),
    {
      revalidateOnFocus: false,
      dedupingInterval: 15_000,
      errorRetryInterval: 5000,
      shouldRetryOnError: (err) => !(err instanceof ApiError) || (err.status !== 401 && err.status !== 403),
    },
  )
  const refreshTasksRef = useRef(tasksRequest.mutate)
  refreshTasksRef.current = tasksRequest.mutate

  useEffect(() => {
    store.setTasksRefresher(() => {
      void refreshTasksRef.current()
    })
  }, [store])

  useEffect(() => {
    if (tasksRequest.error) {
      const message =
        tasksRequest.error instanceof Error
          ? tasksRequest.error.message
          : 'Saved tasks could not be loaded right now.'
      store.setTasksSync('error', message)
      return
    }
    if (tasksRequest.data) {
      store.applyTasks(tasksRequest.data.tasks, tasksRequest.data.persistent)
      return
    }
    if (tasksRequest.isLoading) store.setTasksSync('loading')
  }, [store, tasksRequest.data, tasksRequest.error, tasksRequest.isLoading])

  useEffect(() => {
    // The simulation runs on its own timer and only wakes subscribers when state
    // actually changes, so idle moments and hidden tabs cost nothing.
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return
      if (store.getState().mission.status !== 'running') return
      store.tick()
    }, TICK_INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [store])

  return (
    <SWRConfig value={{ revalidateOnFocus: false, dedupingInterval: 15_000, keepPreviousData: true }}>
      <MissionStoreContext.Provider value={store}>{children}</MissionStoreContext.Provider>
    </SWRConfig>
  )
}

/**
 * Subscribe to one slice of mission state. The component only re-renders when the
 * selected value changes, so a running mission does not re-render the whole app.
 */
export function useMissionState<T>(
  selector: (state: MissionState) => T,
  isEqual: (a: T, b: T) => boolean = Object.is,
): T {
  const store = useMissionStore()
  const selectorRef = useRef(selector)
  const isEqualRef = useRef(isEqual)
  selectorRef.current = selector
  isEqualRef.current = isEqual
  const cacheRef = useRef<{ state: MissionState; selector: (state: MissionState) => T; value: T } | null>(null)

  const getSelection = useCallback(() => {
    const state = store.getState()
    const cache = cacheRef.current
    if (cache && cache.state === state && cache.selector === selectorRef.current) return cache.value
    const next = selectorRef.current(state)
    if (cache && isEqualRef.current(cache.value, next)) {
      cacheRef.current = { state, selector: selectorRef.current, value: cache.value }
      return cache.value
    }
    cacheRef.current = { state, selector: selectorRef.current, value: next }
    return next
  }, [store])

  const serverCacheRef = useRef<{ selector: (state: MissionState) => T; value: T } | null>(null)

  const getServerSelection = useCallback(() => {
    const selector = selectorRef.current
    const cache = serverCacheRef.current
    if (cache && cache.selector === selector) return cache.value
    const value = selector(store.getServerSnapshot())
    serverCacheRef.current = { selector, value }
    return value
  }, [store])

  return useSyncExternalStore(store.subscribe, getSelection, getServerSelection)
}

export function useMissionActions(): MissionActions {
  return useMissionStore().actions
}

export interface MissionContextValue extends MissionState, MissionActions {}

/** Full live state plus actions. Use only where every tick genuinely needs to show. */
export function useMission(): MissionContextValue {
  const store = useMissionStore()
  const state = useSyncExternalStore(store.subscribe, store.getState, store.getServerSnapshot)
  return useMemo(() => ({ ...state, ...store.actions }), [state, store])
}
