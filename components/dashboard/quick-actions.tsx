import Link from 'next/link'
import { ArrowUpRight, FileText, GraduationCap, Mail, Telescope } from 'lucide-react'
import { Panel, PanelHeading } from '@/components/ui/panel'
import { QUICK_ACTIONS } from '@/lib/demo-data'

const ACTION_ICONS = [Telescope, FileText, GraduationCap, Mail] as const

export function QuickActions() {
  return (
    <Panel className="p-5 sm:p-6">
      <PanelHeading
        eyebrow="Start fast"
        title="Quick actions"
        description="Pre-written commands. Each one opens the workspace with the instruction ready to run."
      />
      <ul className="mt-5 grid gap-2.5">
        {QUICK_ACTIONS.map((action, index) => {
          const Icon = ACTION_ICONS[index] ?? FileText
          return (
            <li key={action.id}>
              <Link
                href={`/workspace?prompt=${encodeURIComponent(action.prompt)}`}
                className="group flex h-full items-start gap-3 rounded-lg border border-white/[0.08] bg-[#09090c] p-3 transition-colors duration-150 outline-none hover:border-white/22 hover:bg-[#141418] focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span
                  aria-hidden="true"
                  className="inline-flex size-8 shrink-0 items-center justify-center rounded-md border border-white/10 bg-[#141418] text-zinc-400 transition-colors group-hover:border-white/25 group-hover:text-white"
                >
                  <Icon className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2 text-sm font-medium">
                    {action.label}
                    <ArrowUpRight
                      aria-hidden="true"
                      className="size-3.5 shrink-0 text-muted-foreground transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-accent"
                    />
                  </span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{action.hint}</span>
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </Panel>
  )
}
