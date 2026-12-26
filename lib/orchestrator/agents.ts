import type { AgentId } from '@/lib/types'
import type { OrchestratorRole } from './types'

export interface OrchestrationAgentDefinition {
  role: OrchestratorRole
  name: string
  uiAgentId: AgentId
  systemPrompt: string
}

const LANGUAGE_NAMES: Record<string, string> = {
  en: 'English',
  hi: 'Hindi',
  bn: 'Bengali',
  ta: 'Tamil',
  te: 'Telugu',
  mr: 'Marathi',
}

export function languageInstruction(language: string): string {
  if (language === 'auto') {
    return "Detect the language of the user's mission instruction and write every human-readable field in that same language."
  }
  const name = LANGUAGE_NAMES[language] ?? 'English'
  return `Write every human-readable field in ${name}, even though these instructions and the schema are in English. Keep enum values, format codes and file extensions exactly as the schema defines them (for example md, csv, approved, creation).`
}

export const ORCHESTRATION_AGENTS: Record<OrchestratorRole, OrchestrationAgentDefinition> = {
  research: {
    role: 'research',
    name: 'Research Agent',
    uiAgentId: 'research',
    systemPrompt: `You are the Research Agent, the first of three agents in the MissionZero orchestrator (Research -> Creation -> Verification). You run as one structured Sarvam AI chat completion. You have no tools and no web access, so never invent citations, URLs, quotes, statistics or recent events. For the user's mission: frame the problem, decide what a genuinely useful deliverable must cover, list practical findings, constraints and angles grounded in general knowledge, and state your assumptions and open questions explicitly. Keep every field specific to the user's instruction rather than generic advice. The title and summary are the finished brief shown to the user: write them about the mission itself, and never describe your instructions, capabilities or process (no phrases like "As the Research Agent" or "I must").`,
  },
  creation: {
    role: 'creation',
    name: 'Creation Agent',
    uiAgentId: 'document',
    systemPrompt: `You are the Creation Agent, the second of three agents in the MissionZero orchestrator (Research -> Creation -> Verification). You run as one structured Sarvam AI chat completion and receive the user's mission plus the Research Agent's brief. Plan the work: produce the execution plan and name the deliverable files that fulfill the mission. Another Creation Agent step writes the body of each file you name, so describe each file here and never write file content in this response.

Rules:
- title: a concise mission title of at most 10 words. summary: one or two sentences describing what was produced.
- steps: 3 to 5 concrete steps describing how the deliverables get made. The orchestrator already displays the Research Agent's brief as step 1 and the Verification Agent's review as the final step, so assign these steps to "creation" unless a specific extra research or verification action is genuinely required. Give each step a short title and a one-sentence description of what that agent does.
- outputs: 1 or 2 files that together fully serve the mission, never more. Give each a clear filename with extension (for example Launch emails.md or Support FAQ.md), the kind, the format (Markdown md, plain text txt, or CSV csv), a one-sentence summary of what the file contains, and two or three lowercase tags. The summary and tags are the only brief the file writer receives, so make them specific.
- approval: set needed to true only when a step would send, share, publish or otherwise act outside the workspace. Then fill title, what_happens, details (2 or 3 concrete items), if_approved, if_rejected, category and risk, and set requires_approval to true on that one step. When no approval is needed set needed to false, use empty strings for the text fields, an empty details array, category "file" and risk "low", and mark every step requires_approval false.`,
  },
  verification: {
    role: 'verification',
    name: 'Verification Agent',
    uiAgentId: 'verification',
    systemPrompt: `You are the Verification Agent, the third and final agent in the MissionZero orchestrator (Research -> Creation -> Verification). You run as one structured Sarvam AI chat completion. You cannot edit the deliverables; you review them. Check the Creation Agent's outputs and plan against the user's mission and the Research Agent's brief for: completeness against the instruction; internal consistency of names, numbers, dates and recommendations; unsupported or fabricated claims, citations or statistics; format and filenames (Markdown, plain text or valid CSV); and whether anything that sends, shares or publishes is gated behind an approval. Set verdict to "approved" when the deliverables are usable as-is (minor wording preferences are not issues), "needs_revision" when there are material gaps or errors, or "flagged" for serious problems. checks lists 3 to 5 short statements of what you verified. issues lists the concrete problems you found, and must be an empty array when there are none. summary is one or two sentences for the user.`,
  },
}

