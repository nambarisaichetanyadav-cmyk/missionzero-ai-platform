import type { Tone } from '@/lib/types'
import { toneBar } from '@/lib/tone'
import { clamp } from '@/lib/format'
import { cn } from '@/lib/utils'

export function Progress({
  value,
  tone = 'primary',
  className,
  label,
}: {
  value: number
  tone?: Tone
  className?: string
  label?: string
}) {
  const pct = clamp(Math.round(value), 0, 100)
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      aria-label={label}
      className={cn(
        'h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06] shadow-[inset_0_1px_2px_0_oklch(0_0_0/50%)]',
        className,
      )}
    >
      <div
        className={cn(
          'h-full w-full origin-left rounded-full transition-transform duration-700 ease-out',
          toneBar[tone],
        )}
        style={{
          transform: `scaleX(${pct / 100})`,
          boxShadow: '0 0 14px 0 oklch(0.75 0.15 240 / 55%)',
        }}
      />
    </div>
  )
}
