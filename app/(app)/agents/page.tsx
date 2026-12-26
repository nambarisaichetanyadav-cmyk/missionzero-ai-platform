import type { Metadata } from 'next'
import { AgentsView } from '@/components/agents/agents-view'

export const metadata: Metadata = {
  title: 'Agent Centre',
  description: 'Meet the Research, Document, Study and Communication agents: capabilities, availability and live assignments.',
}

export default function AgentsPage() {
  return <AgentsView />
}
