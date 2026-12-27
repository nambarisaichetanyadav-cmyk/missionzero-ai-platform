import type { Metadata } from 'next'
import { DocumentStudioView } from '@/components/studio/document-studio-view'

export const metadata: Metadata = {
  title: 'Create Documents',
  description: 'Generate real, verified PDF, DOCX, and Markdown documents with Sarvam AI and Gemini.',
}

export default async function DocumentsPage({
  searchParams,
}: {
  searchParams: Promise<{ prompt?: string | string[] }>
}) {
  const params = await searchParams
  const initialPrompt = typeof params.prompt === 'string' ? params.prompt.slice(0, 1500) : ''

  return <DocumentStudioView initialPrompt={initialPrompt} />
}
