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
    <div className="flex h-full flex-col gap-5 overflow-y-auto px-3 py-4">
      <Link
        href="/"
        onClick={onNavigate}
        className="group flex items-center gap-2.5 rounded-lg px-2 py-1.5 transition-colors outline-none hover:bg-white/[0.04] focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="relative inline-flex size-8.5 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-zinc-950 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition-colors group-hover:border-white/30">
          <BrandMark className="size-5 text-white" />
        </span>
        <span className="leading-tight">
          <span className="block text-[14.5px] font-semibold tracking-[-0.02em] text-white">
            MissionZero
          </span>
          <span className="block font-mono text-[9px] tracking-[0.14em] text-zinc-500 uppercase">
            Carbon OS
          </span>
        </span>
      </Link>

      <div aria-hidden="true" className="mx-2 h-px bg-white/[0.07]" />

      <nav aria-label="Primary" className="flex-1 space-y-5">
        {NAV_SECTIONS.map((section) => (
          <div key={section.label}>
            <Eyebrow className="block px-2.5 pb-1.5 text-[9.5px] tracking-[0.14em] text-zinc-500">{section.label}</Eyebrow>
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
                        'group relative isolate flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-ring',
                        active ? 'text-white' : 'text-zinc-400 hover:text-zinc-100',
                      )}
                    >
                      {active ? (
                        <motion.span
                          aria-hidden="true"
                          layoutId={reducedMotion ? undefined : `nav-pill-${pillId}`}
                          transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                          className="absolute inset-0 -z-10 rounded-lg border border-white/12 bg-zinc-900"
                        />
                      ) : (
                        <span
                          aria-hidden="true"
                          className="absolute inset-0 -z-10 rounded-lg bg-white/[0.04] opacity-0 transition-opacity duration-150 group-hover:opacity-100"
                        />
                      )}
                      {active ? (
                        <span
                          aria-hidden="true"
                          className="absolute top-1/2 left-0 h-4 w-[2px] -translate-y-1/2 rounded-full bg-positive"
                        />
                      ) : null}
                      <item.icon
                        aria-hidden="true"
                        className={cn(
                          'size-4 shrink-0 transition-colors',
                          active ? 'text-positive' : 'text-zinc-500 group-hover:text-zinc-200',
                        )}
                      />
                      <span className="flex-1 truncate">{item.label}</span>
                      <NavPendingIndicator />
                      {badge ? (
                        <span
                          className={cn(
                            'rounded-md border px-1.5 py-0.5 font-mono text-[9px] font-medium tracking-[0.08em] uppercase',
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

      <div className="space-y-1.5 rounded-xl border border-white/[0.08] bg-[#0f0f12] p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5">
            <ShieldCheck aria-hidden="true" className="size-3.5 text-positive" />
            <span className="text-xs font-medium text-zinc-100">Private workspace</span>
          </span>
          <span className="rounded border border-positive/30 bg-positive/10 px-1.5 py-px font-mono text-[8.5px] font-medium tracking-[0.1em] text-positive uppercase">
            Live
          </span>
        </div>
        <p className="text-[11px] leading-relaxed text-zinc-400">
          Isolated per user in Neon Postgres. Your chats, missions, and files stay private.
        </p>
      </div>
    </div>
  )
}
