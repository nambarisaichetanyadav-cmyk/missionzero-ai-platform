import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

export const buttonVariants = cva(
  'group/button relative inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 overflow-hidden rounded-full border text-sm font-medium whitespace-nowrap transition-[background-color,border-color,color,box-shadow,filter] duration-200 outline-none select-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45 aria-disabled:pointer-events-none aria-disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*="size-"])]:size-4',
  {
    variants: {
      variant: {
        primary:
          'border-primary/75 bg-linear-to-b from-primary via-primary to-primary/90 text-primary-foreground shadow-[inset_0_1px_0_0_oklch(1_0_0/30%),0_12px_32px_-12px_oklch(0.648_0.218_286/90%),0_0_0_1px_oklch(0.648_0.218_286/28%)] before:pointer-events-none before:absolute before:inset-0 before:-translate-x-full before:bg-linear-to-r before:from-transparent before:via-white/25 before:to-transparent before:transition-transform before:duration-700 hover:not-disabled:before:translate-x-full hover:not-disabled:brightness-110',
        glass:
          'border-white/11 bg-white/[0.045] text-foreground shadow-[inset_0_1px_0_0_oklch(1_0_0/8%)] backdrop-blur-md hover:border-accent/40 hover:bg-white/[0.085] hover:shadow-[inset_0_1px_0_0_oklch(1_0_0/12%),0_0_28px_-12px_oklch(0.848_0.142_204/65%)]',
        ghost: 'border-transparent text-muted-foreground hover:bg-elevated/70 hover:text-foreground',
        danger: 'border-destructive/30 bg-destructive/10 text-destructive hover:bg-destructive/20',
        positive: 'border-positive/30 bg-positive/10 text-positive hover:bg-positive/20',
        accent:
          'border-accent/35 bg-accent/12 text-accent shadow-[inset_0_1px_0_0_oklch(1_0_0/10%)] hover:bg-accent/20 hover:shadow-[0_0_30px_-12px_oklch(0.845_0.138_205/75%)]',
      },
      size: {
        sm: 'h-8 px-3 text-xs',
        md: 'h-10 px-4 text-sm',
        lg: 'h-12 px-5 text-[0.9375rem]',
        icon: 'size-10',
        'icon-sm': 'size-8',
        'icon-lg': 'size-12',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
)

export interface ButtonProps extends React.ComponentProps<'button'>, VariantProps<typeof buttonVariants> {}

export function Button({ className, variant, size, type = 'button', ...props }: ButtonProps) {
  return <button type={type} className={cn(buttonVariants({ variant, size }), className)} {...props} />
}
