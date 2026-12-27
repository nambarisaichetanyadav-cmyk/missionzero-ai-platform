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
      className="group overflow-hidden p-4.5 transition-colors duration-150 animate-rise hover:border-white/20 hover:bg-[#131317]"
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="flex items-start justify-between gap-3">
        <Eyebrow className="text-zinc-400">{label}</Eyebrow>
        <span
          aria-hidden="true"
          className={cn(
            'inline-flex size-7.5 shrink-0 items-center justify-center rounded-lg border',
            toneSoft[tone],
          )}
        >
          <Icon className="size-3.5" />
        </span>
      </div>
      <div className="mt-3.5 flex items-baseline gap-1.5">
        <span className="nums text-[2rem] leading-none font-semibold tracking-[-0.04em] text-white sm:text-[2.25rem]">
          {typeof value === 'number' ? <AnimatedNumber value={value} /> : value}
        </span>
        {unit ? <span className="text-xs font-medium text-zinc-500">{unit}</span> : null}
      </div>
      {hint ? <p className="mt-2 text-xs leading-relaxed text-zinc-400">{hint}</p> : null}
    </Panel>
  )
}
