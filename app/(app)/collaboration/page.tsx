import type { Metadata } from 'next'
import { CollaborationView } from '@/components/collaboration/collaboration-view'
import { getIntegrationStatus } from '@/lib/integrations/config'

export const metadata: Metadata = {
  title: 'AI Collaboration',
  description:
    'How Gemini AI and Sarvam AI work together in MissionZero: Gemini drafts every agent step, Sarvam reviews and finalises it.',
}

export default function CollaborationPage() {
  return <CollaborationView initialStatus={getIntegrationStatus()} />
}
