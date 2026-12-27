'use client'

import { useAuth } from '@clerk/nextjs'
import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import useSWR from 'swr'
import { ArrowRight, ArrowUpRight, FileCheck2, Presentation } from 'lucide-react'
import { PageHeader } from '@/components/shell/page-header'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Panel, PanelHeading } from '@/components/ui/panel'
import type { MissionFileMeta } from '@/lib/agents/types'
import { ApiError, apiGet } from '@/lib/api-client'
import { SUPPORTED_LANGUAGES } from '@/lib/integrations/demo-planner'
import { cn } from '@/lib/utils'

const SLIDE_COUNTS = [6, 8, 10, 12] as const

const DESIGN_THEMES = [
  { id: 'auto', label: 'Auto-match', hint: 'Matches topic automatically' },
  { id: 'carbon', label: 'Carbon Dark', hint: 'Modern executive & AI' },
  { id: 'obsidian', label: 'Obsidian Tech', hint: 'Cyan & violet tech decks' },
  { id: 'emerald', label: 'Emerald Research', hint: 'Healthcare, science & climate' },
  { id: 'editorial', label: 'Editorial Light', hint: 'Clean academic & classrooms' },
] as const

const DECK_STARTERS = [
  {
    label: 'AI in Healthcare (10 slides)',
    slides: 10,
    theme: 'emerald',
    topic: 'Artificial Intelligence in Healthcare covering diagnostics, drug discovery, patient care, ethics, real-world adoption, and future outlook.',
  },
  {
    label: 'Startup pitch deck (8 slides)',
    slides: 8,
    theme: 'carbon',
    topic: 'A college hackathon pitch deck for MissionZero — an anti-procrastination multilingual AI execution workspace powered by Sarvam AI and Gemini.',
  },
  {
    label: 'AI Presentation (Telugu)',
    slides: 6,
    theme: 'obsidian',
    topic: 'భారతదేశంలో కృత్రిమ మేధస్సు భవిష్యత్తు మరియు విద్యార్థులకు దాని ఉపయోగాలు.',
    lang: 'te',
  },
]

