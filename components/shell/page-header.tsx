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
        'flex flex-col gap-5 pb-7 animate-rise',
        align === 'end' ? 'sm:flex-row sm:items-end sm:justify-between' : 'sm:flex-row sm:items-start sm:justify-between',
      )}
    >
      <div className="max-w-2xl space-y-2.5">
        <span className="flex items-center gap-2.5">
          <span aria-hidden="true" className="h-px w-6 bg-linear-to-r from-accent to-transparent" />
          <Eyebrow className="block text-accent/85">{eyebrow}</Eyebrow>
        </span>
        <h1 className="text-fade text-3xl font-medium tracking-tight text-balance sm:text-[2.6rem] sm:leading-[1.06]">
          {title}
        </h1>
        <p className="text-sm leading-relaxed text-muted-foreground text-pretty sm:text-[0.9375rem]">{description}</p>
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  )
}
