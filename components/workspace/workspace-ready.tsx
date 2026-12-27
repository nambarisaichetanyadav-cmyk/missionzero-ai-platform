'use client'

import Link from 'next/link'
import { ArrowUpRight, FileText, Search, ShieldCheck, Waypoints } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Eyebrow, Panel, PanelHeading } from '@/components/ui/panel'

const PASSES = [
  {
    name: 'Orchestrator',
    description: 'Breaks the instruction into verifiable requirements, research focus and deliverables, then assigns each agent.',
    icon: Waypoints,
  },
  {
    name: 'Research Agent',
    description:
      'Searches the live web with Tavily and returns findings that cite only the real pages it retrieved — never invented sources.',
    icon: Search,
  },
  {
    name: 'Creation Agent',
    description: 'Writes each deliverable and renders it as a real PDF, DOCX, PPTX, Markdown, text or CSV file.',
    icon: FileText,
  },
  {
    name: 'Verification Agent',
    description: 'Inspects the actual generated files and requests a real revision whenever a check fails.',
    icon: ShieldCheck,
  },
]

const DEMO_MISSIONS = [
  {
    tag: 'తెలుగు · Animated PPTX',
    label: 'Telugu 5-slide presentation',
    prompt: 'భారతదేశంలో AI భవిష్యత్తు మరియు యువతకు అవకాశాలపై 5-స్లైడ్ల ఆకర్షణీయమైన PPTX ప్రజెంటేషన్ రూపొందించండి.',
  },
  {
    tag: 'हिन्दी · Live Web PDF',
    label: 'Hindi research brief PDF',
    prompt: 'भारत के शीर्ष डिजिटल पब्लिक इंफ्रास्ट्रक्चर (UPI, Aadhaar, ONDC) पर ताज़ा वेब रिसर्च के साथ एक सुंदर PDF रिपोर्ट तैयार करें।',
  },
  {
    tag: 'English · Executive DOCX',
    label: 'India EV charging report DOCX',
    prompt: 'Create a detailed DOCX report on the top five EV charging operators in India with pricing, coverage, strengths, and key risks.',
  },
]

/** Shown in the workspace until a run is open or launched. */
export function WorkspaceReady({
  onRunExample,
  busy,
}: {
  onRunExample: (prompt: string) => void
  busy: boolean
}) {
  return (
    <Panel className="p-5 sm:p-6">
      <PanelHeading
        eyebrow="Orchestrator + 3 specialist agents"
        title="What happens when you send an instruction"
        description="The task is saved immediately. The Orchestrator plans it, then the Research, Creation and Verification Agents run in sequence as a two-model team — Gemini AI drafts each step, Sarvam AI reviews and finalises it — and generate real files. Statuses advance only when each agent actually finishes."
      />

      <ol className="mt-5 space-y-2">
        {PASSES.map((pass, index) => {
          const Icon = pass.icon
          return (
            <li
              key={pass.name}
              className="flex items-start gap-3 rounded-xl border border-border bg-background/30 px-3.5 py-3"
            >
              <span className="nums w-4 shrink-0 pt-0.5 font-mono text-[10px] text-accent">
                {String(index + 1).padStart(2, '0')}
              </span>
              <span
                aria-hidden="true"
                className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg border border-border bg-elevated/60 text-muted-foreground"
              >
                <Icon className="size-3.5" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-medium text-foreground/95">{pass.name}</span>
                <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{pass.description}</span>
              </span>
            </li>
          )
        })}
      </ol>

      <div className="mt-6 space-y-2.5">
        <div>
          <Eyebrow>Live multilingual missions</Eyebrow>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            One click launches a real Gemini × Sarvam + Tavily mission and generates a downloadable PDF, DOCX, or animated 2026 PPTX.
          </p>
        </div>
        <ul className="space-y-2">
          {DEMO_MISSIONS.map((demo) => (
            <li key={demo.label}>
              <Button
                variant="glass"
                size="sm"
                disabled={busy}
                onClick={() => onRunExample(demo.prompt)}
                className="h-auto w-full flex-col items-start gap-1 rounded-xl px-3.5 py-3 text-left font-normal whitespace-normal"
              >
                <span className="flex w-full items-center justify-between gap-2">
                  <span className="font-mono text-[9.5px] font-medium tracking-[0.1em] text-positive uppercase">
                    {demo.tag}
                  </span>
                  <span className="text-[11px] font-medium text-zinc-300">{demo.label}</span>
                </span>
                <span className="text-xs leading-relaxed text-zinc-400">{demo.prompt}</span>
              </Button>
            </li>
          ))}
        </ul>
      </div>

      <Link
        href="/history"
        className="mt-5 inline-flex items-center gap-1 text-xs font-medium text-accent underline-offset-4 hover:underline"
      >
        Open a previous run from Execution History
        <ArrowUpRight className="size-3" />
      </Link>
    </Panel>
  )
}
