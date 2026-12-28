import { createStructuredCompletion, createTextCompletion, type AiCompletionMeta } from '@/lib/ai/provider'
import { FORMAT_LABEL } from '@/lib/agents/labels'
import type { DeliverableSpec, ResearchResult, RunPlan } from '@/lib/agents/types'
import { renderDeliverable, type DeckContent, type DeliverableContent, type RenderContext } from '@/lib/deliverables'
import { inspectDeliverable, type InspectionOutcome } from '@/lib/deliverables/inspect'
import {
  CREATION_AGENT_CORE,
  CREATION_CSV_RULES,
  CREATION_MARKDOWN_RULES,
  pptxSchema,
} from './agents'
import { invalidResponse, isRecord, languageInstruction, languageName, readList, readText } from './io'

export interface CreationFeedback {
  round: number
  /** Issues that apply specifically to this deliverable. */
  issues: string[]
  /** Imperative fixes from the Verification Agent. */
  fixes: string[]
  previous?: DeliverableContent
}

export interface CreationRequest {
  prompt: string
  language: string
  plan: RunPlan
  research: ResearchResult
  spec: DeliverableSpec
  round: number
  feedback: CreationFeedback | null
  timeoutMs: number
  attempt: number
  onProvider?: (info: AiCompletionMeta) => void
}

export interface GeneratedArtifact {
  spec: DeliverableSpec
  fileId: string
  fileName: string
  buffer: Buffer
  mimeType: string
  previewText: string
  inspection: InspectionOutcome
  revision: number
  /** The content the file was rendered from; passed back to the agent on revision. */
  content: DeliverableContent
}

const MAX_PREVIOUS_CHARS = 11_000

const MAX_CREATION_SOURCES = 8
const MAX_CREATION_EXCERPT_CHARS = 900

function researchPayload(research: ResearchResult) {
  return {
    summary: research.summary,
    key_findings: research.keyFindings,
    assumptions: research.assumptions,
    open_questions: research.openQuestions,
    limitations: research.limitations,
    web_sources: research.sources.slice(0, MAX_CREATION_SOURCES).map((source) => ({
      id: source.id,
      title: source.title,
      url: source.url,
      published_date: source.publishedDate,
      excerpt: source.excerpt.slice(0, MAX_CREATION_EXCERPT_CHARS),
    })),
  }
}

/** The only external URLs this deliverable is allowed to cite. */
function sourceList(research: ResearchResult): string[] {
  const sources = research.sources.slice(0, MAX_CREATION_SOURCES)
  if (sources.length === 0) return []
  return [
    '',
    'Web sources retrieved by the Research Agent — the only URLs you may cite:',
    ...sources.map(
      (source) =>
        `${source.id}: ${source.title} — ${source.url ?? 'no URL'}${source.publishedDate ? ` (published ${source.publishedDate})` : ''}`,
    ),
  ]
}

function revisionsBlock(feedback: CreationFeedback | null): string[] {
  if (!feedback) return []
  const previousText =
    feedback.previous?.markdown ?? feedback.previous?.text ?? (feedback.previous?.deck ? JSON.stringify(feedback.previous.deck, null, 2) : '')
  return [
    '',
    `REVISION REQUIRED — verification round ${feedback.round} failed for this file.`,
    'Fix every issue below and return the complete corrected file (not just the changed parts).',
    ...(feedback.issues.length > 0 ? ['Issues found:', ...feedback.issues.map((issue) => `- ${issue}`)] : []),
    ...(feedback.fixes.length > 0 ? ['Required fixes:', ...feedback.fixes.map((fix) => `- ${fix}`)] : []),
    ...(previousText
      ? ['', 'Previous version (for reference only — rewrite it with the fixes applied):', '"""', previousText.slice(0, MAX_PREVIOUS_CHARS), '"""']
      : []),
  ]
}

