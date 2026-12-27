import type { Metadata } from 'next'
import { PresentationStudioView } from '@/components/studio/presentation-studio-view'

export const metadata: Metadata = {
  title: 'Create Presentations',
  description: 'Build modern, animated PPTX presentations with Indic font support, verification, and File Vault storage.',
}

export default async function PresentationsPage({
  searchParams,
}: {
  searchParams: Promise<{ prompt?: string | string[] }>
}) {
  const params = await searchParams
  const initialPrompt = typeof params.prompt === 'string' ? params.prompt.slice(0, 1500) : ''

  return <PresentationStudioView initialPrompt={initialPrompt} />
}
