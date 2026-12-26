import { MissionProvider } from '@/components/providers/mission-provider'
import { AppShell } from '@/components/shell/app-shell'
import { getIntegrationStatus } from '@/lib/integrations/config'

// The status pill is rendered from the live server environment on every request,
// so it can never sit on a "checking" placeholder waiting for a client fetch.
export const dynamic = 'force-dynamic'

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <MissionProvider>
      <AppShell initialStatus={getIntegrationStatus()}>{children}</AppShell>
    </MissionProvider>
  )
}
