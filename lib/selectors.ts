import type { AgentId, MissionRun, Task } from '@/lib/types'
import { getActiveStep, getMissionProgress } from '@/lib/mission-factory'

export type ExecutionState = 'executing' | 'queued' | 'idle'

export interface AgentExecution {
  state: ExecutionState
  currentTitle: string | null
  progress: number
  assigned: Task[]
  executingCount: number
  pendingCount: number
  completedCount: number
}

export function getAgentExecution(agentId: AgentId, tasks: Task[], mission: MissionRun): AgentExecution {
  const assigned = tasks.filter((task) => task.agentId === agentId)
  const executingTasks = assigned.filter((task) => task.status === 'executing')
  const pendingCount = assigned.filter((task) => task.status === 'pending').length
  const completedCount = assigned.filter((task) => task.status === 'completed').length

  const activeStep = mission.status === 'running' ? getActiveStep(mission) : undefined

  if (activeStep && activeStep.agentId === agentId) {
    return {
      state: 'executing',
      currentTitle: activeStep.title,
      progress: getMissionProgress(mission),
      assigned,
      executingCount: executingTasks.length,
      pendingCount,
      completedCount,
    }
  }

  if (executingTasks.length > 0) {
    const current = executingTasks[0]
    return {
      state: 'executing',
      currentTitle: current.title,
      progress: current.progress,
      assigned,
      executingCount: executingTasks.length,
      pendingCount,
      completedCount,
    }
  }

  return {
    state: pendingCount > 0 ? 'queued' : 'idle',
    currentTitle: null,
    progress: 0,
    assigned,
    executingCount: 0,
    pendingCount,
    completedCount,
  }
}

export const TASK_STATUS_LABELS: Record<Task['status'], string> = {
  pending: 'Pending',
  executing: 'Executing',
  completed: 'Completed',
  failed: 'Failed',
}

export const PRIORITY_LABELS: Record<Task['priority'], string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  critical: 'Critical',
}
