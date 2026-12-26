'use client'

import { useEffect, useRef } from 'react'
import { animate, motion, useInView, useMotionValue, useReducedMotion, useTransform } from 'framer-motion'

/**
 * Counts a metric up once when it scrolls into view.
 * The motion value starts at the real value so server HTML and the first
 * client render match; the count-up is kicked off after hydration.
 */
export function AnimatedNumber({
  value,
  decimals = 0,
  suffix = '',
}: {
  value: number
  decimals?: number
  suffix?: string
}) {
  const ref = useRef<HTMLSpanElement>(null)
  const inView = useInView(ref, { once: true, margin: '-10% 0px' })
  const reducedMotion = useReducedMotion()
  const motionValue = useMotionValue(value)
  const text = useTransform(motionValue, (latest) => {
    const rounded = decimals > 0 ? latest.toFixed(decimals) : Math.round(latest).toLocaleString('en-US')
    return `${rounded}${suffix}`
  })

  useEffect(() => {
    if (reducedMotion) {
      motionValue.set(value)
      return
    }
    if (!inView) {
      motionValue.set(0)
      return
    }
    motionValue.set(0)
    const controls = animate(motionValue, value, { duration: 1.1, ease: [0.22, 1, 0.36, 1] })
    return () => controls.stop()
  }, [inView, value, motionValue, reducedMotion])

  return (
    <span ref={ref}>
      <motion.span>{text}</motion.span>
    </span>
  )
}
