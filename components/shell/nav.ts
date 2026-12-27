import type { LucideIcon } from 'lucide-react'
import { Bot, FolderClosed, History, LayoutDashboard, LineChart, MessageSquareText, MessagesSquare, ShieldCheck, SquareKanban, Target, Workflow } from 'lucide-react'

export interface NavItem {
  href: string
  label: string
  icon: LucideIcon
  hint: string
}

export const NAV_SECTIONS: { label: string; items: NavItem[] }[] = [
  {
    label: 'Command',
    items: [
      { href: '/', label: 'Dashboard', icon: LayoutDashboard, hint: 'Today at a glance' },
      { href: '/focus', label: 'Focus Mode', icon: Target, hint: 'Stop procrastinating' },
      { href: '/chat', label: 'MissionZero Chat', icon: MessageSquareText, hint: 'Sarvam · Gemini · Duet' },
      { href: '/workspace', label: 'AI Workspace', icon: MessagesSquare, hint: 'Command and live execution' },
      { href: '/history', label: 'Execution History', icon: History, hint: 'Saved runs, statuses and results' },
    ],
  },
  {
    label: 'Operations',
    items: [
      { href: '/agents', label: 'Agent Centre', icon: Bot, hint: 'Specialised agents' },
      { href: '/tasks', label: 'Task Centre', icon: SquareKanban, hint: 'Kanban board' },
      { href: '/vault', label: 'File Vault', icon: FolderClosed, hint: 'Generated files' },
      { href: '/approvals', label: 'Approval Centre', icon: ShieldCheck, hint: 'Actions needing permission' },
    ],
  },
  {
    label: 'Intelligence',
    items: [
      { href: '/collaboration', label: 'AI Collaboration', icon: Workflow, hint: 'Gemini × Sarvam environment' },
      { href: '/analytics', label: 'Activity & Analytics', icon: LineChart, hint: 'History and trends' },
    ],
  },
]

export const NAV_ITEMS: NavItem[] = NAV_SECTIONS.flatMap((section) => section.items)

export function isActivePath(pathname: string, href: string): boolean {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`)
}
