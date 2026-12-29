'use client'

import { useAuth } from '@clerk/nextjs'
import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import useSWR from 'swr'
import { ArrowRight, ArrowUpRight, Check, FileCheck2, FilePlus2, FileText } from 'lucide-react'
import { PageHeader } from '@/components/shell/page-header'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Panel, PanelHeading } from '@/components/ui/panel'
import type { MissionFileMeta } from '@/lib/agents/types'
import { ApiError, apiGet } from '@/lib/api-client'
import { DOC_THEME_LIST, type DocTheme, type DocThemeId } from '@/lib/deliverables/themes'
import { SUPPORTED_LANGUAGES } from '@/lib/integrations/demo-planner'
import { cn } from '@/lib/utils'

function DocTemplateThumb({ theme }: { theme: DocTheme }) {
  return (
    <div
      className="flex h-16 w-full flex-col justify-between overflow-hidden rounded-lg border border-black/10 bg-white p-2"
      aria-hidden="true"
    >
      <div className="space-y-1">
        <span
          className="block h-1 w-8 rounded-full"
          style={{ backgroundColor: `#${theme.accent}` }}
        />
        <span
          className="block h-1.5 w-3/4 rounded-sm"
          style={{ backgroundColor: `#${theme.ink}` }}
        />
      </div>
      <div
        className="flex items-center gap-1 rounded-[3px] border-l-2 px-1.5 py-1"
        style={{
          backgroundColor: `#${theme.soft}`,
          borderLeftColor: `#${theme.accent}`,
        }}
      >
        <span
          className="block h-1 w-full rounded-sm opacity-70"
          style={{ backgroundColor: `#${theme.body}` }}
        />
      </div>
      <div className="flex gap-1">
        <span
          className="h-1.5 flex-1 rounded-[1px]"
          style={{ backgroundColor: `#${theme.accent}` }}
        />
        <span
          className="h-1.5 flex-1 rounded-[1px]"
          style={{ backgroundColor: `#${theme.rule}` }}
        />
        <span
          className="h-1.5 flex-1 rounded-[1px]"
          style={{ backgroundColor: `#${theme.altRow}` }}
        />
      </div>
    </div>
  )
}

type DocFormat = 'PDF' | 'DOCX' | 'Markdown'

const FORMAT_OPTIONS: { id: DocFormat; label: string; hint: string }[] = [
  { id: 'PDF', label: 'PDF Report', hint: 'Print-ready with Indic Noto Sans fonts' },
  { id: 'DOCX', label: 'Word (.docx)', hint: 'Editable with Nirmala UI script support' },
  { id: 'Markdown', label: 'Markdown (.md)', hint: 'Clean text for notes, docs & repos' },
]

const DOC_STARTERS = [
  {
    label: 'College project report',
    format: 'PDF' as DocFormat,
    topic: 'A structured college project report on Artificial Intelligence in Healthcare covering problem statement, methodology, benefits, risks, and conclusion.',
  },
  {
    label: 'Exam revision sheet',
    format: 'DOCX' as DocFormat,
    topic: 'A concise 2-page revision summary sheet for Class 12 Physics Electrostatics with key formulas, definitions, and 10 practice questions.',
  },
  {
    label: 'Study notes (Telugu)',
    format: 'DOCX' as DocFormat,
    topic: 'కృత్రిమ మేధస్సు (Artificial Intelligence) రోజువారీ జీవితంలో ఎలా సహాయపడుతుందో విద్యార్థులకు సులభంగా అర్థమయ్యేలా పూర్తి నోట్స్ తయారు చేయండి.',
    lang: 'te',
  },
]

