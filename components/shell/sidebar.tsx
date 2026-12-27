'use client'

import { useId } from 'react'
import Link, { useLinkStatus } from 'next/link'
import { usePathname } from 'next/navigation'
import { motion, useReducedMotion } from 'framer-motion'
import { ShieldCheck } from 'lucide-react'
import { useMissionState } from '@/components/providers/mission-provider'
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

  function badgeFor(item: NavItem): { text: string; tone: Tone } | null {
    if (item.href === '/approvals' && pendingApprovals > 0) return { text: String(pendingApprovals), tone: 'warning' }
    if (item.href === '/tasks' && executing > 0) return { text: String(executing), tone: 'primary' }
    if (item.href === '/workspace' && activeCount > 0) return { text: 'live', tone: 'accent' }
    if (item.href === '/history' && activeCount > 0) return { text: String(activeCount), tone: 'accent' }
    return null
  }

  return (
    <div className="flex h-full flex-col gap-5 overflow-y-auto px-3.5 py-4.5">
      <Link
        href="/"
        onClick={onNavigate}
        className="group flex items-center gap-3 rounded-2xl px-2 py-1.5 transition-colors outline-none hover:bg-white/[0.025] focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="relative inline-flex size-10 shrink-0 items-center justify-center rounded-2xl border border-white/12 bg-linear-to-br from-primary/30 via-primary/15 to-accent/15 shadow-[inset_0_1px_0_0_oklch(1_0_0/18%),0_0_30px_-10px_var(--accent)] transition-all duration-300 group-hover:scale-[1.03] group-hover:border-accent/35 group-hover:shadow-[0_0_36px_-8px_var(--accent)]">
          <BrandMark className="size-6.5 text-foreground" />
        </span>
        <span className="leading-tight">
          <span className="block text-[15.5px] font-semibold tracking-tight">
            Mission<span className="text-accent glow-accent">Zero</span>
          </span>
          <span className="block font-mono text-[9px] tracking-[0.22em] text-muted-foreground uppercase">
            Autonomous AI OS
          </span>
        </span>
      </Link>

      <div aria-hidden="true" className="mx-2 h-px bg-linear-to-r from-white/10 via-white/[0.04] to-transparent" />

      <nav aria-label="Primary" className="flex-1 space-y-5">
        {NAV_SECTIONS.map((section) => (
          <div key={section.label}>
            <Eyebrow className="block px-3 pb-2 text-[9.5px] text-muted-foreground/80">{section.label}</Eyebrow>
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
                        'group relative isolate flex items-center gap-3 rounded-xl px-3 py-2 text-[13.5px] font-medium transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-ring',
                        active ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {active ? (
                        <motion.span
                          aria-hidden="true"
                          layoutId={reducedMotion ? undefined : `nav-pill-${pillId}`}
                          transition={{ type: 'spring', stiffness: 440, damping: 36 }}
                          className="absolute inset-0 -z-10 rounded-xl border border-white/10 bg-linear-to-r from-primary/26 via-white/[0.055] to-accent/[0.09] shadow-[inset_0_1px_0_0_oklch(1_0_0/12%),0_10px_28px_-18px_var(--primary)]"
                        />
                      ) : (
                        <span
                          aria-hidden="true"
                          className="absolute inset-0 -z-10 rounded-xl border border-transparent bg-white/[0.035] opacity-0 transition-all duration-200 group-hover:border-white/[0.06] group-hover:opacity-100"
                        />
                      )}
                      {active ? (
                        <span
                          aria-hidden="true"
                          className="absolute top-1/2 left-0 h-5 w-[2.5px] -translate-y-1/2 rounded-full bg-linear-to-b from-accent via-accent to-primary shadow-[0_0_12px_1px_var(--accent)]"
                        />
                      ) : null}
                      <item.icon
                        aria-hidden="true"
                        className={cn(
                          'size-[17px] shrink-0 transition-all duration-200',
                          active ? 'text-accent' : 'text-muted-foreground group-hover:translate-x-[1px] group-hover:text-foreground',
                        )}
                      />
                      <span className="flex-1 truncate">{item.label}</span>
                      <NavPendingIndicator />
                      {badge ? (
                        <span
                          className={cn(
                            'rounded-full border px-1.5 py-0.5 font-mono text-[9px] font-medium tracking-[0.12em] uppercase backdrop-blur-md',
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

      <div className="glass-inset relative space-y-2 overflow-hidden rounded-2xl p-3.5">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-10 -right-8 size-28 rounded-full bg-positive/16 blur-2xl"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-4 top-0 h-px bg-linear-to-r from-transparent via-positive/45 to-transparent"
        />
        <div className="relative flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <ShieldCheck aria-hidden="true" className="size-3.5 text-positive" />
            <span className="text-xs font-medium text-foreground">Private workspace</span>
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-positive/25 bg-positive/10 px-1.5 py-0.5 font-mono text-[8.5px] tracking-[0.12em] text-positive uppercase">
            <span className="size-1 rounded-full bg-positive" aria-hidden="true" />
            Isolated
          </span>
        </div>
        <p className="relative text-[11.5px] leading-relaxed text-muted-foreground">
          Chats, tasks, missions and generated files are scoped privately to your account in Neon Postgres.
        </p>
      </div>
    </div>
  )
}
