'use client'

import { useId } from 'react'
import Link, { useLinkStatus } from 'next/link'
import { usePathname } from 'next/navigation'
import { motion, useReducedMotion } from 'framer-motion'
import { RotateCcw } from 'lucide-react'
import { useMissionActions, useMissionState } from '@/components/providers/mission-provider'
import { BrandMark } from '@/components/shared/brand'
import { Eyebrow } from '@/components/ui/panel'
import { useRuns } from '@/lib/hooks/use-mission-run'
import { toneSoft } from '@/lib/tone'
import type { Tone } from '@/lib/types'
import { cn } from '@/lib/utils'
import { isActivePath, NAV_SECTIONS, type NavItem } from './nav'

function NavPendingIndicator() {
  const { pending } = useLinkStatus()
  if (!pending) return null
  return <span aria-hidden="true" className="size-1.5 shrink-0 animate-pulse rounded-full bg-accent" />
}

export function SidebarPanel({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname()
  const reducedMotion = useReducedMotion()
  const pillId = useId()
  const pendingApprovals = useMissionState(
    (state) => state.approvals.filter((approval) => approval.status === 'pending').length,
  )
  const executing = useMissionState((state) => state.tasks.filter((task) => task.status === 'executing').length)
  const { activeCount } = useRuns()
  const { resetDemo } = useMissionActions()

  function badgeFor(item: NavItem): { text: string; tone: Tone } | null {
    if (item.href === '/approvals' && pendingApprovals > 0) return { text: String(pendingApprovals), tone: 'warning' }
    if (item.href === '/tasks' && executing > 0) return { text: String(executing), tone: 'primary' }
    if (item.href === '/workspace' && activeCount > 0) return { text: 'live', tone: 'accent' }
    if (item.href === '/history' && activeCount > 0) return { text: String(activeCount), tone: 'accent' }
    return null
  }

  return (
    <div className="flex h-full flex-col gap-6 overflow-y-auto px-4 py-5">
      <Link
        href="/"
        onClick={onNavigate}
        className="group flex items-center gap-3 rounded-2xl px-2 py-1 outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="relative inline-flex size-10 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-linear-to-br from-primary/25 to-accent/10 shadow-[inset_0_1px_0_0_oklch(1_0_0/12%),0_0_28px_-10px_var(--accent)] transition-shadow duration-300 group-hover:shadow-[0_0_34px_-8px_var(--accent)]">
          <BrandMark className="size-7 text-foreground" />
        </span>
        <span className="leading-tight">
          <span className="block text-[15px] font-semibold tracking-tight">
            Mission<span className="text-accent">Zero</span>
          </span>
          <span className="block font-mono text-[9.5px] tracking-[0.2em] text-muted-foreground uppercase">
            Autonomous AI OS
          </span>
        </span>
      </Link>

      <nav aria-label="Primary" className="flex-1 space-y-6">
        {NAV_SECTIONS.map((section) => (
          <div key={section.label}>
            <Eyebrow className="block px-3 pb-2">{section.label}</Eyebrow>
            <ul className="space-y-0.5">
              {section.items.map((item) => {
                const active = isActivePath(pathname, item.href)
                const badge = badgeFor(item)
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'group relative isolate flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-ring',
                        active ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {active ? (
                        <motion.span
                          aria-hidden="true"
                          layoutId={reducedMotion ? undefined : `nav-pill-${pillId}`}
                          transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                          className="absolute inset-0 -z-10 rounded-xl border border-white/10 bg-linear-to-r from-primary/25 via-white/[0.06] to-accent/[0.08] shadow-[inset_0_1px_0_0_oklch(1_0_0/10%),0_10px_30px_-18px_var(--primary)]"
                        />
                      ) : (
                        <span
                          aria-hidden="true"
                          className="absolute inset-0 -z-10 rounded-xl bg-white/[0.035] opacity-0 transition-opacity duration-200 group-hover:opacity-100"
                        />
                      )}
                      {active ? (
                        <span
                          aria-hidden="true"
                          className="absolute top-1/2 left-0 h-5 w-[2px] -translate-y-1/2 rounded-full bg-linear-to-b from-accent to-primary shadow-[0_0_10px_1px_var(--accent)]"
                        />
                      ) : null}
                      <item.icon
                        aria-hidden="true"
                        className={cn(
                          'size-4 shrink-0 transition-colors',
                          active ? 'text-accent' : 'text-muted-foreground group-hover:text-foreground',
                        )}
                      />
                      <span className="flex-1 truncate">{item.label}</span>
                      <NavPendingIndicator />
                      {badge ? (
                        <span
                          className={cn(
                            'rounded-full border px-1.5 py-0.5 font-mono text-[9px] tracking-[0.12em] uppercase backdrop-blur-md',
                            toneSoft[badge.tone],
                          )}
                        >
                          {badge.text}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="glass-inset relative space-y-3 overflow-hidden rounded-2xl p-4">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-10 -right-8 size-28 rounded-full bg-primary/20 blur-2xl"
        />
        <div className="relative flex items-center gap-2">
          <span className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping-soft rounded-full bg-warning" />
            <span className="relative inline-flex size-2 rounded-full bg-warning" />
          </span>
          <span className="text-xs font-medium">Demo workspace</span>
        </div>
        <p className="relative text-xs leading-relaxed text-muted-foreground">
          Seeded tasks, files and approvals are sample data. Tasks you add, AI Workspace runs and generated files are saved
          to your workspace database — open Execution History to revisit any run.
        </p>
        <button
          type="button"
          onClick={resetDemo}
          className="relative inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] text-muted-foreground transition-colors outline-none hover:border-accent/35 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          <RotateCcw aria-hidden="true" className="size-3" />
          Reset demo data
        </button>
      </div>
    </div>
  )
}
