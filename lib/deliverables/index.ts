import type { DeliverableSpec } from '@/lib/agents/types'
import { MIME_TYPE } from '@/lib/agents/labels'
import { renderMarkdownDocx } from './render-docx'
import { renderMarkdownPdf, type RenderContext, type RenderedDocument } from './render-pdf'
import { renderDeckPptx, type DeckContent } from './render-pptx'
import { renderTextDeliverable } from './render-text'

export type { RenderContext, RenderedDocument } from './render-pdf'
export type { DeckContent } from './render-pptx'

export interface DeliverableContent {
  /** Markdown for pdf/docx/md, plain text for txt/csv, or a structured deck for pptx. */
  markdown?: string
  text?: string
  deck?: DeckContent
}

export interface RenderedDeliverable extends RenderedDocument {
  mimeType: string
}

export async function renderDeliverable(
  spec: DeliverableSpec,
  content: DeliverableContent,
  ctx: RenderContext,
): Promise<RenderedDeliverable> {
  if (spec.format === 'pdf') {
    const rendered = await renderMarkdownPdf(content.markdown ?? '', ctx)
    return { ...rendered, mimeType: MIME_TYPE.pdf }
  }
  if (spec.format === 'docx') {
    const rendered = await renderMarkdownDocx(content.markdown ?? '', ctx)
    return { ...rendered, mimeType: MIME_TYPE.docx }
  }
  if (spec.format === 'pptx') {
    if (!content.deck) throw new Error('The deck content is missing.')
    const rendered = await renderDeckPptx(content.deck, ctx)
    return { ...rendered, mimeType: MIME_TYPE.pptx }
  }
  const rendered = renderTextDeliverable(content.text ?? content.markdown ?? '')
  return { ...rendered, mimeType: MIME_TYPE[spec.format] }
}
