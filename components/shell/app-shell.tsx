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
    <div className="relative min-h-dvh bg-background lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:rounded-md focus:border focus:border-white/25 focus:bg-elevated focus:px-4 focus:py-2 focus:text-sm"
      >
        Skip to content
      </a>

      {/* Precision micro-dot grid (subtle Linear / Vercel canvas) */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="hud-grid absolute inset-0 opacity-55 [mask-image:radial-gradient(75%_55%_at_50%_0%,black,transparent_80%)]" />
      </div>

      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-sidebar-border bg-sidebar lg:flex">
        <SidebarPanel />
      </aside>

      <div className="flex min-w-0 flex-col">
        <Topbar initialStatus={initialStatus} onOpenNav={() => setNavOpen(true)} />
        <main id="main" className="mx-auto w-full max-w-[1440px] flex-1 px-4 pt-5 pb-14 sm:px-6 lg:px-8 lg:pt-6">
          <PageTransition>{children}</PageTransition>
        </main>
      </div>

      <Sheet open={navOpen} onClose={() => setNavOpen(false)} title="Navigation" eyebrow="MissionZero">
        <SidebarPanel onNavigate={() => setNavOpen(false)} />
      </Sheet>
    </div>
  )
}