function deliverableBrief(input: CreationRequest): string[] {
  const { spec, plan, prompt, language } = input
  return [
    `Mission instruction from the user:\n"""\n${prompt}\n"""`,
    '',
    `Plan requirements:\n${plan.requirements.map((requirement) => `- ${requirement}`).join('\n')}`,
    '',
    `Research Agent brief (JSON):\n${JSON.stringify(researchPayload(input.research))}`,
    ...sourceList(input.research),
    '',
    'Deliverable to create:',
    `- File: ${spec.name}`,
    `- Format: ${FORMAT_LABEL[spec.format]} (${spec.format})`,
    `- Purpose: ${spec.summary}`,
    `- Required sections (use these exact headings, in order): ${spec.requiredSections.join(' | ')}`,
    ...(spec.tags.length > 0 ? [`- Topics: ${spec.tags.join(', ')}`] : []),
    `- Language: ${languageName(language)}`,
  ]
}

function parseDeck(raw: unknown, spec: DeliverableSpec): DeckContent {
  if (!isRecord(raw)) invalidResponse('The Creation Agent returned an unreadable presentation deck. Retrying.')
  const title = readText(raw.title).slice(0, 140) || spec.name.replace(/\.[a-z]+$/i, '')
  const subtitle = readText(raw.subtitle).slice(0, 260)
  const rawSlides = Array.isArray(raw.slides) ? raw.slides : []
  const targetContentSlides = Math.max(1, (spec.minSlides || 6) - 1)
  const slides: DeckContent['slides'] = []
  for (const item of rawSlides) {
    if (!isRecord(item)) continue
    const slideTitle = readText(item.title).slice(0, 160)
    const bullets = readList(item.bullets, 6)
    if (!slideTitle) continue
    // Drop a redundant "Title Slide" / "Cover" slide only when we still meet the requested count.
    if (
      /^(title|cover|opening)\s*(slide|page)?$/i.test(slideTitle.trim()) &&
      rawSlides.length > targetContentSlides
    ) {
      continue
    }
    slides.push({ title: slideTitle, bullets, notes: readText(item.notes).slice(0, 700) })
  }
  if (slides.length === 0) {
    invalidResponse('The Creation Agent returned a presentation deck with no content slides. Retrying.')
  }
  return { title, subtitle, slides }
}

