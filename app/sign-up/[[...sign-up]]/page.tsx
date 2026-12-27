import { SignUp } from '@clerk/nextjs'
import { Globe, Mic, ShieldCheck, Sparkles } from 'lucide-react'
import { BrandMark } from '@/components/shared/brand'

const HIGHLIGHTS = [
  { icon: ShieldCheck, title: 'Private per-user workspace', detail: 'Every chat, task, mission and file is isolated to your account in Neon Postgres.' },
  { icon: Sparkles, title: 'Gemini × Sarvam collaboration', detail: 'Switch between Sarvam AI, Google Gemini, or Duet mode with automatic review.' },
  { icon: Mic, title: 'Sarvam Voice + live web', detail: 'Speak or listen in English and Indian languages with real-time Tavily grounding.' },
]

export default function SignUpPage() {
  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden px-4 py-10 sm:px-8">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="hud-grid absolute inset-0 opacity-45 [mask-image:radial-gradient(85%_65%_at_50%_0%,black,transparent_82%)]" />
        <div className="grain-overlay absolute inset-0" />
        <span className="absolute -top-40 left-1/4 size-[32rem] rounded-full bg-[radial-gradient(circle,var(--primary),transparent_68%)] opacity-22 blur-3xl" />
        <span className="absolute right-1/4 -bottom-40 size-[30rem] rounded-full bg-[radial-gradient(circle,var(--accent),transparent_68%)] opacity-16 blur-3xl" />
        <div className="absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_10%,transparent_44%,oklch(0.04_0.01_268/80%)_100%)]" />
      </div>

      <div className="grid w-full max-w-5xl items-center gap-10 lg:grid-cols-[minmax(0,1.05fr)_auto] lg:gap-16">
        <section className="hidden space-y-8 lg:block">
          <div className="flex items-center gap-3.5">
            <span className="inline-flex size-12 items-center justify-center rounded-2xl border border-white/12 bg-linear-to-br from-primary/30 to-accent/15 shadow-[inset_0_1px_0_0_oklch(1_0_0/18%),0_0_36px_-10px_var(--accent)]">
              <BrandMark className="size-7.5 text-foreground" />
            </span>
            <span className="leading-tight">
              <span className="block text-xl font-semibold tracking-tight">
                Mission<span className="text-accent glow-accent">Zero</span>
              </span>
              <span className="block font-mono text-[9.5px] tracking-[0.22em] text-muted-foreground uppercase">
                Autonomous AI OS
              </span>
            </span>
          </div>

          <div className="space-y-3">
            <h1 className="text-fade text-4xl leading-[1.08] font-medium tracking-[-0.03em] text-balance xl:text-[2.85rem]">
              Start your private AI workspace.
            </h1>
            <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
              Launch multi-agent missions, chat with Sarvam AI and Google Gemini, and keep every deliverable securely
              stored under your own account.
            </p>
          </div>

          <ul className="space-y-3.5">
            {HIGHLIGHTS.map((item) => (
              <li key={item.title} className="glass-inset flex items-start gap-3.5 rounded-2xl p-4">
                <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl border border-accent/25 bg-accent/10 text-accent">
                  <item.icon className="size-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">{item.title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{item.detail}</p>
                </div>
              </li>
            ))}
          </ul>

          <p className="flex items-center gap-2 font-mono text-[10px] tracking-[0.16em] text-muted-foreground/80 uppercase">
            <Globe className="size-3.5 text-accent" aria-hidden="true" />
            English · Hindi · Telugu · Tamil · Kannada · Bengali &amp; more
          </p>
        </section>

        <div className="flex flex-col items-center">
          <div className="mb-6 flex items-center gap-3 lg:hidden">
            <span className="inline-flex size-10 items-center justify-center rounded-2xl border border-white/12 bg-linear-to-br from-primary/30 to-accent/15 shadow-[inset_0_1px_0_0_oklch(1_0_0/16%),0_0_28px_-10px_var(--accent)]">
              <BrandMark className="size-6.5 text-foreground" />
            </span>
            <span className="leading-tight">
              <span className="block text-[17px] font-semibold tracking-tight">
                Mission<span className="text-accent glow-accent">Zero</span>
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
        </div>
      </div>
    </main>
  )
}
