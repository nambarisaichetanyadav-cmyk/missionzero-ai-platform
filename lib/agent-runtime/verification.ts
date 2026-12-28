import { createStructuredCompletion, type AiCompletionMeta } from '@/lib/ai/provider'
import type {
  CheckResult,
  FileInspection,
  ResearchResult,
  RunPlan,
  VerificationIssue,
  VerificationResult,
} from '@/lib/agents/types'
import { missingSections, fixesFromChecks } from '@/lib/deliverables/inspect'
import { VERIFICATION_PROMPT, verificationSchema } from './agents'
import type { GeneratedArtifact } from './creation'
import { invalidResponse, isRecord, readEnum, readList, readText } from './io'

const INDIC_SCRIPT = /[\u0900-\u0dff]/
const MAX_EXTRACTED_CHARS = 4200
const MAX_RENDERED_CHARS = 3600
const URL_PATTERN = /https?:\/\/[^\s<>"'`)\]}]+/gi
const MAX_VERIFY_SOURCES = 6

interface UrlRef {
  raw: string
  host: string
  path: string
  label: string
}

function parseUrl(raw: string): UrlRef | null {
  try {
    const cleaned = raw.replace(/[.,;:!*_~\])]+$/, '')
    const url = new URL(cleaned)
    return {
      raw: cleaned,
      host: url.hostname.toLowerCase().replace(/^www\./, ''),
      path: url.pathname.replace(/\/+$/, '').toLowerCase(),
      label: cleaned,
    }
  } catch {
    return null
  }
}

function extractUrls(text: string): UrlRef[] {
  const seen = new Set<string>()
  const found: UrlRef[] = []
  for (const match of text.matchAll(URL_PATTERN)) {
    const parsed = parseUrl(match[0])
    if (!parsed) continue
    const key = `${parsed.host}${parsed.path}`
    if (seen.has(key)) continue
    seen.add(key)
    found.push(parsed)
  }
  return found
}

function normalizeHost(host: string): string {
  return host.toLowerCase().replace(/^(?:www|m)\./, '').replace(/\.m\./, '.')
}

function hostsMatch(a: string, b: string): boolean {
  const na = normalizeHost(a)
  const nb = normalizeHost(b)
  if (na === nb) return true
  // Only match direct subdomains of the exact retrieved host (blocks sibling-site spoofing on shared roots like .gov.in).
  const shorter = na.length <= nb.length ? na : nb
  if (shorter.split('.').length < 2) return false
  if (/^(co|gov|org|edu|ac|net)\.[a-z]{2}$/.test(shorter)) return false
  return na.endsWith(`.${nb}`) || nb.endsWith(`.${na}`)
}

/** A cited URL is grounded when it points at a retrieved source's host and path (or a prefix of it, for wrapped PDF text). */
function isSupportedUrl(found: UrlRef, allowed: UrlRef[]): boolean {
  return allowed.some((entry) => {
    if (!hostsMatch(entry.host, found.host)) return false
    if (!entry.path || !found.path) return true
    return entry.path.startsWith(found.path) || found.path.startsWith(entry.path)
  })
}

/**
 * Deterministic citation check: every URL written into a deliverable must come
 * from the pages the Research Agent actually retrieved (or the user's own
 * instruction). Invented citations fail the automated checks.
 */
function citationCheck(
  fileName: string,
  text: string,
  allowed: UrlRef[],
  retrieved: { title: string; url: string }[],
): { check: CheckResult; issues: VerificationIssue[] } {
  const label = `${fileName} — Web citations match retrieved sources`
  const found = extractUrls(text)
  if (found.length === 0) {
    return { check: { label, passed: true, detail: 'No external URLs are cited in this file.' }, issues: [] }
  }
  const unsupported = found.filter((url) => !isSupportedUrl(url, allowed))
  if (unsupported.length === 0) {
    return {
      check: {
        label,
        passed: true,
        detail: `${found.length} cited URL${found.length === 1 ? '' : 's'} match${found.length === 1 ? 'es' : ''} a retrieved web source.`,
      },
      issues: [],
    }
  }
  const fixTargets = retrieved
    .slice(0, 4)
    .map((source) => `${source.title} — ${source.url}`)
    .join(' | ')
  const listed = unsupported.map((url) => url.raw.slice(0, 140)).join(', ')
  return {
    check: {
      label,
      passed: false,
      detail: `${unsupported.length} cited URL${unsupported.length === 1 ? ' is' : 's are'} not among the retrieved web sources: ${listed}.`,
    },
    issues: unsupported.slice(0, 3).map((url) => ({
      file: fileName,
      severity: 'high' as const,
      issue: `Cites a URL that the web research never returned: ${url.raw.slice(0, 200)}`,
      fix: fixTargets
        ? `Remove that URL or replace it with a retrieved source, using its exact URL: ${fixTargets}.`
        : 'Remove that URL — no web source was retrieved for this run.',
    })),
  }
}

