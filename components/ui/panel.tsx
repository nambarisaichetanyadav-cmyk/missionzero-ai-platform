import { cn } from '@/lib/utils'

export function Panel({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'glass relative rounded-2xl text-card-foreground before:pointer-events-none before:absolute before:inset-x-6 before:top-0 before:h-px before:bg-linear-to-r before:from-transparent before:via-white/14 before:to-transparent',
        className,
      )}
      {...props}
    />
  )
}

export function Eyebrow({ className, ...props }: React.ComponentProps<'span'>) {
  return (
    <span
      className={cn('font-mono text-[10px] font-medium tracking-[0.2em] text-muted-foreground uppercase', className)}
      {...props}
    />
  )
}

export function PanelHeading({
  eyebrow,
  title,
  description,
  action,
  className,
}: {
  eyebrow?: string
  title: React.ReactNode
  description?: React.ReactNode
  action?: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex items-start justify-between gap-4', className)}>
      <div className="min-w-0 space-y-1.5">
        {eyebrow ? (
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="h-[3px] w-4 rounded-full bg-linear-to-r from-accent to-primary/80" />
            <Eyebrow className="text-muted-foreground/90">{eyebrow}</Eyebrow>
          </span>
        ) : null}
        <h2 className="text-base font-medium tracking-tight text-balance sm:text-lg">{title}</h2>
        {description ? <p className="text-sm leading-relaxed text-muted-foreground text-pretty">{description}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  )
}

export function Divider({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn('h-px w-full bg-border', className)} />
}

export function Notice({
  icon,
  children,
  className,
  tone = 'neutral',
}: {
  icon?: React.ReactNode
  children: React.ReactNode
  className?: string
  tone?: 'neutral' | 'accent' | 'warning'
}) {
  const toneClass =
    tone === 'accent'
      ? 'border-accent/25 bg-accent/8 text-accent'
      : tone === 'warning'
        ? 'border-warning/25 bg-warning/8 text-warning'
        : 'border-border bg-elevated/35 text-muted-foreground'
  return (
    <div
      className={cn(
        'flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed backdrop-blur-md [&_svg]:mt-0.5 [&_svg]:size-3.5 [&_svg]:shrink-0',
        toneClass,
        className,
      )}
    >
      {icon}
      <div className="min-w-0">{children}</div>
    </div>
  )
}
