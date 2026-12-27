import type { LucideIcon } from 'lucide-react'
import { Eyebrow, Panel } from '@/components/ui/panel'
import { AnimatedNumber } from '@/components/visual/animated-number'
import { toneSoft } from '@/lib/tone'
import type { Tone } from '@/lib/types'
import { cn } from '@/lib/utils'

const TONE_HALO: Record<Tone, string> = {
  primary: 'bg-[radial-gradient(circle,var(--primary),transparent_70%)]',
  accent: 'bg-[radial-gradient(circle,var(--accent),transparent_70%)]',
  positive: 'bg-[radial-gradient(circle,var(--positive),transparent_70%)]',
  warning: 'bg-[radial-gradient(circle,var(--warning),transparent_70%)]',
  danger: 'bg-[radial-gradient(circle,var(--destructive),transparent_70%)]',
  neutral: 'bg-[radial-gradient(circle,var(--accent),transparent_70%)]',
}

const TONE_RULE: Record<Tone, string> = {
  primary: 'via-primary/60',
  accent: 'via-accent/60',
  positive: 'via-positive/60',
  warning: 'via-warning/60',
  danger: 'via-destructive/60',
  neutral: 'via-white/30',
}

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
      className="group overflow-hidden p-5 transition-all duration-300 animate-rise hover:-translate-y-0.5 hover:border-white/15 hover:shadow-[0_28px_68px_-38px_oklch(0_0_0/95%)]"
      style={{ animationDelay: `${delay}ms` }}
    >
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute -top-14 -right-10 size-36 rounded-full opacity-[0.07] blur-2xl transition-opacity duration-500 group-hover:opacity-28',
          TONE_HALO[tone],
        )}
      />
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute inset-x-5 bottom-0 h-px bg-linear-to-r from-transparent to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100',
          TONE_RULE[tone],
        )}
      />
      <div className="relative flex items-start justify-between gap-3">
        <Eyebrow className="text-muted-foreground/90">{label}</Eyebrow>
        <span
          aria-hidden="true"
          className={cn(
            'inline-flex size-8.5 shrink-0 items-center justify-center rounded-xl border shadow-[inset_0_1px_0_0_oklch(1_0_0/12%)] backdrop-blur-md transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-105',
            toneSoft[tone],
          )}
        >
          <Icon className="size-4" />
        </span>
      </div>
      <div className="relative mt-4 flex items-baseline gap-1.5">
        <span className="text-fade nums text-[2rem] leading-none font-medium tracking-[-0.03em] sm:text-[2.2rem]">
          {typeof value === 'number' ? <AnimatedNumber value={value} /> : value}
        </span>
        {unit ? <span className="text-xs font-medium text-muted-foreground">{unit}</span> : null}
      </div>
      {hint ? <p className="relative mt-2 text-xs leading-relaxed text-muted-foreground">{hint}</p> : null}
    </Panel>
  )
}