export function toFileInspection(artifact: GeneratedArtifact): FileInspection {
  const { inspection, spec } = artifact
  return {
    fileId: artifact.fileId,
    fileName: artifact.fileName,
    format: spec.format,
    passed: inspection.passed,
    stats: inspection.stats,
    checks: inspection.checks,
    extractedPreview: inspection.extractedPreview,
  }
}

function deterministicFailures(artifact: GeneratedArtifact): { issues: VerificationIssue[]; checks: CheckResult[] } {
  const { inspection, spec, fileName } = artifact
  const textForSections = [...inspection.stats.headings, inspection.text].join('\n')
  const missing = missingSections(spec, textForSections)
  const failedChecks = inspection.checks.filter((check) => !check.passed)
  const fixes = fixesFromChecks(failedChecks, spec, missing)
  const issues: VerificationIssue[] = failedChecks.map((check, index) => ({
    file: fileName,
    severity: 'high',
    issue: `${check.label}: ${check.detail}`,
    fix: fixes[index] ?? 'Fix this check and return the complete corrected file.',
  }))
  const checks = inspection.checks.map((check) => ({
    ...check,
    label: `${fileName} — ${check.label}`,
  }))
  return { issues, checks }
}

function dedupeFixes(fixes: string[]): string[] {
  const seen = new Set<string>()
  return fixes.filter((fix) => {
    const key = fix.toLowerCase().replace(/\s+/g, ' ').trim()
    if (!key || seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export interface VerifyInput {
  prompt: string
  plan: RunPlan
  research: ResearchResult
  artifacts: GeneratedArtifact[]
  round: number
  timeoutMs: number
  onProvider?: (info: AiCompletionMeta) => void
  }

export async function verifyDeliverables(input: VerifyInput): Promise<VerificationResult> {
  const startedAt = Date.now()
  const { plan, research, artifacts, round } = input

  const deterministicChecks: CheckResult[] = []
  const detIssues: VerificationIssue[] = []
  const files: FileInspection[] = []
  let inspectionsPassed = true

  const retrievedSources = (research.sources ?? []).filter(
    (source): source is typeof source & { url: string } => typeof source.url === 'string' && source.url.length > 0,
  )
  const allowedUrls: UrlRef[] = [
    ...extractUrls(input.prompt).map((url) => ({ ...url, label: 'supplied in the instruction' })),
    ...retrievedSources
      .map((source) => {
        const parsed = parseUrl(source.url)
        return parsed ? { ...parsed, label: `${source.title} — ${source.url}` } : null
      })
      .filter((url): url is UrlRef => url !== null),
  ]
  const retrievedList = retrievedSources.map((source) => ({ title: source.title, url: source.url }))

  for (const artifact of artifacts) {
    const { checks, issues } = deterministicFailures(artifact)
    deterministicChecks.push(...checks)
    detIssues.push(...issues)
    if (!artifact.inspection.passed) inspectionsPassed = false
    const citations = citationCheck(artifact.fileName, artifact.inspection.text, allowedUrls, retrievedList)
    deterministicChecks.push(citations.check)
    detIssues.push(...citations.issues)
    files.push(toFileInspection(artifact))
  }

  const inspectedPayload = artifacts.map((artifact) => {
    const { inspection, spec } = artifact
    const isNonLatinPdf = spec.format === 'pdf' && INDIC_SCRIPT.test(inspection.text)
    return {
      file: artifact.fileName,
      format: spec.format,
      file_kind: spec.kind,
      planned_purpose: spec.summary,
      required_sections: spec.requiredSections,
      file_stats: {
        page_count: inspection.stats.pageCount ?? null,
        slide_count: inspection.stats.slideCount ?? null,
        row_count: inspection.stats.rowCount ?? null,
        word_count: inspection.stats.wordCount,
        character_count: inspection.stats.charCount,
        headings: inspection.stats.headings.slice(0, 12),
      },
      automated_checks: inspection.checks,
      extracted_text: inspection.text.slice(0, MAX_EXTRACTED_CHARS),
      ...(isNonLatinPdf ? { rendered_text: artifact.previewText.slice(0, MAX_RENDERED_CHARS) } : {}),
    }
  })

  const completion = await createStructuredCompletion({
    schemaName: 'missionzero_verification_review',
    schema: verificationSchema,
    system: `${VERIFICATION_PROMPT}\n\nToday's date is ${new Date().toISOString().slice(0, 10)}.`,
    user: [
      `Mission instruction from the user:\n"""\n${input.prompt}\n"""`,
      '',
      `Plan requirements:\n${plan.requirements.map((requirement) => `- ${requirement}`).join('\n')}`,
      '',
      `Research Agent brief (JSON):\n${JSON.stringify({
        summary: research.summary,
        key_findings: research.keyFindings,
        assumptions: research.assumptions,
        limitations: research.limitations,
      })}`,
      '',
      `web_sources — the only external sources retrieved by the Research Agent for this run (JSON):\n${JSON.stringify(
        retrievedList.slice(0, MAX_VERIFY_SOURCES),
      )}`,
      '',
      `Verification round: ${round + 1}`,
      '',
      `Actual generated files inspected from their real bytes (JSON):\n${JSON.stringify(inspectedPayload)}`,
      '',
      inspectionsPassed
        ? 'All automated file checks passed. Review the content of the files against the instruction and requirements, check the factual claims against web_sources, then return your verdict.'
        : 'At least one automated file check FAILED. The verdict must be FAIL and the issues must include those failures.',
    ].join('\n'),
    maxTokens: 2600,
    timeoutMs: input.timeoutMs,
  })
  input.onProvider?.(completion)

  const raw = completion.data
  if (!isRecord(raw)) invalidResponse('The Verification Agent returned an unreadable review. Retrying the verification.')
  const llmVerdict = readEnum(raw.verdict, ['PASS', 'FAIL'] as const)
  if (!llmVerdict) invalidResponse('The Verification Agent did not return a valid verdict. Retrying the verification.')
  const llmSummary = readText(raw.summary).slice(0, 800)
  if (!llmSummary) invalidResponse('The Verification Agent returned an empty summary. Retrying the verification.')
  const contentChecks = readList(raw.content_checks, 6)
  const llmIssues: VerificationIssue[] = []
  if (Array.isArray(raw.issues)) {
    for (const item of raw.issues) {
      if (!isRecord(item)) continue
      const issue = readText(item.issue).slice(0, 400)
      const fix = readText(item.fix).slice(0, 400)
      if (!issue || !fix) continue
      llmIssues.push({
        file: readText(item.file).slice(0, 140) || 'All deliverables',
        severity: readEnum(item.severity, ['high', 'medium', 'low'] as const) ?? 'medium',
        issue,
        fix,
      })
      if (llmIssues.length >= 6) break
    }
  }
  const llmFixes = readList(raw.requested_fixes, 6)

  const blockingLlmIssues = llmIssues.filter((issue) => issue.severity !== 'low')
  const issues = [...detIssues, ...llmIssues]
  const blockingIssues = [...detIssues, ...blockingLlmIssues]
  const inconsistentPass = llmVerdict === 'PASS' && blockingIssues.length > 0
  const verdict: VerificationResult['verdict'] =
    inspectionsPassed && llmVerdict === 'PASS' && !inconsistentPass ? 'PASS' : 'FAIL'

  let summary = llmSummary
  if (!inspectionsPassed) {
    summary = `Automated inspection of the generated files found failed checks, so a revision is required. ${llmSummary}`
  } else if (inconsistentPass) {
    summary = `The review returned PASS but also listed high/medium issues, so a revision is required. ${llmSummary}`
  }

  const requestedFixes = dedupeFixes([
    ...detIssues.map((issue) => issue.fix),
    ...(verdict === 'FAIL' ? llmFixes : []),
  ])

  return {
    round,
    verdict,
    summary: summary.slice(0, 900),
    checkedAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
    contentChecks,
    deterministicChecks,
    files,
    issues: verdict === 'PASS' ? [] : issues,
    requestedFixes: verdict === 'PASS' ? [] : requestedFixes,
  }
}