export function PresentationStudioView({ initialPrompt = '' }: { initialPrompt?: string }) {
  const router = useRouter()
  const { userId, isLoaded } = useAuth()
  const [topic, setTopic] = useState(initialPrompt)
  const [slideCount, setSlideCount] = useState<number>(10)
  const [theme, setTheme] = useState<string>('auto')
  const [language, setLanguage] = useState('auto')
  const [audience, setAudience] = useState('')
  const [purpose, setPurpose] = useState('')

  const filesRequest = useSWR<{ ok: true; files: MissionFileMeta[] }>(
    isLoaded && userId ? ['/api/files', userId] : null,
    ([url]: [string, string]) => apiGet<{ ok: true; files: MissionFileMeta[] }>(url),
    {
      revalidateOnFocus: true,
      shouldRetryOnError: (err) => !(err instanceof ApiError) || (err.status !== 401 && err.status !== 403),
    },
  )

  const decks = (filesRequest.data?.files ?? []).filter((file) => file.format === 'pptx')

  function handleGenerate(event: React.FormEvent) {
    event.preventDefault()
    const cleanTopic = topic.trim()
    if (cleanTopic.length < 6) return
    const parts = [
      `Create a ${slideCount}-slide PPTX presentation about: ${cleanTopic}`,
      audience.trim() ? `Target audience: ${audience.trim()}.` : '',
      purpose.trim() ? `Presentation purpose: ${purpose.trim()}.` : '',
      theme !== 'auto' ? `Visual style preference: ${theme}.` : '',
      'Generate an actual animated .pptx PowerPoint deck with clear section structure, concise bullet points, and a closing summary slide.',
    ].filter(Boolean)
    router.push(
      `/workspace?prompt=${encodeURIComponent(parts.join(' '))}&lang=${encodeURIComponent(language)}`,
    )
  }

  return (
    <>
      <PageHeader
        eyebrow="Create Presentations"
        title="Build animated PPTX decks in minutes."
        description="Stop staring at blank slides. MissionZero plans the outline, researches facts, generates a modern animated .pptx presentation with Indic script support, verifies the archive, and saves it to My Files."
        actions={
          <Link href="/vault" className={buttonVariants({ variant: 'glass', size: 'sm' })}>
            <Presentation />
            View saved decks
          </Link>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
        <Panel className="p-5 sm:p-6">
          <PanelHeading
            eyebrow="Presentation builder"
            title="What deck should we build?"
            description="Launches a live mission in AI Workspace using Sarvam AI, Gemini, and the 2026 animated PPTX engine."
          />

          <form onSubmit={handleGenerate} className="mt-5 space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="deck-topic" className="text-xs font-medium text-zinc-200">
                Topic & key points
              </label>
              <textarea
                id="deck-topic"
                value={topic}
                onChange={(event) => setTopic(event.target.value)}
                rows={4}
                required
                minLength={6}
                maxLength={1500}
                placeholder="e.g. Create a 10-slide presentation about Artificial Intelligence in Healthcare for a college seminar."
                className="w-full rounded-xl border border-white/12 bg-[#09090c] px-3.5 py-2.5 text-sm leading-relaxed text-white placeholder:text-zinc-500 transition-colors outline-none focus:border-white/30"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-zinc-200">Slide count</span>
                <div className="grid grid-cols-4 gap-1.5">
                  {SLIDE_COUNTS.map((count) => {
                    const active = slideCount === count
                    return (
                      <button
                        key={count}
                        type="button"
                        onClick={() => setSlideCount(count)}
                        className={cn(
                          'cursor-pointer rounded-lg border py-2 font-mono text-xs font-medium transition-colors',
                          active
                            ? 'border-white bg-white text-zinc-950'
                            : 'border-white/10 bg-[#09090c] text-zinc-300 hover:border-white/25 hover:text-white',
                        )}
                      >
                        {count}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="deck-lang" className="text-xs font-medium text-zinc-200">
                  Language
                </label>
                <select
                  id="deck-lang"
                  value={language}
                  onChange={(event) => setLanguage(event.target.value)}
                  className="h-9.5 w-full rounded-lg border border-white/12 bg-[#09090c] px-3 text-xs text-white outline-none focus:border-white/30"
                >
                  {SUPPORTED_LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-zinc-200">Design theme</span>
              <div className="flex flex-wrap gap-1.5">
                {DESIGN_THEMES.map((item) => {
                  const active = theme === item.id
                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={item.hint}
                      onClick={() => setTheme(item.id)}
                      className={cn(
                        'cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors',
                        active
                          ? 'border-white bg-white text-zinc-950'
                          : 'border-white/10 bg-[#09090c] text-zinc-300 hover:border-white/25 hover:text-white',
                      )}
                    >
                      {item.label}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="deck-audience" className="text-xs font-medium text-zinc-200">
                  Audience (optional)
                </label>
                <input
                  id="deck-audience"
                  type="text"
                  value={audience}
                  onChange={(event) => setAudience(event.target.value)}
                  maxLength={120}
                  placeholder="e.g. College seminar / Judges"
                  className="h-9.5 w-full rounded-lg border border-white/12 bg-[#09090c] px-3 text-xs text-white placeholder:text-zinc-500 outline-none focus:border-white/30"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="deck-purpose" className="text-xs font-medium text-zinc-200">
                  Purpose (optional)
                </label>
                <input
                  id="deck-purpose"
                  type="text"
                  value={purpose}
                  onChange={(event) => setPurpose(event.target.value)}
                  maxLength={120}
                  placeholder="e.g. Academic presentation / Demo pitch"
                  className="h-9.5 w-full rounded-lg border border-white/12 bg-[#09090c] px-3 text-xs text-white placeholder:text-zinc-500 outline-none focus:border-white/30"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.075] pt-4">
              <p className="text-xs text-zinc-400">
                Includes slide transitions, staggered entrances, and PowerPoint validation.
              </p>
              <Button type="submit" disabled={topic.trim().length < 6}>
                <Presentation />
                Generate PPTX Deck
                <ArrowRight />
              </Button>
            </div>
          </form>

          <div className="mt-5 border-t border-white/[0.075] pt-4">
            <p className="mb-2.5 font-mono text-[9.5px] tracking-[0.12em] text-zinc-500 uppercase">
              Hackathon & study starters
            </p>
            <div className="flex flex-wrap gap-2">
              {DECK_STARTERS.map((starter) => (
                <button
                  key={starter.label}
                  type="button"
                  onClick={() => {
                    setTopic(starter.topic)
                    setSlideCount(starter.slides)
                    setTheme(starter.theme)
                    if (starter.lang) setLanguage(starter.lang)
                  }}
                  className="cursor-pointer rounded-md border border-white/10 bg-[#141418] px-2.5 py-1.5 text-xs text-zinc-300 transition-colors hover:border-white/25 hover:text-white"
                >
                  {starter.label}
                </button>
              ))}
            </div>
          </div>
        </Panel>

        <Panel className="p-5 sm:p-6">
          <PanelHeading
            eyebrow="Saved decks"
            title="Your generated presentations"
            description="Actual .pptx files verified and stored privately in Neon Postgres."
            action={
              <Badge tone="neutral">
                {decks.length} {decks.length === 1 ? 'deck' : 'decks'}
              </Badge>
            }
          />
          {decks.length === 0 ? (
            <p className="mt-5 rounded-xl border border-dashed border-white/12 px-4 py-8 text-center text-xs leading-relaxed text-zinc-400">
              No presentations generated yet. Try the &ldquo;AI in Healthcare (10 slides)&rdquo; starter to build your first animated deck.
            </p>
          ) : (
            <ul className="mt-4 space-y-2">
              {decks.slice(0, 8).map((file) => (
                <li key={file.id}>
                  <Link
                    href="/vault"
                    className="group flex items-center gap-3 rounded-xl border border-white/[0.08] bg-[#09090c] px-3 py-2.5 transition-colors hover:border-white/25"
                  >
                    <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-accent/25 bg-accent/10 text-accent">
                      <FileCheck2 className="size-3.5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-medium text-white">{file.name}</span>
                      <span className="mt-0.5 block font-mono text-[9.5px] tracking-[0.1em] text-zinc-500 uppercase">
                        PPTX · {Math.max(1, Math.round(file.sizeBytes / 1024))} KB
                        {file.verified ? ' · verified' : ''}
                      </span>
                    </span>
                    <ArrowUpRight className="size-3.5 shrink-0 text-zinc-500 group-hover:text-white" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  )
}
