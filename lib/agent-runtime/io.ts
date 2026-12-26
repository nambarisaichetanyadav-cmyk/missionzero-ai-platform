import { SarvamError } from '@/lib/sarvam/client'
import type { DeliverableFormat } from '@/lib/agents/types'

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function readText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

export function readList(value: unknown, limit: number): string[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  const list: string[] = []
  for (const item of value) {
    if (typeof item !== 'string') continue
    const text = item.replace(/\s+/g, ' ').trim()
    if (!text || seen.has(text)) continue
    seen.add(text)
    list.push(text)
    if (list.length >= limit) break
  }
  return list
}

export function readEnum<T extends string>(value: unknown, allowed: readonly T[]): T | null {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : null
}

export function invalidResponse(message: string): never {
  throw new SarvamError('invalid_response', message, 502)
}

const FORMAT_EXTENSIONS: Record<DeliverableFormat, string> = {
  pdf: 'pdf',
  docx: 'docx',
  pptx: 'pptx',
  md: 'md',
  txt: 'txt',
  csv: 'csv',
}

/** Makes a safe, readable file name and appends the real format extension. */
export function buildFileName(rawName: string, format: DeliverableFormat): string {
  const withoutExtension = rawName.replace(/\.(pdf|docx|pptx|md|txt|csv)\s*$/i, '')
  const cleaned = withoutExtension
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s]+|[.\s]+$/g, '')
    .slice(0, 80)
    .trim()
  const base = cleaned.length > 0 ? cleaned : 'Deliverable'
  return `${base}.${FORMAT_EXTENSIONS[format]}`
}

const LANGUAGE_NAMES: Record<string, string> = {
  en: 'English',
  hi: 'Hindi',
  bn: 'Bengali',
  ta: 'Tamil',
  te: 'Telugu',
  mr: 'Marathi',
}

const INDIC_SCRIPT = /[\u0900-\u0dff]/

export function resolveLanguage(prompt: string, language: string): string {
  if (language !== 'auto') return language
  return INDIC_SCRIPT.test(prompt) ? 'auto' : 'en'
}

export function languageInstruction(language: string): string {
  if (language === 'auto') {
    return "Detect the language of the user's instruction and write every human-readable field in that same language. Keep schema keys, enum values, format codes and file extensions in English."
  }
  const name = LANGUAGE_NAMES[language] ?? 'English'
  return `Write every human-readable field in ${name}, even though the instructions and schema are in English. Keep schema keys, enum values, format codes and file extensions exactly as the schema defines them.`
}

export function languageName(language: string): string {
  if (language === 'auto') return 'the same language as the instruction'
  return LANGUAGE_NAMES[language] ?? 'English'
}
