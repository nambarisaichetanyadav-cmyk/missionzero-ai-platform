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
        'flex flex-col gap-4 pb-6 animate-rise',
        align === 'end' ? 'sm:flex-row sm:items-end sm:justify-between' : 'sm:flex-row sm:items-start sm:justify-between',
      )}
    >
      <div className="max-w-2xl space-y-2">
        <span className="flex items-center gap-2.5">
          <span aria-hidden="true" className="h-[1.5px] w-6 rounded-full bg-linear-to-r from-accent to-primary/40" />
          <Eyebrow className="block text-accent/90">{eyebrow}</Eyebrow>
        </span>
        <h1 className="text-fade text-[1.85rem] font-medium tracking-[-0.025em] text-balance sm:text-[2.45rem] sm:leading-[1.06]">
          {title}
        </h1>
        <p className="text-sm leading-relaxed text-muted-foreground text-pretty sm:text-[0.92rem]">{description}</p>
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  )
}
