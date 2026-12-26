import { createStructuredCompletion, type AiCompletionMeta } from '@/lib/ai/provider'
import type { ResearchQuery, ResearchResult, ResearchSource, RunPlan } from '@/lib/agents/types'
import { RESEARCH_PROMPT, researchSchema } from './agents'
import { invalidResponse, isRecord, languageInstruction, readList, readText } from './io'

const MAX_FOCUS_QUERIES = 4

export type ResearchBrief = Omit<ResearchResult, 'durationMs' | 'model'>

/**
 * Builds the Tavily queries for a mission from the Orchestrator's
 * research_focus topics, falling back to the mission title.
 */
export function buildResearchQueries(prompt: string, plan: RunPlan): string[] {
  const queries: string[] = []
  const seen = new Set<string>()
  const add = (raw: string) => {
    const query = raw.replace(/\s+/g, ' ').trim().slice(0, 220)
    if (query.length < 3) return
    const key = query.toLowerCase()
    if (seen.has(key)) return
    seen.add(key)
    queries.push(query)
  }

  for (const focus of plan.researchFocus) {
    add(focus)
    if (queries.length >= MAX_FOCUS_QUERIES) break
  }
  if (queries.length === 0) add(plan.title)
  if (queries.length === 0) add(prompt)
  return queries
}

/**
 * Parses the model's brief against the sources that were really retrieved. The
 * sources returned to the run are always the retrieved ones — the model can
 * only choose which of them to cite, never introduce a new source.
 */
export function parseResearchBrief(raw: unknown, sources: ResearchSource[], queries: ResearchQuery[]): ResearchBrief {
  if (!isRecord(raw)) invalidResponse('The Research Agent returned an unreadable brief. Retrying the mission.')
  const summary = readText(raw.summary).slice(0, 800)
  if (!summary) invalidResponse('The Research Agent returned an incomplete brief. Retrying the mission.')

  const citedIds = Array.isArray(raw.cited_source_ids)
    ? raw.cited_source_ids.filter((value): value is string => typeof value === 'string')
    : []
  const byId = new Map(sources.map((source) => [source.id, source]))
  const cited: ResearchSource[] = []
  for (const id of citedIds) {
    const source = byId.get(id)
    if (source && !cited.includes(source)) cited.push(source)
  }
  const ordered = [...cited, ...sources.filter((source) => !cited.includes(source))]

  const limitations = readList(raw.limitations, 5).filter(
    (line) => !/no live web|no web search|no external (data )?tools/i.test(line),
  )
  for (const entry of queries) {
    if (!entry.failure) continue
    limitations.push(`The web search for “${entry.query}” failed, so that query returned no sources: ${entry.failure}`)
  }

  return {
    summary,
    keyFindings: readList(raw.key_findings, 7),
    assumptions: readList(raw.assumptions, 4),
    openQuestions: readList(raw.open_questions, 4),
    sources: ordered,
    queries,
    limitations: limitations.slice(0, 6),
  }
}

export function researchPlanBrief(plan: RunPlan) {
  return {
    title: plan.title,
    summary: plan.summary,
    outcome: plan.outcome,
    requirements: plan.requirements,
    research_focus: plan.researchFocus,
    deliverables: plan.deliverables.map((deliverable) => ({
      name: deliverable.name,
      kind: deliverable.kind,
      format: deliverable.format,
      summary: deliverable.summary,
      required_sections: deliverable.requiredSections,
    })),
  }
}

/**
 * Turns retrieved web sources into the structured research brief. The web
 * search itself ran before this call (see runWebResearch); this step only
 * reads the pages that were actually retrieved.
 */
export async function researchMission(input: {
  prompt: string
  language: string
  plan: RunPlan
  sources: ResearchSource[]
  queries: ResearchQuery[]
  timeoutMs: number
  onProvider?: (info: AiCompletionMeta) => void
}): Promise<ResearchBrief> {
  const today = new Date().toISOString().slice(0, 10)
  const evidence = input.sources.map((source) => ({
    id: source.id,
    title: source.title,
    url: source.url,
    domain: source.domain,
    published_date: source.publishedDate,
    retrieved_by_query: source.query,
    excerpt: source.excerpt,
  }))
  const searchLog = input.queries
    .map((entry) =>
      entry.failure ? `"${entry.query}" (failed)` : `"${entry.query}" → ${entry.sourceCount} result(s)`,
    )
    .join('; ')

  const completion = await createStructuredCompletion({
    schemaName: 'missionzero_research_brief',
    schema: researchSchema,
    system: `${RESEARCH_PROMPT}\n\nToday's date is ${today}. ${languageInstruction(input.language)}`,
    user: [
      `Mission instruction from the user:\n"""\n${input.prompt}\n"""`,
      '',
      `Orchestrator plan (JSON):\n${JSON.stringify(researchPlanBrief(input.plan))}`,
      '',
      `Retrieved web sources — real pages returned by Tavily for this mission. These are the only citable sources (JSON):\n${JSON.stringify(evidence)}`,
      '',
      `Web searches executed: ${searchLog}.`,
      '',
      'Write the research brief for the research_focus topics using only the retrieved web sources above as external evidence. Cite sources by id and title (for example "s2 — <source title>") and list the ids you used in cited_source_ids.',
      'Never invent a source, URL, statistic or quote that is not in the retrieved sources. If the sources do not cover a topic, say so in limitations.',
    ].join('\n'),
    maxTokens: 2400,
    timeoutMs: input.timeoutMs,
  })
  input.onProvider?.(completion)
  return parseResearchBrief(completion.data, input.sources, input.queries)
}
