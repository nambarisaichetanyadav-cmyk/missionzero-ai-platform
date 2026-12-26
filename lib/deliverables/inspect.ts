import JSZip from 'jszip'
import mammoth from 'mammoth'
import { extractText, getDocumentProxy } from 'unpdf'
import type { CheckResult, DeliverableFormat, DeliverableSpec, InspectionStats } from '@/lib/agents/types'

export interface InspectionOutcome {
  ok: boolean
  error?: string
  format: DeliverableFormat
  stats: InspectionStats
  text: string
  extractedPreview: string
  checks: CheckResult[]
  passed: boolean
}

const PLACEHOLDER_PATTERN = /\bTBD\b|lorem ipsum|\[insert[^\]]*\]|\[placeholder[^\]]*\]|\bXXX\b|\bplaceholder text\b/i

const SECTION_STOP_WORDS = new Set([
  'and', 'the', 'for', 'with', 'from', 'that', 'this', 'into', 'your', 'our', 'are', 'was', 'were', 'will',
  'what', 'when', 'where', 'which', 'how', 'why', 'its', 'their', 'more', 'most', 'also', 'than', 'then',
])

function decodeXml(value: string): string {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number.parseInt(dec, 10)))
    .replace(/&amp;/g, '&')
}

function htmlToText(html: string): string {
  return decodeXml(
    html
      .replace(/<\s*br\s*\/?>/gi, '\n')
      .replace(/<\/\s*(p|div|h[1-6]|li|tr|table)\s*>/gi, '\n')
      .replace(/<\s*li[^>]*>/gi, '• ')
      .replace(/<\/\s*t[dh]\s*>/gi, ' | ')
      .replace(/<[^>]+>/g, ''),
  )
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
}

function countWords(text: string): number {
  return text.split(/\s+/).filter(Boolean).length
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let inQuotes = false
  const source = text.replace(/\r\n?/g, '\n')
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index]
    if (inQuotes) {
      if (char === '"') {
        if (source[index + 1] === '"') {
          cell += '"'
          index += 1
        } else {
          inQuotes = false
        }
      } else {
        cell += char
      }
      continue
    }
    if (char === '"') {
      inQuotes = true
      continue
    }
    if (char === ',') {
      row.push(cell.trim())
      cell = ''
      continue
    }
    if (char === '\n') {
      row.push(cell.trim())
      if (row.some(Boolean)) rows.push(row)
      row = []
      cell = ''
      continue
    }
    cell += char
  }
  row.push(cell.trim())
  if (row.some(Boolean)) rows.push(row)
  return rows
}

function latinTokens(value: string): string[] {
  return value
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token.length >= 3 && !SECTION_STOP_WORDS.has(token))
}

function tokenMatches(token: string, haystack: string): boolean {
  if (haystack.includes(token)) return true
  if (token.length > 5) {
    const stem = token.slice(0, Math.max(4, token.length - 2))
    return haystack.includes(stem)
  }
  return false
}

function charCoverage(target: string, haystack: string): number {
  const targetChars = Array.from(target.normalize('NFC').toLowerCase()).filter((char) => /[\p{L}\p{N}]/u.test(char))
  if (targetChars.length === 0) return 1
  const remaining = new Map<string, number>()
  for (const char of Array.from(haystack.normalize('NFC').toLowerCase())) {
    remaining.set(char, (remaining.get(char) ?? 0) + 1)
  }
  let found = 0
  for (const char of targetChars) {
    const count = remaining.get(char) ?? 0
    if (count > 0) {
      found += 1
      remaining.set(char, count - 1)
    }
  }
  return found / targetChars.length
}

function sectionPresent(section: string, normalizedHaystack: string, rawHaystack: string): boolean {
  const target = section.normalize('NFC').toLowerCase().trim()
  if (!target) return true
  if (normalizedHaystack.includes(target)) return true
  if (/\p{Script=Latin}/u.test(target)) {
    const tokens = latinTokens(target)
    if (tokens.length === 0) return normalizedHaystack.includes(target)
    const matched = tokens.filter((token) => tokenMatches(token, normalizedHaystack)).length
    return matched / tokens.length >= 0.7
  }
  return charCoverage(target, rawHaystack) >= 0.8
}

