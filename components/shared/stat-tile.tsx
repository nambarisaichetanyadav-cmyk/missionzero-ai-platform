import type { LucideIcon } from 'lucide-react'
import { Eyebrow, Panel } from '@/components/ui/panel'
import { AnimatedNumber } from '@/components/visual/animated-number'
import { toneSoft } from '@/lib/tone'
import type { Tone } from '@/lib/types'
import { cn } from '@/lib/utils'

export function StatTile({
  label,
  value,
  unit,
  hint,
  icon: Icon,
  tone = 'primary',
  delay = 0,
}: {
  label: string
  value: React.ReactNode
  unit?: string
  hint?: React.ReactNode
  icon: LucideIcon
  tone?: Tone
  delay?: number
}) {
  return (
    <Panel
      className="group overflow-hidden p-5 transition-all duration-300 animate-rise hover:-translate-y-0.5 hover:border-accent/25 hover:shadow-[0_30px_70px_-40px_oklch(0.845_0.138_205/55%)]"
      style={{ animationDelay: `${delay}ms` }}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-12 -right-10 size-32 rounded-full bg-[radial-gradient(circle,var(--primary),transparent_70%)] opacity-0 blur-2xl transition-opacity duration-500 group-hover:opacity-25"
      />
      <div className="relative flex items-start justify-between gap-3">
        <Eyebrow>{label}</Eyebrow>
        <span
          aria-hidden="true"
          className={cn(
            'inline-flex size-8 shrink-0 items-center justify-center rounded-xl border backdrop-blur-md transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-105',
            toneSoft[tone],
          )}
        >
          <Icon className="size-4" />
        </span>
      </div>
      <div className="relative mt-4 flex items-baseline gap-1.5">
        <span className="text-fade nums text-3xl font-medium tracking-tight sm:text-[2rem]">
          {typeof value === 'number' ? <AnimatedNumber value={value} /> : value}
        </span>
        {unit ? <span className="text-sm text-muted-foreground">{unit}</span> : null}
      </div>
      {hint ? <p className="relative mt-1.5 text-xs leading-relaxed text-muted-foreground">{hint}</p> : null}
    </Panel>
  )
}
