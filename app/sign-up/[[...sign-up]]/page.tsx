import { SignUp } from '@clerk/nextjs'
import { Globe, Mic, ShieldCheck, Sparkles } from 'lucide-react'
import { AuthSessionRedirect } from '@/components/auth/auth-session-redirect'
import { BrandMark } from '@/components/shared/brand'

const HIGHLIGHTS = [
  { icon: ShieldCheck, title: 'Private per-user workspace', detail: 'Every chat, task, mission and file is isolated to your account in Neon Postgres.' },
  { icon: Sparkles, title: 'Gemini × Sarvam collaboration', detail: 'Switch between Sarvam AI, Google Gemini, or Duet mode with automatic review.' },
  { icon: Mic, title: 'Sarvam Voice + live web', detail: 'Speak or listen in English and Indian languages with real-time Tavily grounding.' },
]

export default function SignUpPage() {
  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-background px-4 py-10 sm:px-8">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="hud-grid absolute inset-0 opacity-60 [mask-image:radial-gradient(75%_60%_at_50%_0%,black,transparent_80%)]" />
      </div>

      <div className="grid w-full max-w-5xl items-center gap-10 lg:grid-cols-[minmax(0,1.05fr)_auto] lg:gap-16">
        <section className="hidden space-y-8 lg:block">
          <div className="flex items-center gap-3">
            <span className="inline-flex size-10 items-center justify-center rounded-lg border border-white/15 bg-zinc-950 text-white">
              <BrandMark className="size-6 text-white" />
            </span>
            <span className="leading-tight">
              <span className="block text-lg font-semibold tracking-[-0.02em] text-white">
                MissionZero
              </span>
              <span className="block font-mono text-[9.5px] tracking-[0.16em] text-zinc-500 uppercase">
                Carbon OS
              </span>
            </span>
          </div>

          <div className="space-y-3">
            <h1 className="text-4xl leading-[1.06] font-semibold tracking-[-0.04em] text-white text-balance xl:text-[2.9rem]">
              Start your private AI workspace.
            </h1>
            <p className="max-w-md text-sm leading-relaxed text-zinc-400">
              Launch multi-agent missions, chat with Sarvam AI and Google Gemini, and keep every deliverable securely
              stored under your own account.
            </p>
          </div>

          <ul className="space-y-2.5">
            {HIGHLIGHTS.map((item) => (
              <li key={item.title} className="flex items-start gap-3.5 rounded-xl border border-white/[0.08] bg-[#0f0f12] p-4">
                <span className="inline-flex size-8.5 shrink-0 items-center justify-center rounded-lg border border-positive/25 bg-positive/10 text-positive">
                  <item.icon className="size-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-white">{item.title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-zinc-400">{item.detail}</p>
                </div>
              </li>
            ))}
          </ul>

          <p className="flex items-center gap-2 font-mono text-[10px] tracking-[0.14em] text-zinc-500 uppercase">
            <Globe className="size-3.5 text-positive" aria-hidden="true" />
            English · Hindi · Telugu · Tamil · Kannada · Bengali &amp; more
          </p>
        </section>

        <div className="flex flex-col items-center">
          <div className="mb-6 flex items-center gap-3 lg:hidden">
            <span className="inline-flex size-9 items-center justify-center rounded-lg border border-white/15 bg-zinc-950 text-white">
              <BrandMark className="size-5 text-white" />
            </span>
            <span className="leading-tight">
              <span className="block text-[16px] font-semibold tracking-[-0.02em] text-white">
                MissionZero
              </span>
              <span className="block font-mono text-[9px] tracking-[0.16em] text-zinc-500 uppercase">
                Carbon OS
              </span>
            </span>
          </div>

          <AuthSessionRedirect to="/" />
          <SignUp
            forceRedirectUrl="/"
            fallbackRedirectUrl="/"
            signInUrl="/sign-in"
          />
        </div>
      </div>
    </main>
  )
}
