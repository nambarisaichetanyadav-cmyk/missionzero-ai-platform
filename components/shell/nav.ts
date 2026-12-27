import type { LucideIcon } from 'lucide-react'
import {
  Bot,
  FilePlus2,
  FolderClosed,
  History,
  LayoutDashboard,
  LineChart,
  MessageSquareText,
  MessagesSquare,
  Presentation,
  Rocket,
  Settings,
  ShieldCheck,
  SquareKanban,
  Target,
  TrendingUp,
  Workflow,
} from 'lucide-react'

export interface NavItem {
  href: string
  label: string
  icon: LucideIcon
  hint: string
}

export interface NavGroup {
  id: string
  label: string
  icon: LucideIcon
  hint: string
  /** Optional primary destination when expanded group header also represents a quick overview. */
  defaultOpen?: boolean
  children: NavItem[]
}

export type NavEntry =
  | ({ kind: 'link' } & NavItem)
  | ({ kind: 'group' } & NavGroup)

/**
 * Beginner-friendly primary navigation matching the MissionZero Stop Procrastinating layout.
 * Advanced routes stay one click away inside expandable groups — zero duplicate links,
 * every existing route preserved.
 */
export const NAV_ENTRIES: NavEntry[] = [
  { kind: 'link', href: '/', label: 'Home', icon: LayoutDashboard, hint: 'Today at a glance' },
  { kind: 'link', href: '/chat', label: 'AI Assistant', icon: MessageSquareText, hint: 'Sarvam · Gemini · Duet' },
  {
    kind: 'group',
    id: 'missions',
    label: 'My Missions',
    icon: Rocket,
    hint: 'Plans, tasks & AI agents',
    defaultOpen: true,
    children: [
      { href: '/workspace', label: 'AI Workspace', icon: MessagesSquare, hint: 'Run missions & create deliverables' },
      { href: '/tasks', label: 'Task Centre', icon: SquareKanban, hint: 'Manage tasks & deadlines' },
      { href: '/agents', label: 'Agent Centre', icon: Bot, hint: 'Orchestrator, Research, Creation & Verification' },
      { href: '/collaboration', label: 'AI Collaboration', icon: Workflow, hint: 'Gemini × Sarvam workflow' },
    ],
  },
  { kind: 'link', href: '/documents', label: 'Create Documents', icon: FilePlus2, hint: 'PDF, DOCX & Markdown' },
  { kind: 'link', href: '/presentations', label: 'Create Presentations', icon: Presentation, hint: 'Animated PPTX decks' },
  { kind: 'link', href: '/vault', label: 'My Files', icon: FolderClosed, hint: 'File Vault & downloads' },
  { kind: 'link', href: '/focus', label: 'Focus Mode', icon: Target, hint: '5m, 25m & 50m anti-procrastination sprints' },
  {
    kind: 'group',
    id: 'progress',
    label: 'Progress',
    icon: TrendingUp,
    hint: 'Execution history & analytics',
    defaultOpen: false,
    children: [
      { href: '/history', label: 'Execution History', icon: History, hint: 'Saved runs, outputs & verification' },
      { href: '/analytics', label: 'Analytics', icon: LineChart, hint: 'Real completion & focus stats' },
    ],
  },
  { kind: 'link', href: '/approvals', label: 'Approvals', icon: ShieldCheck, hint: 'Review & approve actions' },
  { kind: 'link', href: '/settings', label: 'Settings', icon: Settings, hint: 'Account & provider status' },
]

/** Flattened list of every navigable item for breadcrumbs and quick lookup. */
export const NAV_ITEMS: NavItem[] = NAV_ENTRIES.flatMap((entry) =>
  entry.kind === 'link'
    ? [{ href: entry.href, label: entry.label, icon: entry.icon, hint: entry.hint }]
    : entry.children,
)

/** Backwards-compatible grouped view if referenced elsewhere. */
export const NAV_SECTIONS: { label: string; items: NavItem[] }[] = [
  { label: 'Workspace', items: NAV_ITEMS },
]

export function isActivePath(pathname: string, href: string): boolean {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`)
}
