export type Block =
  | { type: 'heading'; level: 1 | 2 | 3; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'bullets'; items: string[] }
  | { type: 'numbered'; items: string[] }
  | { type: 'table'; headers: string[]; rows: string[][] }
  | { type: 'callout'; text: string }

export function cleanInline(value: string): string {
  return value
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '$1 ($2)')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/<https?:\/\/[^>]+>/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\*\*|__|~~|`/g, '')
    .replace(/(^|\s)\*(?=\S)([^*]+)\*(?=\s|$|[.,;:!?])/g, '$1$2')
    .replace(/\s+/g, ' ')
    .trim()
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim()
  return trimmed.includes('-') && trimmed.includes('|') && /^[\s|:-]+$/.test(trimmed)
}

function splitTableRow(line: string): string[] {
  let trimmed = line.trim()
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1)
  if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1)
  const cells: string[] = []
  let current = ''
  for (let index = 0; index < trimmed.length; index += 1) {
    const char = trimmed[index]
    if (char === '\\' && trimmed[index + 1] === '|') {
      current += '|'
      index += 1
      continue
    }
    if (char === '|') {
      cells.push(cleanInline(current))
      current = ''
      continue
    }
    current += char
  }
  cells.push(cleanInline(current))
  return cells
}

const isBullet = (line: string) => /^[-*•]\s+/.test(line)
const isNumbered = (line: string) => /^\d+[.)]\s+/.test(line)

/** Parses the Markdown subset the Creation Agent is instructed to write. */
export function parseMarkdown(source: string): Block[] {
  const lines = source.replace(/\r\n?/g, '\n').split('\n')
  const blocks: Block[] = []
  let paragraph: string[] = []
  let index = 0

  const flushParagraph = () => {
    if (paragraph.length === 0) return
    const text = cleanInline(paragraph.join(' '))
    paragraph = []
    if (text) blocks.push({ type: 'paragraph', text })
  }

  while (index < lines.length) {
    const line = lines[index].trim()

    if (!line) {
      flushParagraph()
      index += 1
      continue
    }

    if (line.startsWith('```')) {
      flushParagraph()
      index += 1
      const code: string[] = []
      while (index < lines.length && !lines[index].trim().startsWith('```')) {
        code.push(lines[index])
        index += 1
      }
      index += 1
      const text = cleanInline(code.join(' '))
      if (text) blocks.push({ type: 'paragraph', text })
      continue
    }

    const heading = line.match(/^(#{1,4})\s+(.+?)\s*#*$/)
    if (heading) {
      flushParagraph()
      const level = Math.min(3, Math.max(1, heading[1].length)) as 1 | 2 | 3
      const text = cleanInline(heading[2])
      if (text) blocks.push({ type: 'heading', level, text })
      index += 1
      continue
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line)) {
      flushParagraph()
      index += 1
      continue
    }

    if (line.startsWith('|') && index + 1 < lines.length && isTableSeparator(lines[index + 1])) {
      flushParagraph()
      const headers = splitTableRow(line)
      index += 2
      const rows: string[][] = []
      while (index < lines.length && lines[index].trim().startsWith('|')) {
        const cells = splitTableRow(lines[index])
        if (cells.some(Boolean)) {
          rows.push(
            headers.map((_, cellIndex) => cells[cellIndex] ?? ''),
          )
        }
        index += 1
      }
      if (headers.length > 0) blocks.push({ type: 'table', headers, rows })
      continue
    }

    if (/^>\s?/.test(line)) {
      flushParagraph()
      const parts: string[] = []
      while (index < lines.length && /^>\s?/.test(lines[index].trim())) {
        parts.push(lines[index].trim().replace(/^>\s?/, ''))
        index += 1
      }
      const text = cleanInline(parts.join(' '))
      if (text) blocks.push({ type: 'callout', text })
      continue
    }

    if (isBullet(line)) {
      flushParagraph()
      const items: string[] = []
      while (index < lines.length && isBullet(lines[index].trim())) {
        const item = cleanInline(lines[index].trim().replace(/^[-*•]\s+/, ''))
        if (item) items.push(item)
        index += 1
      }
      if (items.length > 0) blocks.push({ type: 'bullets', items })
      continue
    }

    if (isNumbered(line)) {
      flushParagraph()
      const items: string[] = []
      while (index < lines.length && isNumbered(lines[index].trim())) {
        const item = cleanInline(lines[index].trim().replace(/^\d+[.)]\s+/, ''))
        if (item) items.push(item)
        index += 1
      }
      if (items.length > 0) blocks.push({ type: 'numbered', items })
      continue
    }

    paragraph.push(line)
    index += 1
  }

  flushParagraph()
  return blocks
}

/** Splits an H1/opening title away from the body so renderers do not repeat it. */
export function extractDocumentTitle(blocks: Block[], fallback: string): { title: string; blocks: Block[] } {
  const first = blocks[0]
  if (first && first.type === 'heading' && first.level === 1) {
    return { title: first.text, blocks: blocks.slice(1) }
  }
  return { title: fallback, blocks }
}

export function blocksToPlainText(blocks: Block[]): string {
  const out: string[] = []
  for (const block of blocks) {
    if (block.type === 'heading') out.push(block.text)
    else if (block.type === 'paragraph' || block.type === 'callout') out.push(block.text)
    else if (block.type === 'bullets') out.push(...block.items.map((item) => `• ${item}`))
    else if (block.type === 'numbered') out.push(...block.items.map((item, position) => `${position + 1}. ${item}`))
    else if (block.type === 'table') {
      out.push(block.headers.join(' | '))
      out.push(...block.rows.map((row) => row.join(' | ')))
    }
  }
  return out.join('\n')
}
