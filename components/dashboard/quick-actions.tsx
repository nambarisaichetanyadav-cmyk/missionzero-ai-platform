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
                className="group glass-inset flex h-full items-start gap-3 rounded-xl p-3.5 transition-all duration-200 outline-none hover:-translate-y-0.5 hover:border-accent/35 hover:bg-white/[0.045] hover:shadow-[0_18px_40px_-28px_oklch(0.848_0.142_204/65%)] focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span
                  aria-hidden="true"
                  className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-elevated/70 text-muted-foreground shadow-[inset_0_1px_0_0_oklch(1_0_0/8%)] transition-colors group-hover:border-accent/40 group-hover:bg-accent/10 group-hover:text-accent"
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
