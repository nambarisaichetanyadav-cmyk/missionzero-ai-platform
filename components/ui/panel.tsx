import { cn } from '@/lib/utils'

export function Panel({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      className={cn('glass relative rounded-xl text-card-foreground', className)}
      {...props}
    />
  )
}

export function Eyebrow({ className, ...props }: React.ComponentProps<'span'>) {
  return (
    <span
      className={cn('font-mono text-[10px] font-medium tracking-[0.14em] text-zinc-500 uppercase', className)}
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
      <div className="min-w-0 space-y-1">
        {eyebrow ? <Eyebrow className="block">{eyebrow}</Eyebrow> : null}
        <h2 className="text-[15.5px] font-semibold tracking-[-0.015em] text-white text-balance sm:text-[17px]">{title}</h2>
        {description ? <p className="text-[13px] leading-relaxed text-zinc-400 text-pretty">{description}</p> : null}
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