export function DocumentStudioView({ initialPrompt = '' }: { initialPrompt?: string }) {
  const router = useRouter()
  const { userId, isLoaded } = useAuth()
  const [topic, setTopic] = useState(initialPrompt)
  const [format, setFormat] = useState<DocFormat>('PDF')
  const [docTheme, setDocTheme] = useState<DocThemeId>('executive')
  const [language, setLanguage] = useState('auto')
  const [audience, setAudience] = useState('')
  const [purpose, setPurpose] = useState('')

  const filesRequest = useSWR<{ ok: true; files: MissionFileMeta[] }>(
    isLoaded && userId ? ['/api/files?meta=1', userId] : null,
    ([url]: [string, string]) => apiGet<{ ok: true; files: MissionFileMeta[] }>(url),
    {
      revalidateOnFocus: false,
      dedupingInterval: 15_000,
      shouldRetryOnError: (err) => !(err instanceof ApiError) || (err.status !== 401 && err.status !== 403),
    },
  )

  const documents = (filesRequest.data?.files ?? []).filter((file) => file.format !== 'pptx')

  function handleGenerate(event: React.FormEvent) {
    event.preventDefault()
    const cleanTopic = topic.trim()
    if (cleanTopic.length < 6) return
    const parts = [
      `Create a well-structured ${format} document about: ${cleanTopic}`,
      audience.trim() ? `Target audience: ${audience.trim()}.` : '',
      purpose.trim() ? `Purpose and tone: ${purpose.trim()}.` : '',
      `Output format: ${format}. Include a clear title, structured sections, and practical takeaways.`,
      format !== 'Markdown' ? `Document style: ${docTheme}.` : '',
    ].filter(Boolean)
    router.push(
      `/workspace?prompt=${encodeURIComponent(parts.join(' '))}&lang=${encodeURIComponent(language)}`,
    )
  }

  return (
    <>
      <PageHeader
        eyebrow="Create Documents"
        title="Turn ideas into real, downloadable documents."
        description="Describe what you need and MissionZero's Research, Creation, and Verification agents will draft, format, inspect, and save an actual PDF, DOCX, or Markdown file in your private File Vault."
        actions={
          <Link href="/vault" className={buttonVariants({ variant: 'glass', size: 'sm' })}>
            <FileText />
            Open My Files
          </Link>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
        <Panel className="p-5 sm:p-6">
          <PanelHeading
            eyebrow="Document builder"
            title="What document should we create?"
            description="Launches a live mission in AI Workspace using Sarvam AI and Gemini according to your server setup."
          />

          <form onSubmit={handleGenerate} className="mt-5 space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="doc-topic" className="text-xs font-medium text-zinc-200">
                Topic or instructions
              </label>
              <textarea
                id="doc-topic"
                value={topic}
                onChange={(event) => setTopic(event.target.value)}
                rows={4}
                required
                minLength={6}
                maxLength={1500}
                placeholder="e.g. Write a detailed report on Renewable Energy in India with statistics, challenges, and recommendations."
                className="w-full rounded-xl border border-white/12 bg-[#09090c] px-3.5 py-2.5 text-sm leading-relaxed text-white placeholder:text-zinc-500 transition-colors outline-none focus:border-white/30"
              />
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-zinc-200">File format</span>
              <div className="grid gap-2 sm:grid-cols-3">
                {FORMAT_OPTIONS.map((option) => {
                  const active = format === option.id
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => setFormat(option.id)}
                      className={cn(
                        'cursor-pointer rounded-xl border p-3 text-left transition-colors',
                        active
                          ? 'border-white bg-white text-zinc-950'
                          : 'border-white/10 bg-[#09090c] text-zinc-200 hover:border-white/25',
                      )}
                    >
                      <span className="block text-xs font-semibold">{option.label}</span>
                      <span
                        className={cn(
                          'mt-0.5 block text-[11px] leading-snug',
                          active ? 'text-zinc-700' : 'text-zinc-500',
                        )}
                      >
                        {option.hint}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            {format !== 'Markdown' ? (
              <div className="space-y-2.5">
                <span className="text-xs font-medium text-zinc-200">
                  Document style ({format})
                </span>
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {DOC_THEME_LIST.map((item) => {
                    const active = docTheme === item.id
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setDocTheme(item.id)}
                        className={cn(
                          'flex cursor-pointer flex-col gap-2 rounded-xl border p-2 text-left transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring',
                          active
                            ? 'border-white bg-white/[0.08] ring-1 ring-white/40'
                            : 'border-white/10 bg-[#09090c] hover:border-white/25 hover:bg-white/[0.03]',
                        )}
                      >
                        <DocTemplateThumb theme={item} />
                        <div className="flex items-start justify-between gap-1.5 px-0.5">
                          <div className="min-w-0">
                            <span className="block truncate text-xs font-semibold text-white">
                              {item.label}
                            </span>
                            <span className="block truncate text-[10.5px] text-zinc-400">
                              {item.hint}
                            </span>
                          </div>
                          {active ? (
                            <span className="inline-flex size-4.5 shrink-0 items-center justify-center rounded-full bg-white text-zinc-950">
                              <Check className="size-3" aria-hidden="true" />
                            </span>
                          ) : null}
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <label htmlFor="doc-lang" className="text-xs font-medium text-zinc-200">
                  Language
                </label>
                <select
                  id="doc-lang"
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
              <div className="space-y-1.5">
                <label htmlFor="doc-audience" className="text-xs font-medium text-zinc-200">
                  Audience (optional)
                </label>
                <input
                  id="doc-audience"
                  type="text"
                  value={audience}
                  onChange={(event) => setAudience(event.target.value)}
                  maxLength={120}
                  placeholder="e.g. College professor"
                  className="h-9.5 w-full rounded-lg border border-white/12 bg-[#09090c] px-3 text-xs text-white placeholder:text-zinc-500 outline-none focus:border-white/30"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="doc-purpose" className="text-xs font-medium text-zinc-200">
                  Purpose (optional)
                </label>
                <input
                  id="doc-purpose"
                  type="text"
                  value={purpose}
                  onChange={(event) => setPurpose(event.target.value)}
                  maxLength={120}
                  placeholder="e.g. Academic submission"
                  className="h-9.5 w-full rounded-lg border border-white/12 bg-[#09090c] px-3 text-xs text-white placeholder:text-zinc-500 outline-none focus:border-white/30"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.075] pt-4">
              <p className="text-xs text-zinc-400">
                Real files are validated by the Verification Agent and saved to My Files.
              </p>
              <Button type="submit" disabled={topic.trim().length < 6}>
                <FilePlus2 />
                Generate {format}
                <ArrowRight />
              </Button>
            </div>
          </form>

          <div className="mt-5 border-t border-white/[0.075] pt-4">
            <p className="mb-2.5 font-mono text-[9.5px] tracking-[0.12em] text-zinc-500 uppercase">
              Quick starters
            </p>
            <div className="flex flex-wrap gap-2">
              {DOC_STARTERS.map((starter) => (
                <button
                  key={starter.label}
                  type="button"
                  onClick={() => {
                    setTopic(starter.topic)
                    setFormat(starter.format)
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
            eyebrow="Saved documents"
            title="Your generated files"
            description="PDF, DOCX, and Markdown files saved privately in Neon Postgres."
            action={
              <Badge tone="neutral">
                {documents.length} {documents.length === 1 ? 'file' : 'files'}
              </Badge>
            }
          />
          {documents.length === 0 ? (
            <p className="mt-5 rounded-xl border border-dashed border-white/12 px-4 py-8 text-center text-xs leading-relaxed text-zinc-400">
              No generated documents yet. Submit the builder to create your first verified deliverable.
            </p>
          ) : (
            <ul className="mt-4 space-y-2">
              {documents.slice(0, 8).map((file) => (
                <li key={file.id}>
                  <Link
                    href="/vault"
                    className="group flex items-center gap-3 rounded-xl border border-white/[0.08] bg-[#09090c] px-3 py-2.5 transition-colors hover:border-white/25"
                  >
                    <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-positive/25 bg-positive/10 text-positive">
                      <FileCheck2 className="size-3.5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-medium text-white">{file.name}</span>
                      <span className="mt-0.5 block font-mono text-[9.5px] tracking-[0.1em] text-zinc-500 uppercase">
                        {file.format.toUpperCase()} · {Math.max(1, Math.round(file.sizeBytes / 1024))} KB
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
