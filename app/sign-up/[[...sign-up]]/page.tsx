import { SignUp } from '@clerk/nextjs'
import { BrandMark } from '@/components/shared/brand'

export default function SignUpPage() {
  return (
    <main className="relative flex min-h-svh flex-col items-center justify-center overflow-hidden px-4 py-12">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="hud-grid absolute inset-0 opacity-40 [mask-image:radial-gradient(85%_65%_at_50%_0%,black,transparent_80%)]" />
        <div className="absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_10%,transparent_45%,oklch(0.06_0.01_266/70%)_100%)]" />
      </div>

      <div className="mb-6 flex items-center gap-3">
        <span className="inline-flex size-10 items-center justify-center rounded-2xl border border-white/10 bg-linear-to-br from-primary/25 to-accent/10 shadow-[inset_0_1px_0_0_oklch(1_0_0/12%),0_0_28px_-10px_var(--accent)]">
          <BrandMark className="size-7 text-foreground" />
        </span>
        <span className="leading-tight">
          <span className="block text-[17px] font-semibold tracking-tight">
            Mission<span className="text-accent">Zero</span>
          </span>
          <span className="block font-mono text-[9.5px] tracking-[0.2em] text-muted-foreground uppercase">
            Autonomous AI OS
          </span>
        </span>
      </div>

      <SignUp
        fallbackRedirectUrl="/"
        signInUrl="/sign-in"
      />
    </main>
  )
}