function normalizeForSearch(text: string): string {
  return text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function missingSections(spec: DeliverableSpec, text: string): string[] {
  const normalized = normalizeForSearch(text)
  return spec.requiredSections.filter((section) => !sectionPresent(section, normalized, text))
}

interface ExtractResult {
  ok: boolean
  error?: string
  text: string
  headings: string[]
  stats: Partial<InspectionStats>
  tableCount?: number
}

async function extractPdf(buffer: Buffer): Promise<ExtractResult> {
  try {
    const pdf = await getDocumentProxy(new Uint8Array(buffer))
    const extracted = await extractText(pdf, { mergePages: true })
    const rawText: unknown = extracted.text
    const text = typeof rawText === 'string' ? rawText : Array.isArray(rawText) ? rawText.map(String).join('\n') : ''
    return { ok: true, text, headings: [], stats: { pageCount: pdf.numPages } }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'The PDF could not be parsed.',
      text: '',
      headings: [],
      stats: {},
    }
  }
}

async function extractDocx(buffer: Buffer): Promise<ExtractResult> {
  try {
    const result = await mammoth.convertToHtml({ buffer })
    const html = result.value ?? ''
    const headings = Array.from(html.matchAll(/<h([1-3])[^>]*>([\s\S]*?)<\/h\1>/gi)).map((match) =>
      htmlToText(match[2]).replace(/\s+/g, ' ').trim(),
    )
    const text = htmlToText(html)
    const tableCount = (html.match(/<table[\s>]/gi) ?? []).length
    return { ok: true, text, headings: headings.filter(Boolean), stats: { tableCount } }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'The DOCX could not be parsed.',
      text: '',
      headings: [],
      stats: {},
    }
  }
}

async function extractPptx(buffer: Buffer): Promise<ExtractResult> {
  try {
    const zip = await JSZip.loadAsync(buffer)
    const slideNames = Object.keys(zip.files)
      .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
      .sort((a, b) => {
        const aNum = Number(a.match(/slide(\d+)\.xml$/)?.[1] ?? 0)
        const bNum = Number(b.match(/slide(\d+)\.xml$/)?.[1] ?? 0)
        return aNum - bNum
      })
    const headings: string[] = []
    const parts: string[] = []
    let tableCount = 0
    for (let index = 0; index < slideNames.length; index += 1) {
      const xml = await zip.files[slideNames[index]].async('string')
      tableCount += (xml.match(/<a:tbl>/g) ?? []).length
      const runs = Array.from(xml.matchAll(/<a:t>([\s\S]*?)<\/a:t>/g)).map((match) => decodeXml(match[1]).trim())
      const texts = runs.filter(Boolean)
      if (texts.length === 0) continue
      const title = texts[0]
      const body = texts.slice(1)
      headings.push(title)
      parts.push(`Slide ${index + 1}: ${title}`)
      for (const item of body) parts.push(`• ${item}`)
    }
    return {
      ok: true,
      text: parts.join('\n'),
      headings,
      stats: { slideCount: slideNames.length, tableCount },
    }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'The PPTX could not be parsed.',
      text: '',
      headings: [],
      stats: {},
    }
  }
}

