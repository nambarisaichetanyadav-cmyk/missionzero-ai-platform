'use client'

import dynamic from 'next/dynamic'
import { useEffect, useRef, useState } from 'react'
import { useInView } from 'framer-motion'
import { Progress } from '@/components/ui/progress'
import {
  NETWORK_IDENTITY,
  NETWORK_STATE_LABEL,
  networkIsActive,
  type NetworkAgentId,
  type NetworkNode,
} from '@/lib/agent-network'
import type { Tone } from '@/lib/types'
import { cn } from '@/lib/utils'
import { SceneBoundary } from './scene-boundary'
import type { NetworkLabelRefs } from './agent-network-scene'
import { usePrefersReducedMotion } from './use-prefers-reduced-motion'
import { useWebGLSupport } from './use-webgl-support'

const NetworkScene = dynamic(() => import('./agent-network-scene').then((module) => module.NetworkScene), {
  ssr: false,
})

const STATE_TONE: Record<NetworkNode['state'], { dot: string; text: string; tone: Tone }> = {
  executing: { dot: 'bg-accent', text: 'text-accent', tone: 'accent' },
  queued: { dot: 'bg-primary', text: 'text-primary', tone: 'primary' },
  done: { dot: 'bg-positive', text: 'text-positive', tone: 'positive' },
  idle: { dot: 'bg-muted-foreground/50', text: 'text-muted-foreground', tone: 'neutral' },
  error: { dot: 'bg-destructive', text: 'text-destructive', tone: 'danger' },
}

/** Static, readable network for reduced-motion users, no-WebGL devices and while the 3D chunk loads. */
function StaticNetwork({ nodes }: { nodes: NetworkNode[] }) {
  const orchestrator = nodes.find((node) => node.id === 'orchestrator')
  const agents = nodes.filter((node) => node.id !== 'orchestrator')

  return (
    <div className="absolute inset-0 grid place-items-center p-4">
      <div className="flex w-full max-w-lg flex-col items-center gap-3">
        {orchestrator ? (
          <div className="glass-inset flex items-center gap-2 rounded-full px-4 py-2">
            <span className={cn('size-2 rounded-full', STATE_TONE[orchestrator.state].dot)} />
            <span className="font-mono text-[10px] tracking-[0.18em] uppercase">{orchestrator.short}</span>
          </div>
        ) : null}
        <span aria-hidden="true" className="h-6 w-px bg-linear-to-b from-primary/70 to-accent/40" />
        <div className="grid w-full grid-cols-3 gap-2">
          {agents.map((node) => (
            <div key={node.id} className="glass-inset flex flex-col items-center gap-1.5 rounded-xl px-2 py-3 text-center">
              <span className={cn('size-2 rounded-full', STATE_TONE[node.state].dot)} />
              <span className="font-mono text-[9px] tracking-[0.14em] uppercase">{node.short}</span>
              <span className={cn('font-mono text-[9px] tracking-[0.1em] uppercase', STATE_TONE[node.state].text)}>
                {NETWORK_STATE_LABEL[node.state]}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

/**
 * Interactive 3D view of the Orchestrator and its three specialist agents.
 * Every status comes from real task, mission or run state passed in by the caller.
 */
export function AgentNetwork({
  nodes,
  className,
  label = 'Live agent network',
}: {
  nodes: NetworkNode[]
  className?: string
  label?: string
}) {
  const reducedMotion = usePrefersReducedMotion()
  const webgl = useWebGLSupport()
  const containerRef = useRef<HTMLDivElement>(null)
  const labelRefs = useRef<Partial<Record<NetworkAgentId, HTMLDivElement | null>>>({})
  const inView = useInView(containerRef, { margin: '180px' })
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => setReady(true), 120)
    return () => window.clearTimeout(timer)
  }, [])

  const showScene = ready && webgl && !reducedMotion
  const fallback = <StaticNetwork nodes={nodes} />

  return (
    <div ref={containerRef} className={cn('relative isolate overflow-hidden', className)}>
      <div aria-hidden="true" className="absolute inset-0">
        <div className="hud-grid pointer-events-none absolute inset-0 opacity-50 [mask-image:radial-gradient(75%_75%_at_50%_45%,black,transparent_78%)]" />
        <span className="pointer-events-none absolute top-1/2 left-1/2 size-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,var(--primary)_0%,transparent_70%)] opacity-15 blur-2xl" />
        {showScene ? (
          <SceneBoundary fallback={fallback}>
            <NetworkScene nodes={nodes} paused={!inView} labelRefs={labelRefs as NetworkLabelRefs} />
          </SceneBoundary>
        ) : (
          fallback
        )}

        {showScene ? (
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {nodes.map((node) => {
              const stateMeta = STATE_TONE[node.state]
              return (
                <div
                  key={node.id}
                  ref={(element) => {
                    labelRefs.current[node.id] = element
                  }}
                  style={{ opacity: 0 }}
                  className="absolute top-0 left-0 will-change-transform"
                >
                  <div className="flex items-center gap-1.5 rounded-full border border-white/10 bg-background/70 px-2.5 py-1 whitespace-nowrap backdrop-blur-md">
                    <span className="relative flex size-1.5">
                      {node.state === 'executing' ? (
                        <span
                          className={cn('absolute inline-flex size-full animate-ping-soft rounded-full', stateMeta.dot)}
                        />
                      ) : null}
                      <span className={cn('relative inline-flex size-1.5 rounded-full', stateMeta.dot)} />
                    </span>
                    <span className="font-mono text-[9px] font-medium tracking-[0.16em] text-foreground/90 uppercase">
                      {node.short}
                    </span>
                    <span className="hidden font-mono text-[9px] tracking-[0.12em] text-muted-foreground uppercase sm:inline">
                      {NETWORK_STATE_LABEL[node.state]}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        ) : null}
      </div>

      <ul className="sr-only" aria-label={label}>
        {nodes.map((node) => (
          <li key={node.id}>
            {node.name} — {NETWORK_STATE_LABEL[node.state]}. {node.detail}
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Compact, accessible status list that mirrors the 3D network nodes. */
export function NetworkLegend({ nodes, className }: { nodes: NetworkNode[]; className?: string }) {
  return (
    <ul className={cn('grid gap-2 sm:grid-cols-2', className)}>
      {nodes.map((node) => {
        const stateMeta = STATE_TONE[node.state]
        const identity = NETWORK_IDENTITY[node.id]
        return (
          <li key={node.id} className="glass-inset min-w-0 rounded-xl px-3 py-2.5">
            <div className="flex items-center gap-2">
              <span className="relative flex size-2 shrink-0">
                {node.state === 'executing' ? (
                  <span className={cn('absolute inline-flex size-full animate-ping-soft rounded-full', stateMeta.dot)} />
                ) : null}
                <span className={cn('relative inline-flex size-2 rounded-full', stateMeta.dot)} />
              </span>
              <span className="min-w-0 flex-1 truncate text-xs font-medium">{node.name}</span>
              <span className={cn('shrink-0 font-mono text-[9px] tracking-[0.14em] uppercase', stateMeta.text)}>
                {NETWORK_STATE_LABEL[node.state]}
              </span>
            </div>
            <p className="mt-1 truncate pl-4 text-[11px] leading-relaxed text-muted-foreground">
              {node.detail || identity.role}
            </p>
            {node.state === 'executing' ? (
              <Progress
                value={node.progress}
                tone={stateMeta.tone}
                className="mt-2 ml-4 h-0.5 w-[calc(100%-1rem)]"
                label={`${node.name} progress`}
              />
            ) : null}
          </li>
        )
      })}
    </ul>
  )
}

export { networkIsActive }