async function generateContent(input: CreationRequest): Promise<DeliverableContent> {
  const { spec } = input
  const brief = deliverableBrief(input).join('\n')
  const revision = revisionsBlock(input.feedback)
  const systemLanguage = languageInstruction(input.language)

  if (spec.format === 'pptx') {
    const contentSlideTarget = Math.max(1, (spec.minSlides || 6) - 1)
    const completion = await createStructuredCompletion({
      schemaName: 'missionzero_presentation_deck',
      schema: pptxSchema,
      system: `${CREATION_AGENT_CORE}\n\n${systemLanguage}\n\nYou are writing a presentation deck that will be rendered into a real PowerPoint (.pptx) file. The cover slide is added automatically from your title and subtitle, so "slides" contains only content slides.`,
      user: [
        brief,
        '',
        `Deck requirements:`,
        `- The cover slide is added automatically from "title" and "subtitle". "slides" contains content slides ONLY — never add your own title, cover or opening slide, and never create a slide titled "Title Slide" or "Cover".`,
        `- Write exactly ${contentSlideTarget} content slides so the finished deck has exactly ${spec.minSlides || 6} slides including the automatic cover. Do not write more or fewer content slides unless the revision instructions explicitly ask for a different count.`,
        `- Each required section should be the title (or be clearly covered by the title and bullets) of one content slide, in the given order.`,
        `- Each slide: a short title (at most 10 words), 3 to 5 concise bullets (each at most 18 words), and one or two sentences of speaker notes.`,
        `- The bullets must carry real substance — facts, specifics, steps, numbers with clear labels — not vague headings.`,
        `- When the brief lists web sources, name the source for each external fact in that slide's speaker notes as "<source title> — <exact URL>", using only URLs from the list. Never invent a URL.`,
        ...revision,
        '',
        'Return the structured deck now.',
      ].join('\n'),
      maxTokens: input.attempt > 1 ? 8192 : 7000,
      timeoutMs: input.timeoutMs,
    })
    input.onProvider?.(completion)
    return { deck: parseDeck(completion.data, spec) }
  }

  const isCsv = spec.format === 'csv'
  const isStructuredDocument = spec.format === 'pdf' || spec.format === 'docx'
  const system = [
    CREATION_AGENT_CORE,
    isCsv ? CREATION_CSV_RULES : CREATION_MARKDOWN_RULES,
    isStructuredDocument
      ? `This Markdown will be rendered into a formatted ${FORMAT_LABEL[spec.format]} document, so structure matters: every required section must be a "## " heading, and tables/bullets/callouts should be valid Markdown.`
      : '',
    systemLanguage,
  ]
    .filter(Boolean)
    .join('\n\n')

  const targetWords = isCsv
    ? '6 to 15 data rows'
    : spec.kind === 'checklist'
      ? '450 to 750 words'
      : '750 to 1100 words'

  const completion = await createTextCompletion({
    system,
    user: [
      brief,
      '',
      `Writing requirements:`,
      `- Length: ${targetWords}.`,
      ...(isCsv
        ? ['- The first row is the CSV header; every row has the same column count.']
        : [
            '- Start with "# <Document title>".',
            '- Then write each required section as "## <exact section heading>" in the given order.',
          ]),
      '- Replace generic statements with specific, actionable content grounded in the instruction and research brief.',
      ...(isCsv || input.research.sources.length === 0
        ? []
        : [
            '- Ground every external fact in the retrieved web sources, cite them inline with their exact URLs, and end with a final level-2 section listing each source you used as "<title> — <url>".',
          ]),
      ...revision,
      '',
      isCsv ? 'Write the complete CSV file now. Output only the CSV.' : 'Write the complete file contents now. Output only the file.',
    ].join('\n'),
    maxTokens: input.attempt > 1 ? 8192 : 7200,
    timeoutMs: input.timeoutMs,
  })
  input.onProvider?.(completion)

  const text = completion.text.trim()
  if (isCsv) {
    const rows = text.split('\n').filter((line) => line.trim().length > 0)
    if (rows.length < 3 || !rows[0].includes(',') || text.length < 60) {
      invalidResponse('The Creation Agent returned CSV content that was empty or too short. Retrying.')
    }
    return { text }
  }
  if (text.length < 140) {
    invalidResponse('The Creation Agent returned content that was too short to be a finished deliverable. Retrying.')
  }
  return { markdown: text }
}

export async function createDeliverable(input: CreationRequest & { runId: string }): Promise<GeneratedArtifact> {
  const content = await generateContent(input)
  const { spec, plan } = input
  const generatedAt = new Date().toISOString()
  const ctx: RenderContext = {
    title: spec.name.replace(/\.(pdf|docx|pptx|md|txt|csv)$/i, ''),
    subtitle: spec.summary,
    missionTitle: plan.title,
    format: spec.format,
    generatedAt,
    styleHint: input.prompt,
  }
  const rendered = await renderDeliverable(spec, content, ctx)
  const fileId = `file_${input.runId.replace(/^run_/, '')}_${spec.id}`
  const inspection = await inspectDeliverable({
    spec,
    format: spec.format,
    buffer: rendered.buffer,
    fileId,
    fileName: spec.name,
  })
  return {
    spec,
    fileId,
    fileName: spec.name,
    buffer: rendered.buffer,
    mimeType: rendered.mimeType,
    previewText: rendered.previewText.slice(0, 3000),
    inspection,
    revision: input.round + 1,
    content,
  }
}
