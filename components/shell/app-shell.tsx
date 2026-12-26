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
    <div className="relative min-h-svh lg:grid lg:grid-cols-[272px_minmax(0,1fr)]">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:rounded-full focus:border focus:border-accent/40 focus:bg-elevated focus:px-4 focus:py-2 focus:text-sm"
      >
        Skip to content
      </a>

      {/* Ambient command-deck lighting: a faint HUD grid and slow scan sweep */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="hud-grid absolute inset-0 opacity-40 [mask-image:radial-gradient(85%_65%_at_50%_0%,black,transparent_80%)]" />
        <div className="absolute inset-x-0 top-0 h-24 animate-scan bg-linear-to-b from-transparent via-accent/[0.045] to-transparent" />
        <div className="absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_10%,transparent_45%,oklch(0.06_0.01_266/70%)_100%)]" />
      </div>

      <aside className="sticky top-0 hidden h-svh flex-col border-r border-sidebar-border bg-sidebar/65 backdrop-blur-2xl lg:flex">
        <SidebarPanel />
      </aside>

      <div className="flex min-w-0 flex-col">
        <Topbar initialStatus={initialStatus} onOpenNav={() => setNavOpen(true)} />
        <main id="main" className="mx-auto w-full max-w-[1480px] flex-1 px-4 pt-6 pb-16 sm:px-6 lg:px-8 lg:pt-8">
          <PageTransition>{children}</PageTransition>
        </main>
      </div>

      <Sheet open={navOpen} onClose={() => setNavOpen(false)} title="Navigation" eyebrow="MissionZero">
        <SidebarPanel onNavigate={() => setNavOpen(false)} />
      </Sheet>
    </div>
  )
}
