import type { LucideIcon } from 'lucide-react'
import { FileText, GraduationCap, Radar, Send, ShieldCheck } from 'lucide-react'
import { agentMap } from '@/lib/demo-data'
import { toneSoft } from '@/lib/tone'
import type { AgentId } from '@/lib/types'
import { cn } from '@/lib/utils'

export const AGENT_ICONS: Record<AgentId, LucideIcon> = {
  research: Radar,
  document: FileText,
  verification: ShieldCheck,
  study: GraduationCap,
  communication: Send,
}

/** The "Zero" ring: a quiet orbit with two highlighted arcs. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" className={cn('size-8 shrink-0', className)}>
      <circle cx="16" cy="16" r="12" stroke="currentColor" strokeOpacity="0.16" strokeWidth="1.5" />
      <g className="animate-orbit" style={{ transformOrigin: '16px 16px', transformBox: 'view-box' }}>
        <path d="M16 4a12 12 0 0 1 10.39 6" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" />
      </g>
      <path d="M28 16a12 12 0 0 1-6 10.39" stroke="var(--primary)" strokeWidth="2" strokeLinecap="round" />
      <circle cx="16" cy="16" r="3.25" fill="currentColor" />
    </svg>
  )
}

const GLYPH_SIZES = {
  sm: 'size-7 rounded-lg [&_svg]:size-3.5',
  md: 'size-9 rounded-xl [&_svg]:size-4',
  lg: 'size-14 rounded-2xl [&_svg]:size-6',
} as const

export function AgentGlyph({
  agentId,
  size = 'md',
  className,
}: {
  agentId: AgentId
  size?: keyof typeof GLYPH_SIZES
  className?: string
}) {
  const Icon = AGENT_ICONS[agentId]
  const agent = agentMap[agentId]
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 items-center justify-center border',
        toneSoft[agent.tone],
        GLYPH_SIZES[size],
        className,
      )}
    >
      <Icon />
    </span>
  )
}

export function AgentChip({
  agentId,
  size = 'sm',
  className,
  showName = true,
}: {
  agentId: AgentId
  size?: 'sm' | 'md'
  className?: string
  showName?: boolean
}) {
  const agent = agentMap[agentId]
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-2 text-xs text-muted-foreground', className)}>
      <AgentGlyph agentId={agentId} size={size === 'sm' ? 'sm' : 'md'} />
      {showName ? <span className="truncate text-foreground/85">{agent.name}</span> : null}
    </span>
  )
}
