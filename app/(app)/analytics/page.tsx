import type { Metadata } from 'next'
import { AnalyticsView } from '@/components/analytics/analytics-view'
import { getIntegrationStatus } from '@/lib/integrations/config'

export const metadata: Metadata = {
  title: 'Activity & Analytics',
  description: 'Execution history, completion trends and clearly-labelled estimates of time saved across every mission.',
}

export default function AnalyticsPage() {
  return <AnalyticsView initialStatus={getIntegrationStatus()} />
}
