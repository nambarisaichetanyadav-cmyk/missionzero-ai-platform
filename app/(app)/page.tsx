import type { Metadata } from 'next'
import { DashboardView } from '@/components/dashboard/dashboard-view'

export const metadata: Metadata = {
  title: 'Dashboard',
  description: 'Your MissionZero command centre: issue an instruction, watch agents work and approve what needs you.',
}

export default function DashboardPage() {
  const todayLabel = new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date())

  return <DashboardView todayLabel={todayLabel} />
}
