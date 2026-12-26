import type { Metadata } from 'next'
import { TasksView } from '@/components/tasks/tasks-view'
import { agentMap } from '@/lib/demo-data'
import type { AgentId } from '@/lib/types'

export const metadata: Metadata = {
  title: 'Task Centre',
  description: 'A kanban board of every mission step: pending, executing, completed and failed, with priorities and deadlines.',
}

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<{ agent?: string | string[] }>
}) {
  const params = await searchParams
  const requestedAgent = typeof params.agent === 'string' ? params.agent : ''
  const initialAgent = requestedAgent in agentMap ? (requestedAgent as AgentId) : 'all'

  return <TasksView initialAgent={initialAgent} />
}
