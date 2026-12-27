'use client'

import dynamic from 'next/dynamic'
import { useEffect, useRef, useState } from 'react'
import { useInView } from 'framer-motion'
import { cn } from '@/lib/utils'
import { SceneBoundary } from './scene-boundary'
import { usePrefersReducedMotion } from './use-prefers-reduced-motion'
import { useWebGLSupport } from './use-webgl-support'

const CoreScene = dynamic(() => import('./core-scene').then((module) => module.CoreScene), { ssr: false })

/** Lightweight CSS core shown while the WebGL chunk loads, and for reduced-motion users. */
function CoreFallback({ active }: { active: boolean }) {
  return (
    <div className="absolute inset-0 grid place-items-center">
      <div className={cn('relative size-56 sm:size-64', active && 'animate-breathe')}>
        <span className="absolute inset-0 rounded-full border border-white/15" />
        <span className="absolute inset-0 rotate-45 rounded-full border border-positive/25 [transform:rotateX(62deg)]" />
        <span className="absolute inset-8 rounded-full border border-accent/25" />
        <span className="absolute inset-14 rounded-full bg-[radial-gradient(circle,var(--accent)_0%,var(--positive)_42%,transparent_74%)] opacity-30 blur-md" />
        <span className="absolute inset-[38%] rounded-full bg-white/90 shadow-[0_0_60px_18px_rgba(52,211,153,0.35)]" />
      </div>
    </div>
  )
}

/**
 * The MissionZero intelligence core. Heavy WebGL is code-split and only mounts
 * once the browser is idle and the element is on screen; rendering pauses
 * off-screen and falls back to a static core when motion is reduced.
 */
export function IntelligenceCore({
  active = false,
  className,
}: {
  active?: boolean
  className?: string
}) {
  const reducedMotion = usePrefersReducedMotion()
  const webgl = useWebGLSupport()
  const containerRef = useRef<HTMLDivElement>(null)
  const inView = useInView(containerRef, { margin: '180px' })
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => setReady(true), 140)
    return () => window.clearTimeout(timer)
  }, [])

  const fallback = <CoreFallback active={active} />

  return (
    <div ref={containerRef} aria-hidden="true" className={cn('relative', className)}>
      {ready && webgl && !reducedMotion ? (
        <SceneBoundary fallback={fallback}>
          <CoreScene active={active} paused={!inView} />
        </SceneBoundary>
      ) : (
        fallback
      )}
    </div>
  )
}
