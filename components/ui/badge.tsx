import type { Tone } from '@/lib/types'
import { toneDot, toneSoft } from '@/lib/tone'
import { cn } from '@/lib/utils'

export function Badge({
  tone = 'neutral',
  dot = false,
  pulse = false,
  className,
  children,
}: {
  tone?: Tone
  dot?: boolean
  pulse?: boolean
  className?: string
  children: React.ReactNode
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-medium tracking-[0.14em] whitespace-nowrap uppercase backdrop-blur-md',
        toneSoft[tone],
        className,
      )}
    >
      {dot ? (
        <span className="relative flex size-1.5">
          {pulse ? <span className={cn('absolute inline-flex size-full animate-ping-soft rounded-full', toneDot[tone])} /> : null}
          <span className={cn('relative inline-flex size-1.5 rounded-full', toneDot[tone])} />
        </span>
      ) : null}
      {children}
    </span>
  )
}

export function ToneDot({ tone = 'neutral', className }: { tone?: Tone; className?: string }) {
  return <span aria-hidden="true" className={cn('inline-flex size-2 shrink-0 rounded-full', toneDot[tone], className)} />
}
