'use client'

import { ChevronDown, Search } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface SegmentedOption<T extends string> {
  value: T
  label: string
  count?: number
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className,
}: {
  options: SegmentedOption<T>[]
  value: T
  onChange: (value: T) => void
  ariaLabel: string
  className?: string
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn(
        'glass inline-flex max-w-full flex-wrap items-center gap-1 rounded-2xl p-1 sm:rounded-full',
        className,
      )}
    >
      {options.map((option) => {
        const active = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={cn(
              'inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-medium whitespace-nowrap transition-all duration-200 outline-none focus-visible:ring-2 focus-visible:ring-ring',
              active
                ? 'bg-linear-to-r from-primary/30 to-accent/20 text-foreground shadow-[inset_0_1px_0_0_oklch(1_0_0/14%),0_0_22px_-10px_oklch(0.845_0.138_205/80%)]'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {option.label}
            {typeof option.count === 'number' ? (
              <span className={cn('nums font-mono text-[10px]', active ? 'text-accent' : 'text-muted-foreground/80')}>
                {option.count}
              </span>
            ) : null}
          </button>
        )
      })}
    </div>
  )
}

export function Select({
  className,
  wrapperClassName,
  children,
  ...props
}: React.ComponentProps<'select'> & { wrapperClassName?: string }) {
  return (
    <div className={cn('relative inline-flex shrink-0', wrapperClassName)}>
      <select
        className={cn(
          'h-9 w-full cursor-pointer appearance-none rounded-full border border-white/10 bg-white/[0.045] pr-8 pl-3.5 text-xs font-medium text-foreground backdrop-blur-md transition-colors outline-none hover:border-accent/35 focus-visible:ring-2 focus-visible:ring-ring',
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
      />
    </div>
  )
}

export function SearchInput({
  value,
  onChange,
  placeholder,
  ariaLabel,
  className,
}: {
  value: string
  onChange: (value: string) => void
  placeholder: string
  ariaLabel: string
  className?: string
}) {
  return (
    <div className={cn('relative w-full min-w-0 xl:flex-1 xl:basis-56', className)}>
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className="h-9 w-full rounded-full border border-white/10 bg-white/[0.045] pr-4 pl-10 text-sm text-foreground backdrop-blur-md transition-colors outline-none placeholder:text-muted-foreground/70 hover:border-accent/35 focus-visible:ring-2 focus-visible:ring-ring"
      />
    </div>
  )
}
