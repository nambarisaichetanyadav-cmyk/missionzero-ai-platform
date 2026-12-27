import { Eyebrow } from '@/components/ui/panel'
import { cn } from '@/lib/utils'

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  align = 'end',
}: {
  eyebrow: string
  title: React.ReactNode
  description: React.ReactNode
  actions?: React.ReactNode
  align?: 'end' | 'start'
}) {
  return (
    <header
      className={cn(
        'mb-5 flex flex-col gap-4 border-b border-white/[0.075] pb-5 animate-rise',
        align === 'end' ? 'sm:flex-row sm:items-end sm:justify-between' : 'sm:flex-row sm:items-start sm:justify-between',
      )}
    >
      <div className="max-w-2xl space-y-1.5">
        <Eyebrow className="block text-[10px] tracking-[0.16em] text-zinc-400">{eyebrow}</Eyebrow>
        <h1 className="text-[1.75rem] font-semibold tracking-[-0.035em] text-white text-balance sm:text-[2.1rem] sm:leading-[1.1]">
          {title}
        </h1>
        <p className="text-[13.5px] leading-relaxed text-zinc-400 text-pretty">{description}</p>
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  )
}
