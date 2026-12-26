import type { MissionRunRecord, RunStage } from '@/lib/agents/types'
import { isTerminalStage } from '@/lib/agents/types'
import { RUN_STAGE_LABEL } from '@/lib/agents/labels'
import { getAgentExecution } from '@/lib/selectors'
import type { MissionRun, Task } from '@/lib/types'

export type NetworkAgentId = 'orchestrator' | 'research' | 'creation' | 'verification'

export type NetworkState = 'executing' | 'queued' | 'done' | 'idle' | 'error'

export interface NetworkNode {
  id: NetworkAgentId
  name: string
  short: string
  role: string
  state: NetworkState
  /** Real progress only, 0 when the agent has nothing running. */
  progress: number
  detail: string
}

export const NETWORK_STATE_LABEL: Record<NetworkState, string> = {
  executing: 'Executing',
  queued: 'Queued',
  done: 'Complete',
  idle: 'Idle',
  error: 'Stopped',
}

export const NETWORK_IDENTITY: Record<
  NetworkAgentId,
  { name: string; short: string; role: string; color: string }
> = {
  orchestrator: { name: 'Orchestrator', short: 'ORCHESTRATOR', role: 'Central intelligence', color: '#9d8dff' },
  research: { name: 'Research Agent', short: 'RESEARCH', role: 'Information discovery', color: '#5fe3ff' },
  creation: { name: 'Creation Agent', short: 'CREATION', role: 'Document generation', color: '#8b6bff' },
  verification: { name: 'Verification Agent', short: 'VERIFICATION', role: 'Quality control', color: '#45e0b2' },
}

export const NETWORK_ORDER: NetworkAgentId[] = ['orchestrator', 'research', 'creation', 'verification']

/** Which network node is driving a given orchestration stage. */
const STAGE_NODE: Record<RunStage, NetworkAgentId> = {
  received: 'orchestrator',
  planning: 'orchestrator',
  research: 'research',
  creation: 'creation',
  verification: 'verification',
  revising: 'creation',
  completed: 'orchestrator',
  failed: 'orchestrator',
}

function node(id: NetworkAgentId, state: NetworkState, progress: number, detail: string): NetworkNode {
  const identity = NETWORK_IDENTITY[id]
  return { id, ...identity, state, progress, detail }
}

/** Status of the four core agents in the demo workspace, derived from real task and mission state. */
export function executionNetwork(tasks: Task[], mission: MissionRun): NetworkNode[] {
  const research = getAgentExecution('research', tasks, mission)
  const creation = getAgentExecution('document', tasks, mission)
  const verification = getAgentExecution('verification', tasks, mission)

  const missionActive = mission.status === 'running'
  const activeNode = missionActive
    ? (mission.steps.find((step) => step.status === 'active')?.agentId ?? null)
    : null
  const orchestratorExecuting = missionActive && activeNode === null

  const fromExecution = (
    id: NetworkAgentId,
    execution: ReturnType<typeof getAgentExecution>,
    demoAgentId: Task['agentId'],
    orchestratorOwned: boolean,
  ): NetworkNode => {
    if (missionActive && (activeNode === demoAgentId || (orchestratorOwned && orchestratorExecuting))) {
      return node(id, 'executing', execution.progress || 0, execution.currentTitle ?? 'Planning the mission')
    }
    if (execution.state === 'executing') {
      return node(id, 'executing', execution.progress, execution.currentTitle ?? 'Executing')
    }
    if (execution.state === 'queued') {
      return node(
        id,
        'queued',
        execution.progress,
        `${execution.pendingCount} ${execution.pendingCount === 1 ? 'task' : 'tasks'} waiting`,
      )
    }
    return node(id, 'idle', execution.progress, `Available · ${NETWORK_IDENTITY[id].role.toLowerCase()}`)
  }

  const completedSteps = mission.steps.filter((step) => step.status === 'done').length
  const orchestratorProgress = mission.steps.length > 0 ? Math.round((completedSteps / mission.steps.length) * 100) : 0

  const orchestrator: NetworkNode = missionActive
    ? orchestratorExecuting
      ? node('orchestrator', 'executing', orchestratorProgress, 'Breaking the mission into assignable steps')
      : node('orchestrator', 'done', orchestratorProgress, `Routing ${mission.steps.length} steps to specialists`)
    : node('orchestrator', 'idle', orchestratorProgress, 'Waiting for the next instruction')

  return [
    orchestrator,
    fromExecution('research', research, 'research', false),
    fromExecution('creation', creation, 'document', false),
    fromExecution('verification', verification, 'verification', false),
  ]
}

