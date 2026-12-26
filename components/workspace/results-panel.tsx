'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowUpRight, CircleCheck, Download, Eye, FileText, Lock, ShieldAlert } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Notice, Panel, PanelHeading } from '@/components/ui/panel'
import { formatBytes } from '@/lib/agents/labels'
import type { MissionFileMeta, MissionRunRecord } from '@/lib/agents/types'
import { downloadFromUrl, formatSize, titleCase } from '@/lib/format'
import { cn } from '@/lib/utils'

const BINARY_FORMATS = new Set(['pdf', 'docx', 'pptx'])

function fileBadge(file: MissionFileMeta, run: MissionRunRecord) {
  if (file.verified) return { label: 'Verified', tone: 'positive' as const }
  if (run.status === 'failed') return { label: 'Unverified', tone: 'danger' as const }
  return { label: 'Awaiting verification', tone: 'warning' as const }
}

export function ResultsPanel({ run }: { run: MissionRunRecord }) {
  const [openFileId, setOpenFileId] = useState<string | null>(null)
  const [downloadNotice, setDownloadNotice] = useState<{ tone: 'info' | 'error'; text: string } | null>(null)

  async function download(file: MissionFileMeta) {
    setDownloadNotice(null)
    const outcome = await downloadFromUrl(file.downloadUrl, file.name)
    if (outcome === 'saved') {
      setDownloadNotice({ tone: 'info', text: `${file.name} download started — check your browser's downloads.` })
    } else if (outcome === 'opened-tab') {
      setDownloadNotice({ tone: 'info', text: `${file.name} opened in a new tab — your browser saves it from there.` })
    } else {
      setDownloadNotice({ tone: 'error', text: `Couldn't save ${file.name}. Check your connection and try again.` })
    }
  }
  const completed = run.status === 'completed'
  const failed = run.status === 'failed'
  const generating = run.status === 'creation' || run.status === 'revising'
  const files = run.files
  const deliverables = run.plan?.deliverables ?? []
  const pending = deliverables.filter((spec) => !files.some((file) => file.name === spec.name))

  const description = completed
    ? 'Verified files from this run. Downloads serve the exact PDF, DOCX or PPTX bytes the Verification Agent inspected.'
    : failed
      ? 'Files kept from this failed run. They are downloadable for inspection but are marked unverified.'
      : 'Deliverables appear here as the Creation Agent generates them. Each file is marked verified only after the Verification Agent passes it.'

  return (
    <Panel className="p-5 sm:p-6">
      <PanelHeading
        eyebrow="Results"
        title="Deliverables & downloads"
        description={description}
        action={
          files.length > 0 ? (
            <Link
              href="/vault"
              className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'text-accent hover:text-accent')}
            >
              Open vault
              <ArrowUpRight />
            </Link>
          ) : null
        }
      />

      {downloadNotice ? (
        <p
          role={downloadNotice.tone === 'error' ? 'alert' : 'status'}
          className={cn('mt-4 text-xs', downloadNotice.tone === 'error' ? 'text-warning' : 'text-muted-foreground')}
        >
          {downloadNotice.text}
        </p>
      ) : null}

      {run.verification?.verdict === 'FAIL' && files.length > 0 && !completed ? (
        <Notice tone="warning" icon={<ShieldAlert />} className="mt-4">
          <span>
            Verification round {run.verification.round + 1} failed. {run.verification.summary}
          </span>
        </Notice>
      ) : null}

      {files.length === 0 && pending.length === 0 ? (
        <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
          {failed
            ? 'No files were produced before this run failed.'
            : 'The Orchestrator has not planned any deliverables yet.'}
        </p>
      ) : (
        <ul className="mt-4 space-y-2.5">
          {files.map((file) => {
            const open = openFileId === file.id
            const contentId = `deliverable-${file.id}`
            const badge = fileBadge(file, run)
            const binary = BINARY_FORMATS.has(file.format)
            return (
              <li
                key={file.id}
                className="glass-inset rounded-xl transition-colors duration-200 animate-in fade-in slide-in-from-bottom-1 hover:border-accent/25"
              >
                <div className="flex flex-wrap items-center gap-3 p-3.5">
                  <span
                    aria-hidden="true"
                    className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-accent/25 bg-accent/10 text-accent"
                  >
                    <FileText className="size-4.5" />
                  </span>
                  <div className="min-w-0 flex-1 basis-48">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-medium">{file.name}</p>
                      <Badge tone={badge.tone}>{badge.label}</Badge>
                    </div>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{file.summary}</p>
                    <p className="mt-1 font-mono text-[10px] tracking-[0.12em] text-muted-foreground/80 uppercase">
                      {titleCase(file.kind)} · {file.format.toUpperCase()} · {formatSize(formatBytes(file.sizeBytes))}
                      {file.revision > 1 ? ` · revision ${file.revision}` : ''}
                    </p>
                  </div>
                  <Button
                    variant="glass"
                    size="sm"
                    aria-expanded={open}
                    aria-controls={contentId}
                    onClick={() => setOpenFileId(open ? null : file.id)}
                  >
                    <Eye />
                    {open ? 'Hide preview' : 'Preview'}
                  </Button>
                  <Button
                    variant="glass"
                    size="sm"
                    onClick={() => download(file)}
                    aria-label={`Download ${file.name}`}
                  >
                    <Download />
                    Download
                  </Button>
                </div>
                {open ? (
                  <div id={contentId} className="border-t border-border px-3.5 pt-3 pb-3.5">
                    <p className="mb-2 text-[11px] leading-relaxed text-muted-foreground">
                      {binary
                        ? `Text preview of the content written into the generated ${file.format.toUpperCase()}. Download to open the formatted document.`
                        : 'This is the exact content of the generated file.'}
                    </p>
                    <pre className="max-h-96 overflow-auto rounded-lg border border-white/10 bg-background/60 p-4 font-mono text-[11.5px] leading-relaxed whitespace-pre-wrap text-foreground/85">
                      {file.previewText || 'No preview text is available for this file.'}
                    </pre>
                  </div>
                ) : null}
              </li>
            )
          })}

          {pending.map((spec) => (
            <li
              key={spec.id}
              className="flex items-center gap-3 rounded-xl border border-dashed border-white/10 bg-white/[0.02] p-3.5"
            >
              <span
                aria-hidden="true"
                className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-border bg-elevated/50 text-muted-foreground"
              >
                <Lock className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-foreground/80">{spec.name}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{spec.summary}</p>
                <p className="mt-1 font-mono text-[10px] tracking-[0.12em] text-muted-foreground/80 uppercase">
                  {spec.format.toUpperCase()} · {spec.requiredSections.length} required sections
                </p>
              </div>
              <Badge tone={generating ? 'primary' : 'neutral'} dot pulse={generating}>
                {generating ? 'In progress' : failed ? 'Not produced' : 'Planned'}
              </Badge>
            </li>
          ))}
        </ul>
      )}

      {completed && files.length > 0 ? (
        <p className="mt-4 flex items-center gap-1.5 text-[11px] leading-relaxed text-muted-foreground">
          <CircleCheck aria-hidden="true" className="size-3.5 shrink-0 text-positive" />
          Every file above passed automated inspection and content verification before this run was marked complete.
        </p>
      ) : null}
    </Panel>
  )
}
