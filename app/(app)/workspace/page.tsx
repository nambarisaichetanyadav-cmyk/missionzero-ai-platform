import type { Metadata } from 'next'
import { WorkspaceView } from '@/components/workspace/workspace-view'
import { getIntegrationStatus } from '@/lib/integrations/config'

export const metadata: Metadata = {
  title: 'AI Workspace',
  description: 'Turn an instruction into a plan, run it through the Orchestrator, Research, Creation and Verification agents, and download the verified files.',
}

export default async function WorkspacePage({
  searchParams,
}: {
  searchParams: Promise<{ prompt?: string | string[]; lang?: string | string[]; run?: string | string[] }>
}) {
  const params = await searchParams
  const initialPrompt = typeof params.prompt === 'string' ? params.prompt.slice(0, 2000) : ''
  const initialLanguage = typeof params.lang === 'string' ? params.lang.slice(0, 12) : 'auto'
  const initialRunId = typeof params.run === 'string' ? params.run.slice(0, 40) : ''

  return (
    <WorkspaceView
      initialPrompt={initialPrompt}
      initialLanguage={initialLanguage}
      initialRunId={initialRunId}
      initialStatus={getIntegrationStatus()}
    />
  )
}