/** Status of the four core agents for a real Sarvam AI run, derived from the run's plan and events. */
export function runNetwork(run: MissionRunRecord | null): NetworkNode[] {
  if (!run) {
    return NETWORK_ORDER.map((id) =>
      node(id, 'idle', 0, id === 'orchestrator' ? 'Awaiting your instruction' : 'Standby'),
    )
  }

  const steps = run.plan?.steps ?? []
  const active = !isTerminalStage(run.status)
  const progress = Math.max(0, Math.min(100, run.progress))
  const lastEvent = run.events.length > 0 ? run.events[run.events.length - 1] : null
  const failedNode: NetworkAgentId | null =
    run.status === 'failed' ? (lastEvent ? eventAgentToNode(lastEvent.agent) : 'orchestrator') : null

  return NETWORK_ORDER.map((id) => {
    if (failedNode === id) {
      return node(id, 'error', 0, run.error?.message ?? 'The run stopped before finishing')
    }

    const role: Exclude<NetworkAgentId, 'orchestrator'> | null = id === 'orchestrator' ? null : id
    const ownSteps = role ? steps.filter((step) => step.agent === role) : []
    const runningStep = ownSteps.find((step) => step.status === 'running')
    const currentStage = STAGE_NODE[run.status] === id && active

    if (currentStage) {
      const detail =
        id === 'orchestrator'
          ? run.status === 'received'
            ? 'Saved to execution history, queued for planning'
            : 'Breaking the instruction into requirements and deliverables'
          : (runningStep?.title ?? `${RUN_STAGE_LABEL[run.status]} on Sarvam AI`)
      return node(id, 'executing', progress, detail)
    }

    if (run.status === 'completed') {
      const detail =
        id === 'orchestrator'
          ? `Planned and delegated ${steps.length} steps`
          : ownSteps.length > 0
            ? `${ownSteps.length} ${ownSteps.length === 1 ? 'step' : 'steps'} finished`
            : 'No steps assigned for this run'
      return node(id, ownSteps.length > 0 || id === 'orchestrator' ? 'done' : 'idle', 100, detail)
    }

    if (ownSteps.length > 0) {
      const doneCount = ownSteps.filter((step) => step.status === 'done').length
      if (doneCount === ownSteps.length) {
        return node(id, 'done', progress, `${doneCount} ${doneCount === 1 ? 'step' : 'steps'} finished`)
      }
      return node(
        id,
        'queued',
        progress,
        `${ownSteps.length - doneCount} ${ownSteps.length - doneCount === 1 ? 'step' : 'steps'} queued`,
      )
    }

    if (id === 'orchestrator') {
      return node(
        id,
        active ? 'queued' : 'idle',
        progress,
        active ? 'Waiting for the Orchestrator pass to start' : 'Standby',
      )
    }
    return node(id, 'idle', 0, run.status === 'received' || run.status === 'planning' ? 'Standby' : 'No steps assigned')
  })
}

function eventAgentToNode(agent: NonNullable<MissionRunRecord['events'][number]>['agent']): NetworkAgentId {
  if (agent === 'orchestrator') return 'orchestrator'
  return agent
}

/** True when any node is doing real work right now. */
export function networkIsActive(nodes: NetworkNode[]): boolean {
  return nodes.some((item) => item.state === 'executing')
}
