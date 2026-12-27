import type { Metadata } from 'next'
import { SettingsView } from '@/components/settings/settings-view'
import { getIntegrationStatus } from '@/lib/integrations/config'

export const metadata: Metadata = {
  title: 'Settings',
  description: 'Manage your Clerk account, verify live server AI integrations, and review MissionZero privacy controls.',
}

export default function SettingsPage() {
  return <SettingsView initialStatus={getIntegrationStatus()} />
}
