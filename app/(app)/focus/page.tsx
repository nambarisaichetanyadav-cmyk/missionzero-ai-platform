import type { Metadata } from 'next'
import { FocusView } from '@/components/focus/focus-view'

export const metadata: Metadata = {
  title: 'Focus Mode',
  description: 'Stop procrastinating: launch a Neon-synced focus sprint, rescue stuck tasks, and break work down with Sarvam AI.',
}

export default async function FocusPage({
  searchParams,
}: {
  searchParams: Promise<{ goal?: string | string[]; taskId?: string | string[] }>
}) {
  const params = await searchParams
  const rawGoal = Array.isArray(params.goal) ? params.goal[0] : params.goal
  const rawTaskId = Array.isArray(params.taskId) ? params.taskId[0] : params.taskId
  return <FocusView initialGoal={(rawGoal ?? '').slice(0, 180)} initialTaskId={rawTaskId ? rawTaskId.slice(0, 80) : null} />
}
