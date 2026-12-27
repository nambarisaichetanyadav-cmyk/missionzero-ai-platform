'use client'

import { useState } from 'react'
import { Sheet } from '@/components/ui/overlay'
import { PageTransition } from '@/components/visual/page-transition'
import type { IntegrationStatus } from '@/lib/integrations/types'
import { SidebarPanel } from './sidebar'
import { Topbar } from './topbar'

export function AppShell({
  children,
  initialStatus,
}: {
  children: React.ReactNode
  initialStatus: IntegrationStatus
}) {
  const [navOpen, setNavOpen] = useState(false)

  return (
    <div className="relative min-h-dvh lg:grid lg:grid-cols-[268px_minmax(0,1fr)]">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:rounded-full focus:border focus:border-accent/40 focus:bg-elevated focus:px-4 focus:py-2 focus:text-sm"
      >
        Skip to content
      </a>

      {/* Ambient obsidian command-deck lighting: faint HUD grid, subtle grain and slow scan sweep */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="hud-grid absolute inset-0 opacity-45 [mask-image:radial-gradient(88%_68%_at_50%_0%,black,transparent_82%)]" />
        <div className="grain-overlay absolute inset-0" />
        <div className="absolute inset-x-0 top-0 h-28 animate-scan bg-linear-to-b from-transparent via-accent/[0.04] to-transparent" />
        <div className="absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_10%,transparent_44%,oklch(0.04_0.01_268/78%)_100%)]" />
      </div>

      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-sidebar-border bg-sidebar/72 backdrop-blur-2xl lg:flex">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-0 right-0 h-48 w-px bg-linear-to-b from-accent/35 via-primary/20 to-transparent"
        />
        <SidebarPanel />
      </aside>

      <div className="flex min-w-0 flex-col">
        <Topbar initialStatus={initialStatus} onOpenNav={() => setNavOpen(true)} />
        <main id="main" className="mx-auto w-full max-w-[1480px] flex-1 px-4 pt-5 pb-14 sm:px-6 lg:px-8 lg:pt-7">
          <PageTransition>{children}</PageTransition>
        </main>
      </div>

      <Sheet open={navOpen} onClose={() => setNavOpen(false)} title="Navigation" eyebrow="MissionZero">
        <SidebarPanel onNavigate={() => setNavOpen(false)} />
      </Sheet>
    </div>
  )
}
