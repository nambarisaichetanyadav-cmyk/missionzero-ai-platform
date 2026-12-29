'use client'

import { UserButton } from '@clerk/nextjs'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ChevronRight, Menu, Plus } from 'lucide-react'
import useSWR from 'swr'
import { Button, buttonVariants } from '@/components/ui/button'
import { fetchIntegrationStatus } from '@/lib/integrations/status-client'
import type { IntegrationStatus } from '@/lib/integrations/types'
import { cn } from '@/lib/utils'
import { isActivePath, NAV_ITEMS } from './nav'

export function Topbar({
  onOpenNav,
  initialStatus,
}: {
  onOpenNav: () => void
  initialStatus: IntegrationStatus
}) {
  const pathname = usePathname()
  const current = NAV_ITEMS.find((item) => isActivePath(pathname, item.href)) ?? NAV_ITEMS[0]
  const { data, error } = useSWR<IntegrationStatus>('/api/system/status', fetchIntegrationStatus, {
    // The server renders the real status into the first HTML response, so the pill
    // never shows a placeholder. SWR keeps that value if a later refresh fails.
    fallbackData: initialStatus,
    revalidateOnFocus: false,
    dedupingInterval: 60_000,
    refreshInterval: (latest) => (latest?.mode === 'connected' ? 0 : 15_000),
    errorRetryInterval: 5_000,
  })
  const status = data ?? initialStatus

  const environment = status.providers.environment
  const statusLabel =
    environment === 'duet'
      ? 'Gemini × Sarvam collaborating'
      : environment === 'gemini-only'
        ? 'Gemini AI · working solo'
        : environment === 'sarvam-only'
          ? 'Sarvam AI · working solo'
          : status.planner === 'langgraph'
            ? 'LangGraph connected'
            : 'AI providers not configured'
  const connected = status.mode === 'connected'

  return (
    <header className="glass-chrome sticky top-0 z-30">
      <div className="mx-auto flex h-13 w-full max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-2.5">
          <Button variant="ghost" size="icon-sm" className="lg:hidden" aria-label="Open navigation" onClick={onOpenNav}>
            <Menu />
          </Button>
          <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2">
            <span className="hidden font-mono text-[10px] tracking-[0.14em] text-zinc-500 uppercase sm:inline">
              MissionZero
            </span>
            <ChevronRight aria-hidden="true" className="hidden size-3 text-zinc-600 sm:inline" />
            <span className="truncate text-[13.5px] font-medium text-zinc-100">{current.label}</span>
            <span className="hidden text-xs text-zinc-500 xl:inline">/ {current.hint}</span>
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Link
            href="/collaboration"
            className="hidden h-8 shrink-0 items-center gap-2 rounded-md border border-white/10 bg-[#121216] px-2.5 text-xs whitespace-nowrap text-zinc-300 transition-colors hover:border-white/25 hover:text-white focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:inline-flex"
            title={error ? 'Live refresh failed — showing the status reported by the server.' : status.note}
          >
            <span className="relative flex size-1.5" aria-hidden="true">
              {connected ? (
                <span className="absolute inline-flex size-full animate-ping-soft rounded-full bg-positive" />
              ) : null}
              <span className={cn('relative inline-flex size-1.5 rounded-full', connected ? 'bg-positive' : 'bg-warning')} />
            </span>
            <span>{statusLabel}</span>
          </Link>
          <Link href="/workspace" className={cn(buttonVariants({ size: 'sm' }), 'h-8 px-3')}>
            <Plus />
            <span>New mission</span>
          </Link>
          <span aria-hidden="true" className="hidden h-5 w-px bg-white/10 sm:inline-block" />
          <div className="flex items-center rounded-full ring-1 ring-white/15 transition-shadow hover:ring-white/35">
            <UserButton />
          </div>
        </div>
      </div>
    </header>
  )
}
