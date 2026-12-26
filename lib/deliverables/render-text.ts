import type { RenderedDocument } from './render-pdf'

export function renderTextDeliverable(content: string): RenderedDocument {
  const text = content.trim()
  return {
    buffer: Buffer.from(`${text}\n`, 'utf8'),
    previewText: text,
    logicalText: text,
  }
}
