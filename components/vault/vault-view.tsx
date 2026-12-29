'use client'

import { useAuth } from '@clerk/nextjs'
import { useMemo, useState } from 'react'
import Link from 'next/link'
import useSWR from 'swr'
import {
  ArrowUpRight,
  ClipboardList,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Presentation,
  RotateCcw,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { PageHeader } from '@/components/shell/page-header'
import { useMissionState } from '@/components/providers/mission-provider'
import { TimeAgo } from '@/components/shared/time-ago'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { SearchInput, Segmented, Select } from '@/components/ui/controls'
import { Sheet } from '@/components/ui/overlay'
import { Notice, Panel } from '@/components/ui/panel'
import { formatBytes } from '@/lib/agents/labels'
import type { MissionFileMeta } from '@/lib/agents/types'
import { ApiError, apiGet } from '@/lib/api-client'
import { agentMap } from '@/lib/demo-data'
import { downloadFromUrl, downloadTextFile, formatDateTime, formatSize, titleCase } from '@/lib/format'
import type { FileKind, Tone, VaultFile } from '@/lib/types'
import { toneSoft, toneText } from '@/lib/tone'
import { cn } from '@/lib/utils'

const KIND_META: Record<FileKind, { icon: LucideIcon; tone: Tone; plural: string }> = {
  document: { icon: FileText, tone: 'primary', plural: 'Documents' },
  presentation: { icon: Presentation, tone: 'accent', plural: 'Presentations' },
  report: { icon: FileSpreadsheet, tone: 'positive', plural: 'Reports' },
  checklist: { icon: ClipboardList, tone: 'warning', plural: 'Checklists' },
}

type KindFilter = 'all' | FileKind
type SortKey = 'newest' | 'oldest' | 'name' | 'largest'

const BINARY_FORMATS = new Set(['pdf', 'docx', 'pptx'])

function toVaultFile(file: MissionFileMeta): VaultFile {
  return {
    id: file.id,
    name: file.name,
    kind: file.kind,
    format: file.format,
    sizeKb: formatBytes(file.sizeBytes),
    createdAt: file.createdAt,
    agentId: 'document',
    missionTitle: file.missionTitle,
    summary: file.summary,
    content: file.previewText ?? '',
    tags: file.tags,
    sources: 'sarvam',
    downloadUrl: file.downloadUrl,
    missionId: file.runId,
    revision: file.revision,
    verified: file.verified,
    storage: 'live',
  }
}

export function VaultView() {
  const { userId, isLoaded } = useAuth()
  const localFiles = useMissionState((state) => state.files)
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<KindFilter>('all')
  const [sort, setSort] = useState<SortKey>('newest')
  const [openFileId, setOpenFileId] = useState<string | null>(null)
  const [downloadNotice, setDownloadNotice] = useState<{ tone: 'info' | 'error'; text: string } | null>(null)

  const { data, error: liveError } = useSWR<{ ok: true; files: MissionFileMeta[] }>(
    isLoaded && userId ? ['/api/files', userId] : null,
    ([url]: [string, string]) => apiGet<{ ok: true; files: MissionFileMeta[] }>(url),
    {
      refreshInterval: 45_000,
      revalidateOnFocus: false,
      dedupingInterval: 15_000,
      shouldRetryOnError: (err) => !(err instanceof ApiError) || (err.status !== 401 && err.status !== 403),
    },
  )
  const liveFiles = useMemo(() => (data?.files ?? []).map(toVaultFile), [data])
  const files = useMemo(() => liveFiles, [liveFiles])
  void localFiles

  const searched = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return files.filter((file) => {
      if (kind !== 'all' && file.kind !== kind) return false
      if (!needle) return true
      return `${file.name} ${file.summary} ${file.tags.join(' ')} ${file.missionTitle}`.toLowerCase().includes(needle)
    })
  }, [files, query, kind])

  const visible = useMemo(() => {
    const list = [...searched]
    if (sort === 'newest') list.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    if (sort === 'oldest') list.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    if (sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name))
    if (sort === 'largest') list.sort((a, b) => b.sizeKb - a.sizeKb)
    return list
  }, [searched, sort])

  const countFor = (value: KindFilter) =>
    value === 'all' ? files.length : files.filter((file) => file.kind === value).length

  const filtersActive = query !== '' || kind !== 'all' || sort !== 'newest'
  const openFile = files.find((file) => file.id === openFileId) ?? null

  function clearFilters() {
    setQuery('')
    setKind('all')
    setSort('newest')
  }

  async function download(file: VaultFile) {
    setDownloadNotice(null)
    if (!file.downloadUrl) {
      downloadTextFile({ name: file.name, format: file.format, content: file.content })
      return
    }
    const outcome = await downloadFromUrl(file.downloadUrl, file.name)
    if (outcome === 'saved') {
      setDownloadNotice({ tone: 'info', text: `${file.name} download started — check your browser's downloads.` })
    } else if (outcome === 'opened-tab') {
      setDownloadNotice({ tone: 'info', text: `${file.name} opened in a new tab — your browser saves it from there.` })
    } else {
      setDownloadNotice({ tone: 'error', text: `Couldn't save ${file.name}. Check your connection and try again.` })
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="File Vault"
        title="Everything your agents produced, ready to take."
        description="Documents, presentations, reports and checklists generated by your finished missions. Files are saved privately to your account and downloaded as real PDF, DOCX or PPTX files."
        actions={
          <Badge tone={liveFiles.length > 0 ? 'accent' : 'neutral'}>
            {files.length} {files.length === 1 ? 'file' : 'files'}
          </Badge>
        }
      />

      <Panel className="mb-5 p-4 sm:p-5">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search by file name, summary or mission…"
            ariaLabel="Search files"
            className="xl:max-w-md"
          />
          <div className="flex flex-wrap items-center gap-2">
            <Select aria-label="Sort files" value={sort} onChange={(event) => setSort(event.target.value as SortKey)}>
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="name">Name A–Z</option>
              <option value="largest">Largest first</option>
            </Select>
            {filtersActive ? (
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                <RotateCcw />
                Clear
              </Button>
            ) : null}
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <Segmented<KindFilter>
            ariaLabel="Filter files by type"
            value={kind}
            onChange={setKind}
            options={[
              { value: 'all', label: 'All', count: countFor('all') },
              { value: 'document', label: 'Documents', count: countFor('document') },
              { value: 'presentation', label: 'Presentations', count: countFor('presentation') },
              { value: 'report', label: 'Reports', count: countFor('report') },
              { value: 'checklist', label: 'Checklists', count: countFor('checklist') },
            ]}
          />
          <div className="flex flex-wrap items-center gap-3">
            {liveError ? (
              <span className="text-xs text-warning">Live files unavailable — showing saved vault items.</span>
            ) : null}
            <span className="text-xs text-muted-foreground">
              Showing <span className="nums">{visible.length}</span> of <span className="nums">{files.length}</span> files
            </span>
          </div>
        </div>
      </Panel>

      {downloadNotice ? (
        <p
          role={downloadNotice.tone === 'error' ? 'alert' : 'status'}
          className={cn('mb-4 text-xs', downloadNotice.tone === 'error' ? 'text-warning' : 'text-muted-foreground')}
        >
          {downloadNotice.text}
        </p>
      ) : null}

      {visible.length === 0 ? (
        <Panel className="flex flex-col items-center gap-3 p-10 text-center">
          <p className="text-sm font-medium">
            {files.length === 0 ? 'No generated files yet.' : 'No files match this search.'}
          </p>
          <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
            {files.length === 0
              ? 'Run your first mission in AI Workspace to generate real PDF, DOCX, PPTX or Markdown deliverables.'
              : 'Try a broader term, or switch back to all file types.'}
          </p>
          {files.length === 0 ? (
            <Link
              href="/workspace"
              className="inline-flex items-center gap-1.5 rounded-full border border-accent/35 bg-accent/15 px-3.5 py-1.5 text-xs font-medium text-accent transition-colors hover:bg-accent/25"
            >
              Open AI Workspace
              <ArrowUpRight className="size-3.5" />
            </Link>
          ) : (
            <Button variant="glass" size="sm" onClick={clearFilters}>
              <RotateCcw />
              Clear filters
            </Button>
          )}
        </Panel>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((file, index) => {
            const meta = KIND_META[file.kind]
            const Icon = meta.icon
            return (
              <li key={file.id} className="animate-rise" style={{ animationDelay: `${Math.min(index, 6) * 30}ms` }}>
                <Panel className="group flex h-full flex-col gap-4 p-5 transition-colors hover:border-white/16">
                  <div className="flex items-start justify-between gap-3">
                    <span
                      aria-hidden="true"
                      className={cn(
                        'inline-flex size-11 shrink-0 items-center justify-center rounded-xl border',
                        toneSoft[meta.tone],
                      )}
                    >
                      <Icon className="size-5" />
                    </span>
                    <div className="flex flex-col items-end gap-1.5">
                      <Badge tone={meta.tone}>{titleCase(file.kind)}</Badge>
                      <span className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
                        {file.format} · {formatSize(file.sizeKb)}
                        {file.revision && file.revision > 1 ? ` · rev ${file.revision}` : ''}
                      </span>
                      {file.storage === 'live' ? (
                        <Badge tone={file.verified ? 'positive' : 'warning'}>
                          {file.verified ? 'Verified' : 'Unverified'}
                        </Badge>
                      ) : null}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <h2 className="text-[15px] leading-snug font-medium tracking-tight text-balance">{file.name}</h2>
                    <p className="line-clamp-3 text-[13px] leading-relaxed text-muted-foreground">{file.summary}</p>
                  </div>

                  <dl className="mt-auto space-y-1.5 border-t border-border/70 pt-3.5 text-xs">
                    <div className="flex items-center justify-between gap-3">
                      <dt className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">Agent</dt>
                      <dd className={cn('truncate', toneText[agentMap[file.agentId].tone])}>
                        {agentMap[file.agentId].name}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">Created</dt>
                      <dd className="text-foreground/85">
                        <TimeAgo iso={file.createdAt} />
                      </dd>
                    </div>
                  </dl>

                  <div className="flex items-center gap-2">
                    <Button variant="glass" size="sm" className="flex-1" onClick={() => setOpenFileId(file.id)}>
                      <Eye />
                      Preview
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      className="flex-1"
                      onClick={() => download(file)}
                      aria-label={`Download ${file.name}`}
                    >
                      <Download />
                      Download
                    </Button>
                  </div>
                </Panel>
              </li>
            )
          })}
        </ul>
      )}

      <p className="pt-5 text-xs leading-relaxed text-muted-foreground">
        Files generated by your AI Workspace runs are saved privately to your account and marked verified only after the
        Verification Agent passes them. Downloads serve the exact generated file bytes.
      </p>

      <Sheet
        open={Boolean(openFile)}
        onClose={() => setOpenFileId(null)}
        eyebrow={openFile ? `${titleCase(openFile.kind)} · ${openFile.format.toUpperCase()}` : 'File preview'}
        title={openFile?.name ?? 'File preview'}
        footer={
          openFile ? (
            <div className="flex items-center justify-between gap-3">
              <span className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
                {formatSize(openFile.sizeKb)} · {formatDateTime(openFile.createdAt)}
              </span>
              <Button size="sm" onClick={() => download(openFile)}>
                <Download />
                Download file
              </Button>
            </div>
          ) : null
        }
      >
        {openFile ? (
          <div className="space-y-4">
            <p className="text-sm leading-relaxed text-muted-foreground">{openFile.summary}</p>
            <dl className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-background/35 p-4 text-xs">
              <div>
                <dt className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">Agent</dt>
                <dd className="mt-1 text-foreground/90">{agentMap[openFile.agentId].name}</dd>
              </div>
              <div>
                <dt className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">Mission</dt>
                <dd className="mt-1 text-foreground/90">{openFile.missionTitle}</dd>
              </div>
            </dl>
            <Notice>
              {openFile.storage === 'live'
                ? openFile.verified
                  ? `Generated by the Creation Agent and verified by the Verification Agent. The download serves the actual ${openFile.format.toUpperCase()} file from this run.`
                  : `Generated by the Creation Agent in a run that has not passed verification. The download serves the actual ${openFile.format.toUpperCase()} file produced so far.`
                : `This is sample content. The download writes exactly this ${openFile.format.toUpperCase()} source to your device.`}
            </Notice>
            {openFile.storage === 'live' && openFile.missionId ? (
              <Link
                href={`/workspace?run=${openFile.missionId}`}
                className="inline-flex items-center gap-1 text-xs font-medium text-accent underline-offset-4 hover:underline"
              >
                Open the run and its verification evidence
                <ArrowUpRight className="size-3" />
              </Link>
            ) : null}
            {BINARY_FORMATS.has(openFile.format) ? (
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                Text preview of the content written into the generated {openFile.format.toUpperCase()}. Download for the
                formatted document.
              </p>
            ) : null}
            <pre className="max-h-[52vh] overflow-auto rounded-xl border border-border bg-background/55 p-4 font-mono text-[11.5px] leading-relaxed whitespace-pre-wrap text-foreground/85">
              {openFile.content || 'No preview text is available for this file.'}
            </pre>
          </div>
        ) : null}
      </Sheet>
    </>
  )
}
