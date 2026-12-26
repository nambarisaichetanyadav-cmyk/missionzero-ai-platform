import { createStructuredCompletion, type AiCompletionMeta } from '@/lib/ai/provider'
import type { DeliverableFormat, DeliverableKind, DeliverableSpec } from '@/lib/agents/types'
import { PLANNER_PROMPT, plannerSchema } from './agents'
import { buildFileName, invalidResponse, isRecord, languageInstruction, readEnum, readList, readText } from './io'

const KINDS: readonly DeliverableKind[] = ['document', 'presentation', 'report', 'checklist']
const FORMATS: readonly DeliverableFormat[] = ['pdf', 'docx', 'pptx', 'md', 'txt', 'csv']
const MAX_DELIVERABLES = 3

export interface PlannedMission {
  title: string
  summary: string
  outcome: string
  requirements: string[]
  researchFocus: string[]
  deliverables: DeliverableSpec[]
}

function kindForFormat(format: DeliverableFormat): DeliverableKind {
  if (format === 'pptx') return 'presentation'
  if (format === 'csv') return 'report'
  return 'document'
}

function minSlidesFor(format: DeliverableFormat, value: unknown): number {
  if (format !== 'pptx') return 0
  const parsed = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : 6
  return Math.min(20, Math.max(5, parsed))
}

/** Detects formats the user explicitly asked for, so a planner miss cannot drop them. */
function detectRequestedFormats(prompt: string): DeliverableFormat[] {
  const patterns: [DeliverableFormat, RegExp][] = [
    ['pdf', /\bpdf\b|\.pdf\b/i],
    ['docx', /\bdocx\b|\.docx\b|\bmicrosoft word\b|\bms word\b|\bword (document|file|format)\b/i],
    ['pptx', /\bpptx\b|\.pptx\b|\bpowerpoint\b|\bppt\b|\b(slide )?deck\b|\bslides?\b|\bpresentation\b/i],
    ['csv', /\bcsv\b|\.csv\b|\bspreadsheet\b/i],
    ['md', /\bmarkdown\b|\.md\b/i],
    ['txt', /\bplain text\b|\.txt\b/i],
  ]
  return patterns.filter(([, pattern]) => pattern.test(prompt)).map(([format]) => format)
}

function enforceRequestedFormats(deliverables: DeliverableSpec[], prompt: string): void {
  const requested = detectRequestedFormats(prompt)
  if (requested.length === 0) return
  const existing = new Set(deliverables.map((deliverable) => deliverable.format))
  const missing = requested.filter((format) => !existing.has(format))
  if (missing.length === 0) return

  const anyRequestedPresent = requested.some((format) => existing.has(format))
  for (const format of missing) {
    const target = deliverables[0]
    if (!target) return
    if (!anyRequestedPresent && !deliverables.some((deliverable) => requested.includes(deliverable.format))) {
      target.format = format
      target.kind = kindForFormat(format)
      target.minSlides = minSlidesFor(format, target.minSlides)
      target.tags = Array.from(new Set([...target.tags, format]))
      existing.add(format)
      continue
    }
    if (deliverables.length >= MAX_DELIVERABLES) continue
    const base = target.name.replace(/\.(pdf|docx|pptx|md|txt|csv)$/i, '')
    const clone: DeliverableSpec = {
      id: '',
      name: buildFileName(`${base} (${format.toUpperCase()})`, format),
      format,
      kind: kindForFormat(format),
      summary: target.summary,
      tags: Array.from(new Set([...target.tags, format])).slice(0, 4),
      requiredSections: [...target.requiredSections],
      minSlides: minSlidesFor(format, target.minSlides || 6),
    }
    deliverables.push(clone)
    existing.add(format)
  }
}

export function parsePlannedMission(raw: unknown, prompt: string): PlannedMission {
  if (!isRecord(raw)) invalidResponse('The Orchestrator returned an unreadable plan. Retrying the mission.')
  const title = readText(raw.title).slice(0, 140)
  const summary = readText(raw.summary).slice(0, 600)
  const outcome = readText(raw.outcome).slice(0, 400)
  if (!title || !summary) invalidResponse('The Orchestrator returned an incomplete plan. Retrying the mission.')

  const rawDeliverables = Array.isArray(raw.deliverables) ? raw.deliverables : []
  const deliverables: DeliverableSpec[] = []
  const usedNames = new Set<string>()
  for (const item of rawDeliverables) {
    if (!isRecord(item)) continue
    const format = readEnum(item.format, FORMATS)
    if (!format) continue
    const rawName = readText(item.name).slice(0, 120)
    let fileName = buildFileName(rawName || title, format)
    let counter = 2
    while (usedNames.has(fileName.toLowerCase())) {
      const base = fileName.replace(/\.(pdf|docx|pptx|md|txt|csv)$/i, '')
      fileName = buildFileName(`${base} (${counter})`, format)
      counter += 1
    }
    usedNames.add(fileName.toLowerCase())
    const minSlides = minSlidesFor(format, item.min_slides)
    let requiredSections = readList(item.required_sections, 6)
    if (format === 'pptx') {
      // The cover slide is rendered automatically from the deck title, so a
      // "Title Slide" section can never be satisfied by the content slides.
      requiredSections = requiredSections.filter(
        (section) => !/^(title|cover|opening)\s*(slide|page)?$/i.test(section.trim()),
      )
      const maxSections = Math.max(1, minSlides - 1)
      if (requiredSections.length > maxSections) requiredSections = requiredSections.slice(0, maxSections)
      if (requiredSections.length === 0) {
        invalidResponse('The Orchestrator planned a presentation without content slide sections. Retrying the mission.')
      }
    }
    deliverables.push({
      id: `d${deliverables.length + 1}`,
      name: fileName,
      format,
      kind: readEnum(item.kind, KINDS) ?? kindForFormat(format),
      summary: readText(item.summary).slice(0, 300) || 'Deliverable drafted by the Creation Agent.',
      tags: readList(item.tags, 4).map((tag) => tag.toLowerCase().slice(0, 28)),
      requiredSections,
      minSlides,
    })
    if (deliverables.length >= MAX_DELIVERABLES) break
  }
  if (deliverables.length === 0) {
    invalidResponse('The Orchestrator did not plan any deliverable file. Retrying the mission.')
  }
  enforceRequestedFormats(deliverables, prompt)
  deliverables.forEach((deliverable, index) => {
    deliverable.id = `d${index + 1}`
  })

  const requirements = readList(raw.requirements, 6)
  const researchFocus = readList(raw.research_focus, 4)

  return {
    title,
    summary,
    outcome: outcome || summary,
    requirements: requirements.length > 0 ? requirements : [summary],
    researchFocus: researchFocus.length > 0 ? researchFocus : [title],
    deliverables,
  }
}

export async function planMission(input: {
  prompt: string
  language: string
  timeoutMs: number
  onProvider?: (info: AiCompletionMeta) => void
}): Promise<PlannedMission> {
  const today = new Date().toISOString().slice(0, 10)
  const completion = await createStructuredCompletion({
    schemaName: 'missionzero_orchestrator_plan',
    schema: plannerSchema,
    system: `${PLANNER_PROMPT}\n\nToday's date is ${today}. ${languageInstruction(input.language)}`,
    user: `Mission instruction from the user:\n"""\n${input.prompt}\n"""\n\nReturn the execution plan and deliverables.`,
    maxTokens: 3000,
    timeoutMs: input.timeoutMs,
  })
  input.onProvider?.(completion)
  return parsePlannedMission(completion.data, input.prompt)
}