function extractTextFile(buffer: Buffer, format: DeliverableFormat): ExtractResult {
  const text = buffer.toString('utf8').replace(/\r\n?/g, '\n').trim()
  if (!text) return { ok: false, error: 'The file is empty.', text: '', headings: [], stats: {} }
  if (format === 'csv') {
    const rows = parseCsv(text)
    const width = rows[0]?.length ?? 0
    const ragged = rows.slice(1).filter((row) => row.length !== width).length
    return {
      ok: true,
      text: rows.map((row) => row.join(' | ')).join('\n'),
      headings: rows[0] ?? [],
      stats: { rowCount: Math.max(0, rows.length - 1), tableCount: 1 },
      ...(ragged > 0 ? { error: `${ragged} CSV row${ragged === 1 ? '' : 's'} have a different column count from the header.` } : {}),
    }
  }
  const headings =
    format === 'md'
      ? Array.from(text.matchAll(/^#{1,3}\s+(.+)$/gm)).map((match) => match[1].replace(/#+\s*$/, '').trim())
      : []
  return { ok: true, text, headings, stats: {} }
}

function buildChecks(input: {
  spec: DeliverableSpec
  outcome: { ok: boolean; error?: string; text: string; headings: string[]; stats: InspectionStats; format: DeliverableFormat }
  missing: string[]
  placeholders: string[]
  csvRagged: boolean
}): CheckResult[] {
  const { spec, outcome } = input
  const checks: CheckResult[] = []
  const formatLabel = spec.format.toUpperCase()

  checks.push({
    label: `File opens as ${formatLabel}`,
    passed: outcome.ok && outcome.stats.charCount > 0,
    detail:
      outcome.ok && outcome.error
        ? `Parsed, but ${outcome.error}`
        : outcome.ok
          ? `Parsed the generated ${formatLabel} file from its bytes (${outcome.stats.charCount.toLocaleString('en-US')} characters).`
          : `Could not parse the generated ${formatLabel} file${outcome.error ? `: ${outcome.error}` : '.'}`,
  })

  if (spec.format === 'pptx') {
    const slides = outcome.stats.slideCount ?? 0
    const minimum = Math.max(1, spec.minSlides || 5)
    checks.push({
      label: 'Slide count meets the plan',
      passed: slides >= minimum && slides > 1,
      detail: `${slides} slide${slides === 1 ? '' : 's'} in the deck; the plan requires at least ${minimum}.`,
    })
  } else if (spec.format === 'csv') {
    const rows = outcome.stats.rowCount ?? 0
    const width = outcome.stats.headings.length
    checks.push({
      label: 'CSV structure',
      passed: rows >= 2 && width >= 2 && !input.csvRagged,
      detail: `${rows} data row${rows === 1 ? '' : 's'} across ${width} column${width === 1 ? '' : 's'}.`,
    })
  } else {
    const minWords = spec.kind === 'checklist' ? 60 : 100
    checks.push({
      label: 'Content depth',
      passed: outcome.stats.wordCount >= minWords,
      detail: `${outcome.stats.wordCount} words extracted from the file (minimum ${minWords}).`,
    })
  }

  const required = spec.requiredSections.filter(Boolean)
  if (required.length > 0) {
    const found = required.length - input.missing.length
    checks.push({
      label: 'Required sections present',
      passed: input.missing.length === 0,
      detail:
        input.missing.length === 0
          ? `All ${required.length} planned sections were found in the generated file.`
          : `Found ${found} of ${required.length}; missing: ${input.missing.slice(0, 4).join('; ')}.`,
    })
  }

  checks.push({
    label: 'No placeholder text',
    passed: input.placeholders.length === 0,
    detail:
      input.placeholders.length === 0
        ? 'No placeholder markers such as TBD or "lorem ipsum" were found.'
        : `Placeholder markers found: ${Array.from(new Set(input.placeholders)).slice(0, 4).join(', ')}.`,
  })

  return checks
}

function fixForLabel(label: string, detail: string, spec: DeliverableSpec, missing: string[]): string {
  if (label.startsWith('File opens')) return `Rewrite the ${spec.format.toUpperCase()} content as clean, complete text so it renders as a valid file.`
  if (label === 'Slide count meets the plan') return `Add more content slides so the deck has at least ${spec.minSlides || 5} slides.`
  if (label === 'CSV structure') return 'Rewrite the CSV with a clear header row and consistent column counts in every row.'
  if (label === 'Content depth') return 'Expand every required section with concrete detail so the document has substantive content (at least 700 words).'
  if (label === 'Required sections present') return `Add the missing required sections using these exact headings: ${missing.join('; ')}.`
  if (label === 'No placeholder text') return `Replace placeholder text with finished content. ${detail}`
  return 'Fix the failed check and return the complete corrected file.'
}

export function fixesFromChecks(checks: CheckResult[], spec: DeliverableSpec, missing: string[]): string[] {
  return checks
    .filter((check) => !check.passed)
    .map((check) => fixForLabel(check.label, check.detail, spec, missing))
}

export async function inspectDeliverable(input: {
  spec: DeliverableSpec
  format: DeliverableFormat
  buffer: Buffer
  fileId: string
  fileName: string
}): Promise<InspectionOutcome> {
  const { spec, format, buffer } = input
  let extracted: ExtractResult
  if (format === 'pdf') extracted = await extractPdf(buffer)
  else if (format === 'docx') extracted = await extractDocx(buffer)
  else if (format === 'pptx') extracted = await extractPptx(buffer)
  else extracted = extractTextFile(buffer, format)

  const text = extracted.text.trim()
  const normalizedText = text.replace(/\s+/g, ' ').trim()
  const stats: InspectionStats = {
    ...extracted.stats,
    wordCount: countWords(text),
    charCount: normalizedText.length,
    headings: extracted.headings,
  }

  const searchText = [...extracted.headings, text].join('\n')
  const missing = missingSections(spec, searchText)
  const placeholders = Array.from(normalizedText.matchAll(new RegExp(PLACEHOLDER_PATTERN.source, 'gi'))).map((m) => m[0])
  const csvRagged = format === 'csv' && Boolean(extracted.error)

  const checks = buildChecks({
    spec,
    outcome: {
      ok: extracted.ok,
      error: extracted.error,
      text,
      headings: extracted.headings,
      stats,
      format,
    },
    missing,
    placeholders,
    csvRagged,
  })

  return {
    ok: extracted.ok,
    error: extracted.error,
    format,
    stats,
    text,
    extractedPreview: normalizedText.slice(0, 1600),
    checks,
    passed: extracted.ok && checks.every((check) => check.passed),
  }
}

export { missingSections }
