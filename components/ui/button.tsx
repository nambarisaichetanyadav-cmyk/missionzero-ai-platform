import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

export const buttonVariants = cva(
  'group/button relative inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 overflow-hidden rounded-lg border text-sm font-medium whitespace-nowrap transition-[background-color,border-color,color,opacity] duration-150 outline-none select-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45 aria-disabled:pointer-events-none aria-disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*="size-"])]:size-4',
  {
    variants: {
      variant: {
        primary:
          'border-white bg-white text-zinc-950 font-semibold hover:not-disabled:bg-zinc-200 hover:not-disabled:border-zinc-200',
        glass:
          'border-white/12 bg-[#16161b] text-zinc-100 hover:border-white/25 hover:bg-[#1e1e24]',
        ghost: 'border-transparent text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100',
        danger: 'border-destructive/30 bg-destructive/10 text-destructive hover:bg-destructive/18',
        positive: 'border-positive/30 bg-positive/10 text-positive hover:bg-positive/18',
        accent:
          'border-accent/35 bg-accent/12 text-accent hover:bg-accent/20',
      },
      size: {
        sm: 'h-8 px-3 text-xs',
        md: 'h-9.5 px-4 text-[13.5px]',
        lg: 'h-11 px-5 text-sm',
        icon: 'size-9.5',
        'icon-sm': 'size-8',
        'icon-lg': 'size-11',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
)

export interface ButtonProps extends React.ComponentProps<'button'>, VariantProps<typeof buttonVariants> {}

export function Button({ className, variant, size, type = 'button', ...props }: ButtonProps) {
  return <button type={type} className={cn(buttonVariants({ variant, size }), className)} {...props} />
}