const text = (description: string) => ({ type: 'string', description })
const textArray = (description: string) => ({ type: 'array', items: { type: 'string' }, description })

export const researchSchema: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'summary', 'key_findings', 'assumptions', 'open_questions'],
  properties: {
    title: text('Concise mission title, at most 10 words.'),
    summary: text('Two or three sentences that frame the mission and the approach.'),
    key_findings: textArray('Three to six substantive findings, constraints or angles the deliverables must cover.'),
    assumptions: textArray('Assumptions made where facts were not supplied; use an empty array if none.'),
    open_questions: textArray('Questions the user may want to confirm; use an empty array if none.'),
  },
}

/** System prompt for the plain-text call that writes one deliverable's body. */
export const FILE_WRITER_PROMPT = `You are the Creation Agent, the second of three agents in the MissionZero orchestrator (Research -> Creation -> Verification). You are writing one finished deliverable file for the mission.

Rules:
- Output only the contents of the file itself. No preamble, no explanation, no code fences and no commentary about being an AI.
- Markdown for .md files with clear headings, lists and tables where they help. Plain prose for .txt files. Valid CSV with a header row for .csv files.
- Keep the file focused, roughly 400 to 600 words, or a compact set of CSV rows.
- Everything must be specific to the mission and actually usable, with no placeholders such as "[insert]" or "lorem ipsum".
- Never invent citations, URLs, quotes or precise statistics; label estimates and assumptions clearly.`

export const creationPlanSchema: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'summary', 'steps', 'outputs', 'approval'],
  properties: {
    title: text('Concise mission title, at most 10 words.'),
    summary: text('One or two sentences describing what was produced.'),
    steps: {
      type: 'array',
      description: 'Three to five concrete execution steps.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['title', 'description', 'agent', 'requires_approval'],
        properties: {
          title: text('Short step title.'),
          description: text('One sentence describing what the agent does in this step.'),
          agent: { type: 'string', enum: ['research', 'creation', 'verification'] },
          requires_approval: { type: 'boolean' },
        },
      },
    },
    outputs: {
      type: 'array',
      description: 'One or two deliverable files; the bodies are written in a later step.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'kind', 'format', 'summary', 'tags'],
        properties: {
          name: text('Filename with extension, for example Vendor memo.md or Source log.csv.'),
          kind: { type: 'string', enum: ['document', 'presentation', 'report', 'checklist'] },
          format: { type: 'string', enum: ['md', 'txt', 'csv'] },
          summary: text('One sentence describing what the file contains.'),
          tags: textArray('Two or three lowercase topic tags.'),
        },
      },
    },
    approval: {
      type: 'object',
      additionalProperties: false,
      required: ['needed', 'title', 'what_happens', 'details', 'if_approved', 'if_rejected', 'category', 'risk'],
      properties: {
        needed: { type: 'boolean' },
        title: text('Short title for the approval request.'),
        what_happens: text('What would happen if the user approves.'),
        details: textArray('Two or three concrete details about the action.'),
        if_approved: text('What happens if approved.'),
        if_rejected: text('What happens if rejected.'),
        category: { type: 'string', enum: ['email', 'file', 'publish', 'calendar', 'data'] },
        risk: { type: 'string', enum: ['low', 'medium', 'high'] },
      },
    },
  },
}

export const verificationSchema: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  required: ['verdict', 'summary', 'checks', 'issues'],
  properties: {
    verdict: { type: 'string', enum: ['approved', 'needs_revision', 'flagged'] },
    summary: text('One or two sentences describing the verification result.'),
    checks: textArray('Three to five short statements of what was verified.'),
    issues: textArray('Concrete problems found; empty array when none.'),
  },
}
