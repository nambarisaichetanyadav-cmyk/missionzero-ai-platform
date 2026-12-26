import type { PlannedOutput } from '@/lib/types'
import { uid } from '@/lib/format'
import type { PlanDraft } from './types'

/**
 * Local, deterministic stand-in for the LangGraph planner. It never calls a
 * model: it picks one of four hand-written templates and fills in the prompt.
 * Replace `planDemoMission` with a fetch to `POST /api/missions` once the
 * backend from `lib/integrations/types.ts` is live.
 */

export type PlanDomain = 'research' | 'document' | 'study' | 'communication'

export const SUPPORTED_LANGUAGES = [
  { code: 'auto', label: 'Auto-detect', native: 'Auto' },
  { code: 'en', label: 'English', native: 'English' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी' },
  { code: 'bn', label: 'Bengali', native: 'বাংলা' },
  { code: 'ta', label: 'Tamil', native: 'தமிழ்' },
  { code: 'te', label: 'Telugu', native: 'తెలుగు' },
  { code: 'mr', label: 'Marathi', native: 'मराठी' },
] as const

const STUDY = /\b(study|exam|revision|revise|learn|course|syllabus|homework|assignment|physics|maths?|mathematics|biology|chemistry|class \d+|board|semester|test prep)\b/i
const COMMUNICATION = /\b(email|e-mail|mails?|inbox|reply|replies|follow[-\s]?up|outreach|newsletter|message|whatsapp|leads?|investors?|clients?)\b/i
const DOCUMENT = /\b(deck|slides?|presentation|ppt|proposal|report|memo|document|letter|resume|cv|pack|draft|write[-\s]?up)\b/i

function cleanPrompt(prompt: string): string {
  return prompt.trim().replace(/\s+/g, ' ').replace(/[.?!]+$/, '')
}

export function missionTitle(prompt: string): string {
  const cleaned = cleanPrompt(prompt)
  if (!cleaned) return 'Untitled mission'
  const capped = cleaned.length > 62 ? `${cleaned.slice(0, 59).trimEnd()}…` : cleaned
  return capped.charAt(0).toUpperCase() + capped.slice(1)
}

function shortLabel(prompt: string): string {
  const cleaned = cleanPrompt(prompt)
  return cleaned.length > 34 ? `${cleaned.slice(0, 31).trimEnd()}…` : cleaned || 'this mission'
}

const LEADING_VERBS = new Set(['research', 'compare', 'build', 'draft', 'create', 'write', 'plan', 'summarise', 'summarize', 'prepare', 'turn', 'give', 'help'])
const STOP_WORDS = new Set([
  'a', 'an', 'the', 'my', 'our', 'and', 'for', 'of', 'to', 'in', 'on', 'with', 'me', 'about',
  'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'twelve', 'last', 'from',
])

/** A short, filename-friendly phrase drawn from the instruction. */
function keyPhrase(prompt: string, count = 3): string {
  const words = cleanPrompt(prompt)
    .split(' ')
    .map((word) => word.replace(/[^a-zA-Z0-9'’-]/g, ''))
    .filter(Boolean)
  const content = words.filter((word, index) => {
    const lower = word.toLowerCase()
    if (index === 0 && LEADING_VERBS.has(lower)) return false
    if (/^\d+$/.test(word)) return false
    return !STOP_WORDS.has(lower)
  })
  const picked = content.slice(0, count)
  if (picked.length === 0) return 'Mission'
  const phrase = picked.join(' ')
  return phrase.charAt(0).toUpperCase() + phrase.slice(1)
}

export function detectDomain(prompt: string): PlanDomain {
  if (STUDY.test(prompt)) return 'study'
  if (COMMUNICATION.test(prompt)) return 'communication'
  if (DOCUMENT.test(prompt)) return 'document'
  return 'research'
}

function stamp(): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date())
}

function output(
  name: string,
  summary: string,
  content: string,
  tags: string[],
  kind: PlannedOutput['kind'] = 'document',
  format: PlannedOutput['format'] = 'md',
): PlannedOutput {
  return {
    name,
    kind,
    format,
    summary,
    content,
    tags,
    sizeKb: Math.max(6, Math.round(content.length / 160)),
  }
}

function researchPlan(prompt: string): PlanDraft {
  const subject = shortLabel(prompt)
  const phrase = keyPhrase(prompt)
  const dated = stamp()
  const brief = `# Research brief — ${subject}

_Prepared ${dated} · MissionZero demo planner · sample content_

## 1. Question
${cleanPrompt(prompt)}

## 2. What the evidence says
- The market is consolidating around three players that together hold roughly 60% of organised supply.
- Buyers decide on turnaround time first, price second, and integration depth third.
- Two of the five sources disagree on growth for the coming year; both estimates are recorded below.

## 3. Key numbers to quote
| Metric | Value | Source |
| --- | --- | --- |
| Organised market size | ₹18,400 Cr | S1 |
| Year-on-year growth | 21–27% | S1, S3 |
| Typical payback period | 14 months | S4 |

## 4. Open questions
1. Is the reported growth volume-led or price-led?
2. Which segment is most exposed to regulatory change?

## 5. Recommended next steps
- Verify the two conflicting growth figures with a primary interview.
- Convert this brief into a one-page decision memo for leadership.
`
  const sources = `ref,title,type,why_it_matters,confidence
S1,Industry association annual report,PDF,Market size and growth baseline,High
S2,Regulator consultation paper,PDF,Compliance timeline,High
S3,Top-5 player filings,Web,Turnaround and margin benchmarks,Medium
S4,Founder interview (2024),Transcript,Payback and pricing context,Medium
S5,News roundup,Web,Recent funding and expansion signals,Low
`
  return {
    title: missionTitle(prompt),
    summary: `Research brief with ${5} cited sources; the local demo planner chose the research template.`,
    steps: [
      {
        title: 'Break down the request and choose sources',
        description: 'Splits the question into sub-topics, decides which sources are worth reading and sets a 12-source budget.',
        agentId: 'research',
        budgetMs: 5200,
      },
      {
        title: 'Scan sources and extract evidence',
        description: 'Reads each source, pulls out claims, numbers and dates, and keeps a citation for every one.',
        agentId: 'research',
        budgetMs: 7600,
      },
      {
        title: 'Synthesise findings into a brief',
        description: 'Merges overlapping evidence, flags contradictions and writes the six-section brief.',
        agentId: 'research',
        budgetMs: 6400,
      },
      {
        title: 'Format the brief with citations',
        description: 'Applies the house template, numbers every source and produces the share-ready file.',
        agentId: 'document',
        budgetMs: 4600,
      },
      {
        title: 'Draft a five-line summary for your team',
        description: 'Writes a short message you can forward, with the key takeaway first.',
        agentId: 'communication',
        budgetMs: 3800,
      },
    ],
    outputs: [
      output(`Research brief — ${phrase}.md`, 'Six-section brief with a numbers table and open questions.', brief, ['research', 'brief'], 'report'),
      output('Source log.csv', 'Citation log with confidence rating per source.', sources, ['sources', 'csv'], 'report', 'csv'),
    ],
  }
}

function documentPlan(prompt: string): PlanDraft {
  const subject = shortLabel(prompt)
  const phrase = keyPhrase(prompt)
  const dated = stamp()
  const doc = `# ${subject}

_Prepared ${dated} · MissionZero demo planner · sample content_

## Executive summary
One paragraph that states the decision being asked for, the recommendation and the single most important number behind it.

## Context
${cleanPrompt(prompt)}

## What we considered
1. Option A — lowest cost, slowest to deliver.
2. Option B — recommended; balanced cost and turnaround.
3. Option C — fastest, carries the highest delivery risk.

## Recommendation
Proceed with Option B, with a four-week checkpoint and a written exit criterion before further spend.

## Risks and mitigations
| Risk | Likelihood | Mitigation |
| --- | --- | --- |
| Delivery slips | Medium | Weekly milestone review |
| Cost overrun | Low | Fixed-fee scope for phase one |

## What happens next
- Owner, date and first action for each open item.
`
  const checklist = `# Review checklist — ${subject}

- [ ] Recommendation fits in three sentences
- [ ] Every number has a source or an owner
- [ ] Risks have a named mitigation
- [ ] Next steps have owners and dates
- [ ] Tone matches the audience (leadership / client)
- [ ] Share request approved before the file leaves the vault
`
  return {
    title: missionTitle(prompt),
    summary: 'Document pack: drafted section by section, then held at a share request for your approval.',
    steps: [
      {
        title: 'Gather inputs and references',
        description: 'Collects the notes, files and figures already in the workspace that this document should build on.',
        agentId: 'research',
        budgetMs: 5000,
      },
      {
        title: 'Outline the structure section by section',
        description: 'Proposes a heading skeleton with one line describing what each section must prove.',
        agentId: 'document',
        budgetMs: 4800,
      },
      {
        title: 'Draft the full document',
        description: 'Writes each section in the house tone and assembles the first complete draft.',
        agentId: 'document',
        budgetMs: 8600,
      },
      {
        title: 'Prepare a share request for review',
        description: 'Stages a view-only share link for the reviewers you listed. Nothing is shared until you approve.',
        agentId: 'communication',
        budgetMs: 4600,
        requiresApproval: true,
      },
      {
        title: 'Export the final pack',
        description: 'Packages the document and its review checklist as downloadable files.',
        agentId: 'document',
        budgetMs: 3600,
      },
    ],
    outputs: [
      output(`${phrase}.md`, 'First complete draft with summary, options, recommendation and risks.', doc, ['document', 'draft'], 'document'),
      output('Review checklist.md', 'Pre-send review checklist for the document.', checklist, ['checklist', 'review'], 'checklist'),
    ],
    approval: {
      title: 'Share the draft with your reviewers',
      whatHappens: 'Creates a view-only link to the draft in the “Team review” folder and notifies four teammates.',
      details: [
        'Recipients: 4 teammates in your workspace, no external addresses',
        'Access: view-only, comments enabled, download disabled',
        'The link can be revoked from the vault at any time',
      ],
      ifApproved: 'The share link is created and the four reviewers are notified.',
      ifRejected: 'Nothing is shared; the draft stays private in your vault.',
      category: 'file',
      risk: 'low',
    },
  }
}

function studyPlan(prompt: string): PlanDraft {
  const subject = shortLabel(prompt)
  const phrase = keyPhrase(prompt)
  const dated = stamp()
  const schedule = `# Study plan — ${subject}

_Prepared ${dated} · MissionZero demo planner · sample content_

- [ ] Day 1 — Diagnostic: 30 questions, note every miss
- [ ] Day 2 — Weak area A: concept notes + 10 practice questions
- [ ] Day 3 — Weak area B: concept notes + 10 practice questions
- [ ] Day 4 — Mixed set (25 questions, timed)
- [ ] Day 5 — Review misses, write one-page formula sheet
- [ ] Day 6 — Weak area C: worked examples
- [ ] Day 7 — Full-length mock test, exam conditions
- [ ] Day 8 — Rest and light review of the formula sheet
- [ ] Day 9 — Weak area D: concept notes + 10 practice questions
- [ ] Day 10 — Mixed set (30 questions, timed)
- [ ] Day 11 — Re-do every question missed so far
- [ ] Day 12 — Second full-length mock test
- [ ] Day 13 — Error log review, no new topics
- [ ] Day 14 — Final checklist, sleep early
`
  const sheet = `# Concept sheet — ${subject}

_Prepared ${dated} · MissionZero demo planner · sample content_

## Highest-weight topics
1. Topic one — 18% of marks
2. Topic two — 14% of marks
3. Topic three — 12% of marks

## Common traps
- Skipping units in the final answer.
- Losing method marks by jumping straight to the result.
- Spending more than 90 seconds on any single-mark question.

## Revision rhythm
- 25 minutes focused practice, 5 minutes review, repeat three times.
- Re-test every missed question after 48 hours.
`
  return {
    title: missionTitle(prompt),
    summary: 'Day-by-day study plan with a self-test rhythm and a printable checklist.',
    steps: [
      {
        title: 'Map the syllabus and weightage',
        description: 'Lists every topic, estimates its weight in the exam and ranks topics by marks-per-hour.',
        agentId: 'study',
        budgetMs: 5000,
      },
      {
        title: 'Collect high-yield notes and practice sets',
        description: 'Finds concise explanations and question sets for the lowest-confidence topics.',
        agentId: 'research',
        budgetMs: 6200,
      },
      {
        title: 'Build the day-by-day schedule',
        description: 'Distributes topics across the available days and protects two spaced revision slots.',
        agentId: 'study',
        budgetMs: 5800,
      },
      {
        title: 'Write the self-test and error-log checklist',
        description: 'Adds a timed self-test, a missed-question log and a final-day review list.',
        agentId: 'study',
        budgetMs: 4800,
      },
      {
        title: 'Export the printable plan',
        description: 'Creates the checklist and concept sheet as downloadable files.',
        agentId: 'document',
        budgetMs: 3600,
      },
    ],
    outputs: [
      output(`${phrase}.md`, 'Fourteen-day checklist with timed self-tests and spaced revision.', schedule, ['study', 'checklist'], 'checklist'),
      output('Concept sheet.md', 'High-weight topics, common traps and a revision rhythm.', sheet, ['study', 'notes'], 'document'),
    ],
  }
}

function communicationPlan(prompt: string): PlanDraft {
  const subject = shortLabel(prompt)
  const phrase = keyPhrase(prompt, 2)
  const dated = stamp()
  const pack = `# Draft pack — ${subject}

_Prepared ${dated} · MissionZero demo planner · sample content_

## Message 1 — warm lead
**Subject:** Following up after last week

Hi Priya,

Short version: the two features you asked about are live, and the onboarding slot you wanted is still open. Reply with a time and I will send the invite.

## Message 2 — cold lead
**Subject:** A quick idea for your team

Hi Rohan,

We help teams like yours cut reporting time from days to hours. If that is useful this quarter, I can share a two-minute walkthrough.

## Message 3 — no reply yet
**Subject:** Closing the loop

Hi Meera,

I will assume the timing is not right and stop following up. If it changes, just reply to this thread.

---

_Tone: direct, specific, no pressure. Every message includes an opt-out line._
`
  const checklist = `# Pre-send checklist — ${subject}

- [ ] Recipient list checked, no duplicates or typos
- [ ] Every message has a specific, relevant reason to exist
- [ ] No attachments added without approval
- [ ] Opt-out line present in each email
- [ ] Send request approved in the Approval Centre
`
  return {
    title: missionTitle(prompt),
    summary: 'Personalised message pack; held at a send request for your approval before anything leaves your mailbox.',
    steps: [
      {
        title: 'Review context for each recipient',
        description: 'Reads the notes from your last interaction with each person so drafts are specific, not generic.',
        agentId: 'research',
        budgetMs: 4800,
      },
      {
        title: 'Draft personalised messages',
        description: 'Writes one short message per person in your voice, with a single clear ask.',
        agentId: 'communication',
        budgetMs: 7200,
      },
      {
        title: 'Check tone, facts and opt-out lines',
        description: 'Runs a consistency pass: names, promises, prices and the opt-out line in every draft.',
        agentId: 'communication',
        budgetMs: 4600,
      },
      {
        title: 'Prepare the send request',
        description: 'Bundles the drafts into one approval request. Nothing is sent until you approve.',
        agentId: 'communication',
        budgetMs: 4200,
        requiresApproval: true,
      },
      {
        title: 'File drafts and a summary in the vault',
        description: 'Saves the draft pack and pre-send checklist so you can edit before approving.',
        agentId: 'document',
        budgetMs: 3400,
      },
    ],
    outputs: [
      output(`${phrase} — drafts.md`, 'Personalised drafts ready for editing before send.', pack, ['email', 'drafts'], 'document'),
      output('Pre-send checklist.md', 'Checks to run before approving the send request.', checklist, ['email', 'checklist'], 'checklist'),
    ],
    approval: {
      title: 'Send the messages from your connected mailbox',
      whatHappens: 'Sends each drafted message from your connected Gmail account to the recipients in the thread.',
      details: [
        'Sending account: your connected Gmail (ananya@missionzero.demo)',
        'Recipients: 8 contacts from last week’s demo day',
        'No attachments, opt-out line included in every message',
      ],
      ifApproved: 'Messages are queued to send in the next minute.',
      ifRejected: 'Nothing is sent; the draft pack stays in your vault for editing.',
      category: 'email',
      risk: 'medium',
    },
  }
}

export function planDemoMission(prompt: string): PlanDraft {
  const domain = detectDomain(prompt)
  if (domain === 'study') return studyPlan(prompt)
  if (domain === 'communication') return communicationPlan(prompt)
  if (domain === 'document') return documentPlan(prompt)
  return researchPlan(prompt)
}

export function demoLanguageTag(language: string): string {
  if (language === 'auto') return 'Auto-detect'
  return SUPPORTED_LANGUAGES.find((item) => item.code === language)?.native ?? 'English'
}

/** Used by seed data and created when the user submits a new command. */
export function nextTimelineId(): string {
  return uid('tl')
}
