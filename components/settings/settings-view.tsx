'use client'

import { SignOutButton, useUser } from '@clerk/nextjs'
import Link from 'next/link'
import useSWR from 'swr'
import { ArrowUpRight, Cpu, Lock, LogOut, Route, Search, ShieldCheck, Sparkles, User } from 'lucide-react'
import { PageHeader } from '@/components/shell/page-header'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Notice, Panel, PanelHeading } from '@/components/ui/panel'
import { fetchIntegrationStatus } from '@/lib/integrations/status-client'
import type { IntegrationStatus } from '@/lib/integrations/types'

export function SettingsView({ initialStatus }: { initialStatus: IntegrationStatus }) {
  const { user, isLoaded } = useUser()
  const { data } = useSWR<IntegrationStatus>('/api/system/status', fetchIntegrationStatus, {
    fallbackData: initialStatus,
    revalidateOnFocus: true,
  })
  const status = data ?? initialStatus

  const fullName = user?.fullName || user?.firstName || user?.username || 'Signed-in user'
  const primaryEmail = user?.primaryEmailAddress?.emailAddress ?? 'No primary email'

  return (
    <>
      <PageHeader
        eyebrow="Settings"
        title="Account, privacy & AI provider status."
        description="Inspect your Clerk account, live server-side AI integration readiness, and workspace isolation guarantees. Secret API keys never leave the server."
        actions={
          <Badge tone={status.mode === 'connected' ? 'positive' : 'warning'} dot>
            {status.mode === 'connected' ? 'Providers live' : 'Check configuration'}
          </Badge>
        }
      />

      <div className="space-y-5">
        <Panel className="p-5 sm:p-6">
          <PanelHeading
            eyebrow="Account"
            title="Signed-in profile"
            description="Managed securely by Clerk authentication."
          />
          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/[0.08] bg-[#09090c] p-4">
            <div className="flex min-w-0 items-center gap-3.5">
              {user?.imageUrl ? (
                <img
                  src={user.imageUrl}
                  alt={fullName}
                  className="size-11 rounded-full border border-white/15 object-cover"
                />
              ) : (
                <span className="inline-flex size-11 items-center justify-center rounded-full border border-white/15 bg-zinc-900 text-zinc-300">
                  <User className="size-5" aria-hidden="true" />
                </span>
              )}
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-white">
                  {isLoaded ? fullName : 'Loading account…'}
                </p>
                <p className="truncate text-xs text-zinc-400">
                  {isLoaded ? primaryEmail : ''}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <SignOutButton>
                <Button variant="glass" size="sm">
                  <LogOut />
                  Sign out
                </Button>
              </SignOutButton>
            </div>
          </div>
        </Panel>

        <Panel className="p-5 sm:p-6">
          <PanelHeading
            eyebrow="Integrations"
            title="Live server-side services"
            description="Shows presence of required environment variable names only — values are never exposed."
            action={
              <Link href="/collaboration" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
                AI Collaboration
                <ArrowUpRight />
              </Link>
            }
          />
          <div className="mt-5 grid gap-3 md:grid-cols-2">
            {status.services.map((service) => (
              <div key={service.id} className="rounded-xl border border-white/[0.08] bg-[#09090c] p-4">
                <div className="flex items-start justify-between gap-3">
                  <span className="flex items-center gap-2.5 text-sm font-medium text-white">
                    <span
                      aria-hidden="true"
                      className="inline-flex size-8 items-center justify-center rounded-lg border border-white/10 bg-zinc-900 text-zinc-300"
                    >
                      {service.id === 'gemini' ? (
                        <Sparkles className="size-4" />
                      ) : service.id === 'sarvam' ? (
                        <Route className="size-4" />
                      ) : service.id === 'tavily' ? (
                        <Search className="size-4" />
                      ) : (
                        <Cpu className="size-4" />
                      )}
                    </span>
                    {service.name}
                  </span>
                  <Badge tone={service.configured ? 'positive' : 'warning'} dot>
                    {service.configured ? 'Configured' : 'Missing'}
                  </Badge>
                </div>
                <p className="mt-2.5 text-xs leading-relaxed text-zinc-400">{service.role}</p>
                <p className="mt-2 font-mono text-[10px] tracking-[0.1em] text-zinc-500 uppercase">
                  Env name · {service.envVar}
                </p>
              </div>
            ))}
          </div>
          <Notice className="mt-4">{status.note}</Notice>
        </Panel>

        <Panel className="p-5 sm:p-6">
          <PanelHeading
            eyebrow="Security & Privacy"
            title="Multi-user data isolation"
            description="Every database query and API route enforces your authenticated Clerk user ID."
          />
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-white/[0.08] bg-[#09090c] p-4">
              <ShieldCheck className="size-4 text-positive" aria-hidden="true" />
              <p className="mt-2 text-xs font-medium text-white">Private database scope</p>
              <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                Missions, tasks, chats, files, focus sprints, and approvals are scoped strictly to your Clerk account in Neon Postgres.
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-[#09090c] p-4">
              <Lock className="size-4 text-accent" aria-hidden="true" />
              <p className="mt-2 text-xs font-medium text-white">Server-only AI keys</p>
              <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                Sarvam AI, Gemini, and Tavily calls execute exclusively inside Node.js route handlers on the server.
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-[#09090c] p-4">
              <Cpu className="size-4 text-primary" aria-hidden="true" />
              <p className="mt-2 text-xs font-medium text-white">Zero fabricated data</p>
              <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                Legacy rows without an owner remain hidden. Analytics and files reflect only real persisted records.
              </p>
            </div>
          </div>
        </Panel>
      </div>
    </>
  )
}
