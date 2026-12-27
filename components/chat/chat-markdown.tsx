'use client'

import { useState } from 'react'
import { Check, Copy } from 'lucide-react'

function CodeBlock({ language, code }: { language: string; code: string }) {
  const [copied, setCopied] = useState(false)

  async function copy() {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // Clipboard API can be blocked in non-HTTPS contexts.
    }
  }

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-white/10 bg-[#060913] shadow-[inset_0_1px_0_0_oklch(1_0_0/5%)]">
      <div className="flex items-center justify-between border-b border-white/[0.07] bg-white/[0.03] px-3.5 py-2">
        <span className="flex items-center gap-2">
          <span aria-hidden="true" className="flex items-center gap-1">
            <span className="size-1.5 rounded-full bg-white/15" />
            <span className="size-1.5 rounded-full bg-white/15" />
            <span className="size-1.5 rounded-full bg-accent/50" />
          </span>
          <span className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
            {language || 'code'}
          </span>
        </span>
        <button
          type="button"
          onClick={() => void copy()}
          className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-transparent px-2 py-0.5 font-mono text-[10px] tracking-[0.08em] text-muted-foreground uppercase transition-colors hover:border-white/10 hover:bg-white/[0.06] hover:text-foreground"
        >
          {copied ? <Check className="size-3 text-positive" /> : <Copy className="size-3" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-[12.5px] leading-[1.65] text-foreground/92">
        <code>{code}</code>
      </pre>
    </div>
  )
}

function renderInline(text: string): React.ReactNode[] {
  const tokens: React.ReactNode[] = []
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*\n]+\*)/g
  let lastIndex = 0
  let match: RegExpExecArray | null
  let key = 0

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index))
    }
    const token = match[0]
    if (token.startsWith('`') && token.endsWith('`')) {
      tokens.push(
        <code
          key={key++}
          className="rounded-md border border-accent/20 bg-accent/[0.08] px-1.5 py-0.5 font-mono text-[0.86em] text-accent"
        >
          {token.slice(1, -1)}
        </code>,
      )
    } else if (token.startsWith('**') && token.endsWith('**')) {
      tokens.push(
        <strong key={key++} className="font-semibold text-foreground">
          {token.slice(2, -2)}
        </strong>,
      )
    } else if (token.startsWith('*') && token.endsWith('*')) {
      tokens.push(
        <em key={key++} className="italic">
          {token.slice(1, -1)}
        </em>,
      )
    }
    lastIndex = pattern.lastIndex
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex))
  }
  return tokens
}

function renderTextBlock(block: string, blockKey: number): React.ReactNode {
  const lines = block.split('\n')
  const elements: React.ReactNode[] = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]
    const trimmed = line.trim()

    if (!trimmed) {
      i += 1
      continue
    }

    const headingMatch = trimmed.match(/^(#{1,4})\s+(.*)$/)
    if (headingMatch) {
      const level = headingMatch[1].length
      const content = renderInline(headingMatch[2])
      elements.push(
        level <= 2 ? (
          <h3 key={i} className="mt-3 mb-1 text-[15px] font-semibold tracking-tight text-foreground first:mt-0">
            {content}
          </h3>
        ) : (
          <h4 key={i} className="mt-2.5 mb-1 text-sm font-semibold text-foreground first:mt-0">
            {content}
          </h4>
        ),
      )
      i += 1
      continue
    }

    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = []
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''))
        i += 1
      }
      elements.push(
        <ul key={`ul-${i}`} className="my-1.5 list-disc space-y-1 pl-5 text-sm leading-relaxed text-foreground/90">
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item)}</li>
          ))}
        </ul>,
      )
      continue
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = []
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''))
        i += 1
      }
      elements.push(
        <ol key={`ol-${i}`} className="my-1.5 list-decimal space-y-1 pl-5 text-sm leading-relaxed text-foreground/90">
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item)}</li>
          ))}
        </ol>,
      )
      continue
    }

    const paraLines: string[] = []
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^(#{1,4})\s+/.test(lines[i].trim()) &&
      !/^[-*•]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i])
      i += 1
    }
    elements.push(
      <p key={`p-${i}`} className="my-2 text-[14.5px] leading-[1.68] whitespace-pre-wrap text-foreground/92 first:mt-0 last:mb-0">
        {renderInline(paraLines.join('\n'))}
      </p>,
    )
  }

  return <div key={blockKey}>{elements}</div>
}

/** Safe React Markdown renderer for Sarvam AI replies (never uses dangerouslySetInnerHTML). */
export function ChatMarkdown({ content }: { content: string }) {
  const parts = content.split(/(```[\w-]*\r?\n[\s\S]*?```)/g)
  return (
    <div className="space-y-1">
      {parts.map((part, index) => {
        const fenced = part.match(/^```([\w-]*)\r?\n([\s\S]*?)```$/)
        if (fenced) {
          return <CodeBlock key={index} language={fenced[1]} code={fenced[2].replace(/\n$/, '')} />
        }
        return renderTextBlock(part, index)
      })}
    </div>
  )
}
