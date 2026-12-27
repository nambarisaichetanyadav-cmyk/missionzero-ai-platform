'use client'

import { ExternalLink, LoaderCircle, Search, ShieldAlert } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Panel, PanelHeading } from '@/components/ui/panel'
import type { MissionRunRecord, ResearchSource } from '@/lib/agents/types'
import { safeHttpUrl } from '@/lib/security/url'

function seconds(ms: number): string {
  return `${Math.max(0.1, ms / 1000).toFixed(1)}s`
}

function SourceRow({ source, index }: { source: ResearchSource; index: number }) {
  const url = safeHttpUrl(source.url)
  const meta = [source.domain, source.publishedDate ? `Published ${source.publishedDate}` : null].filter(Boolean)
  return (
    <li className="rounded-xl border border-border bg-background/35 px-3.5 py-3">
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="nums mt-0.5 shrink-0 font-mono text-[10px] text-accent">
          {source.id ?? `s${index + 1}`}
        </span>
        <div className="min-w-0 flex-1">
          {url ? (
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="group inline-flex items-start gap-1.5 rounded text-sm leading-snug font-medium text-foreground underline-offset-4 outline-none hover:text-accent hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="text-balance">{source.title}</span>
              <ExternalLink
                aria-hidden="true"
                className="mt-0.5 size-3.5 shrink-0 text-muted-foreground transition-colors group-hover:text-accent"
              />
              <span className="sr-only"> (opens the original source in a new tab)</span>
            </a>
          ) : (
            <span className="text-sm leading-snug font-medium text-foreground/90">{source.title}</span>
          )}
          {meta.length > 0 ? (
            <p className="mt-1 font-mono text-[10px] tracking-[0.12em] text-muted-foreground uppercase">{meta.join(' · ')}</p>
          ) : null}
          {source.snippet ? (
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{source.snippet}</p>
          ) : null}
        </div>
      </div>
    </li>
  )
}

/**
 * Shows the live web research for a run: what Tavily is searching while the
 * Research Agent works, the pages it actually retrieved with clickable links,
 * publication dates and extracted snippets, and the clear error when the
 * search failed.
 */
export function ResearchSources({ run }: { run: MissionRunRecord }) {
  const research = run.research
  const searching = run.status === 'research' && !research
  const researchFailed = run.status === 'failed' && (run.error?.code ?? '').startsWith('research_')

  if (!searching && !research && !researchFailed) return null

  const sources = research?.sources ?? []
  const queries = research?.queries ?? []
  const limitations = research?.limitations ?? []
  const notConfigured = run.error?.code === 'research_not_configured'
  const researchEvents = run.events.filter((event) => event.stage === 'research')
  const latestResearchEvent = researchEvents[researchEvents.length - 1]

  return (
    <Panel className="p-5 sm:p-6">
      <PanelHeading
        eyebrow="Web research"
        title="Sources & evidence"
        description="Real pages retrieved by Tavily on the server during this run. Links open the original source in a new tab; nothing is listed that the search did not return."
        action={
          searching ? (
            <Badge tone="accent" dot pulse>
              Searching
            </Badge>
          ) : sources.length > 0 ? (
            <Badge tone="positive" dot>
              Tavily · {sources.length} source{sources.length === 1 ? '' : 's'}
            </Badge>
          ) : researchFailed ? (
            <Badge tone="danger" dot>
              Search failed
            </Badge>
          ) : null
        }
      />

      {researchFailed ? (
        <div role="alert" className="mt-4 rounded-xl border border-destructive/25 bg-destructive/8 px-3.5 py-3">
          <p className="flex items-center gap-2 text-xs font-medium text-destructive">
            <ShieldAlert aria-hidden="true" className="size-3.5 shrink-0" />
            Web research failed — nothing was invented
          </p>
          <p className="mt-1 text-xs leading-relaxed text-foreground/90">{run.error?.message}</p>
          {notConfigured ? (
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              Add TAVILY_API_KEY to the server environment (Vars in the top-right settings), then send the instruction again.
              The key is only ever read on the server and never reaches the browser.
            </p>
          ) : null}
          <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
            The run stopped at the research stage instead of continuing with unsupported content.
          </p>
        </div>
      ) : null}

      {searching ? (
        <div className="mt-4 space-y-3" role="status" aria-live="polite">
          <p className="flex items-center gap-2 text-sm leading-relaxed text-foreground/85">
            <LoaderCircle aria-hidden="true" className="size-3.5 shrink-0 animate-spin text-accent" />
            Searching the live web with Tavily…
          </p>
          {latestResearchEvent ? (
            <p className="text-xs leading-relaxed text-foreground/80">{latestResearchEvent.message}</p>
          ) : null}
          {run.plan?.researchFocus?.length ? (
            <ul className="flex flex-wrap gap-1.5">
              {run.plan.researchFocus.map((focus) => (
                <li
                  key={focus}
                  className="rounded-full border border-border bg-elevated/60 px-2.5 py-1 text-[11px] leading-relaxed text-muted-foreground"
                >
                  {focus}
                </li>
              ))}
            </ul>
          ) : null}
          <p className="text-xs leading-relaxed text-muted-foreground">
            Each query is logged in the execution timeline as it returns, and the sources appear here as soon as they are
            retrieved.
          </p>
        </div>
      ) : null}

      {research ? (
        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 font-mono text-[10px] tracking-[0.12em] text-muted-foreground uppercase">
            <span className="inline-flex items-center gap-1.5">
              <Search aria-hidden="true" className="size-3" />
              Tavily Search
            </span>
            {queries.length > 0 ? (
              <span>
                {queries.length} quer{queries.length === 1 ? 'y' : 'ies'}
              </span>
            ) : null}
            <span>
              {sources.length} source{sources.length === 1 ? '' : 's'}
            </span>
            <span>{seconds(research.durationMs)}</span>
          </div>

          {queries.length > 0 ? (
            <ul className="space-y-1.5">
              {queries.map((entry) => (
                <li key={entry.query} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs leading-relaxed">
                  <Search aria-hidden="true" className="size-3 shrink-0 text-muted-foreground" />
                  <span className="text-foreground/85">“{entry.query}”</span>
                  {entry.failure ? (
                    <span className="text-warning">failed — {entry.failure}</span>
                  ) : (
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {entry.sourceCount} result{entry.sourceCount === 1 ? '' : 's'}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          ) : null}

          {sources.length > 0 ? (
            <ol className="space-y-2">
              {sources.map((source, index) => (
                <SourceRow key={source.url ?? `${source.title}-${index}`} source={source} index={index} />
              ))}
            </ol>
          ) : (
            <p className="text-sm leading-relaxed text-muted-foreground">No web pages were retrieved for this run.</p>
          )}

          {limitations.length > 0 ? (
            <div className="rounded-xl border border-border bg-elevated/30 px-3.5 py-3">
              <p className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">Limitations</p>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs leading-relaxed text-muted-foreground">
                {limitations.slice(0, 4).map((line, index) => (
                  <li key={index}>{line}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
    </Panel>
  )
}
