import { daysFromNow, minutesAgo } from '@/lib/format'
import { planDemoMission } from '@/lib/integrations/demo-planner'
import type {
  ActivityEvent,
  Agent,
  AgentId,
  Approval,
  MissionRun,
  PlanStep,
  Task,
  TimeSavedPoint,
  TrendPoint,
  VaultFile,
} from '@/lib/types'

/**
 * Sample data for the demo build. Everything here is fictional and is labelled
 * as demo data in the interface. No record is persisted between reloads.
 */

export const DEMO_USER = {
  name: 'Ananya',
  firstName: 'Ananya',
  email: 'ananya@missionzero.demo',
  plan: 'Studio plan',
} as const

export const agents: Agent[] = [
  {
    id: 'research',
    name: 'Research Agent',
    shortName: 'Research',
    role: 'Evidence & insight',
    description: 'Scans the open web, papers and the files you already own, then compresses what it finds into a brief with citations you can check.',
    capabilities: ['Web & paper search', 'Competitor analysis', 'Fact verification', 'Source citation'],
    tone: 'accent',
    availability: 'online',
    tasksCompleted: 46,
    successRate: 96,
    avgMinutes: 4.2,
    languages: ['English', 'हिन्दी', 'தமிழ்'],
  },
  {
    id: 'document',
    name: 'Creation Agent',
    shortName: 'Creation',
    role: 'Creation & deliverables',
    description: 'Turns research and raw inputs into finished memos, decks, reports and checklists, writing each deliverable end to end in your house structure and tone.',
    capabilities: ['Reports & memos', 'Deck outlines', 'Templates & formatting', 'Export packages'],
    tone: 'primary',
    availability: 'online',
    tasksCompleted: 31,
    successRate: 98,
    avgMinutes: 6.5,
    languages: ['English', 'हिन्दी', 'मराठी'],
  },
  {
    id: 'verification',
    name: 'Verification Agent',
    shortName: 'Verification',
    role: 'Checks & quality gates',
    description: 'Reviews drafts against the original instruction and research notes — checking completeness, internal consistency, unsupported claims and whether an action needs your approval before it leaves the workspace.',
    capabilities: ['Completeness review', 'Fact & consistency checks', 'Risk & approval detection', 'Revision notes'],
    tone: 'positive',
    availability: 'online',
    tasksCompleted: 12,
    successRate: 97,
    avgMinutes: 2.1,
    languages: ['English', 'हिन्दी', 'தமிழ்'],
  },
  {
    id: 'study',
    name: 'Study Agent',
    shortName: 'Study',
    role: 'Learning & revision',
    description: 'Plans syllabi into realistic daily sessions, builds spaced-revision checklists and tracks what needs to be re-tested.',
    capabilities: ['Syllabus mapping', 'Revision schedules', 'Self-test design', 'Error-log review'],
    tone: 'positive',
    availability: 'online',
    tasksCompleted: 18,
    successRate: 95,
    avgMinutes: 3.1,
    languages: ['English', 'हिन्दी', 'বাংলা', 'తెలుగు'],
  },
  {
    id: 'communication',
    name: 'Communication Agent',
    shortName: 'Comms',
    role: 'Outreach & follow-ups',
    description: 'Drafts clear, personalised messages and prepares them for sending — but always pauses at an approval request before anything leaves your mailbox.',
    capabilities: ['Personalised drafts', 'Follow-up sequences', 'Tone checks', 'Send requests'],
    tone: 'warning',
    availability: 'online',
    tasksCompleted: 27,
    successRate: 92,
    avgMinutes: 2.4,
    languages: ['English', 'हिन्दी', 'తమిళ్'],
  },
]

export const agentMap: Record<AgentId, Agent> = Object.fromEntries(
  agents.map((agent) => [agent.id, agent]),
) as Record<AgentId, Agent>


export const QUICK_ACTIONS = [
  {
    id: 'qa-research',
    label: 'Research brief',
    hint: 'Cited brief in minutes',
    prompt: 'Research the top five EV charging operators in India and summarise their pricing, coverage and key risks.',
  },
  {
    id: 'qa-proposal',
    label: 'Client proposal',
    hint: 'Draft, review, share',
    prompt: 'Draft a proposal for a brand refresh project for a D2C skincare client, with scope, timeline and pricing options.',
  },
  {
    id: 'qa-study',
    label: 'Study plan',
    hint: 'Day-by-day revision',
    prompt: 'Build a 14-day revision plan for a Class 12 physics board exam, two hours a day.',
  },
  {
    id: 'qa-followup',
    label: 'Follow-up mails',
    hint: 'Held for your approval',
    prompt: 'Write personalised follow-up emails to the eight leads from last week’s demo day.',
  },
] as const

const campaignPrompt = 'Compare the three vendor proposals and draft a leadership memo.'
const campaignPlan = planDemoMission(campaignPrompt)

function buildSeedMission(): MissionRun {
  const seedSteps: PlanStep[] = campaignPlan.steps.map((step, index) => {
    const elapsedMs = index < 2 ? step.budgetMs : index === 2 ? Math.round(step.budgetMs * 0.45) : 0
    return {
      ...step,
      id: `step-${index + 1}`,
      elapsedMs,
      status: index < 2 ? 'done' : index === 2 ? 'active' : 'queued',
    }
  })
  const elapsedMs = seedSteps.reduce((total, step) => total + step.elapsedMs, 0)

  return {
    id: 'msn-seed-1',
    title: campaignPlan.title,
    prompt: campaignPrompt,
    language: 'en',
    status: 'running',
    createdAt: minutesAgo(6),
    elapsedMs,
    steps: seedSteps,
    timeline: [
      { id: 'tl-seed-1', at: 0, kind: 'info', text: 'Demo planner created a 5-step plan. No model was called.' },
      { id: 'tl-seed-2', at: 5200, kind: 'step', agentId: 'research', text: 'Research Agent finished “Gather inputs and references”' },
      { id: 'tl-seed-3', at: 10_000, kind: 'step', agentId: 'document', text: 'Creation Agent finished “Outline the structure section by section”' },
      { id: 'tl-seed-4', at: elapsedMs, kind: 'info', agentId: 'document', text: 'Creation Agent started “Draft the full document”' },
    ],
    sources: 'demo-planner',
    summary: campaignPlan.summary,
    plannedOutputs: campaignPlan.outputs,
    plannedApproval: campaignPlan.approval,
    approvalRequested: false,
    outputFileIds: [],
    taskId: 'task-mission-1',
  }
}

export const seedMission: MissionRun = buildSeedMission()

export const seedTasks: Task[] = [
  {
    id: 'task-mission-1',
    title: seedMission.title,
    summary: seedMission.summary,
    status: 'executing',
    priority: 'high',
    agentId: 'document',
    due: daysFromNow(1),
    createdAt: seedMission.createdAt,
    progress: 46,
    subtasks: seedMission.steps.map((step, index) => ({
      id: `sub-msn-${index + 1}`,
      title: step.title,
      done: step.status === 'done',
    })),
    source: 'demo-mission',
    tags: ['mission', 'leadership'],
    missionId: seedMission.id,
  },
  {
    id: 'task-3',
    title: 'Build pricing & risk comparison matrix',
    summary: 'Normalise the three proposals onto one sheet: annual cost, lock-in, SLA penalties and migration risk.',
    status: 'executing',
    priority: 'critical',
    agentId: 'research',
    due: daysFromNow(1),
    createdAt: minutesAgo(200),
    progress: 68,
    subtasks: [
      { id: 'sub-3-1', title: 'Extract pricing tables from all three proposals', done: true },
      { id: 'sub-3-2', title: 'Normalise to a three-year total cost', done: true },
      { id: 'sub-3-3', title: 'Score SLA penalties and lock-in clauses', done: true },
      { id: 'sub-3-4', title: 'Flag missing clauses for follow-up', done: false },
    ],
    source: 'demo-seed',
    tags: ['vendors', 'analysis'],
  },
  {
    id: 'task-4',
    title: 'Write follow-up emails for 8 demo-day leads',
    summary: 'One short personalised message per lead, held at a send request until you approve.',
    status: 'executing',
    priority: 'high',
    agentId: 'communication',
    due: daysFromNow(2),
    createdAt: minutesAgo(95),
    progress: 80,
    subtasks: [
      { id: 'sub-4-1', title: 'Pull context from demo-day notes', done: true },
      { id: 'sub-4-2', title: 'Draft all eight messages', done: true },
      { id: 'sub-4-3', title: 'Run tone and opt-out check', done: true },
      { id: 'sub-4-4', title: 'Send request approved', done: false },
    ],
    source: 'demo-seed',
    tags: ['outreach', 'demo-day'],
    approvalId: 'apr-1',
  },
  {
    id: 'task-5',
    title: 'Map EV charging operators in India',
    summary: 'Coverage, pricing model and funding for the five largest operators, with a one-page comparison.',
    status: 'pending',
    priority: 'medium',
    agentId: 'research',
    due: daysFromNow(4),
    createdAt: minutesAgo(60),
    progress: 0,
    subtasks: [
      { id: 'sub-5-1', title: 'Shortlist operators by charger count', done: false },
      { id: 'sub-5-2', title: 'Collect pricing per kWh', done: false },
      { id: 'sub-5-3', title: 'Draft comparison table', done: false },
    ],
    source: 'demo-seed',
    tags: ['market', 'mobility'],
  },
  {
    id: 'task-6',
    title: 'Summarise SEBI consultation paper on algo trading',
    summary: 'Eight-page summary: what changes, who is affected, and what it means for retail brokers.',
    status: 'pending',
    priority: 'high',
    agentId: 'research',
    due: daysFromNow(3),
    createdAt: minutesAgo(52),
    progress: 0,
    subtasks: [
      { id: 'sub-6-1', title: 'Read the consultation paper', done: false },
      { id: 'sub-6-2', title: 'Extract the five key proposals', done: false },
      { id: 'sub-6-3', title: 'Add impact notes for brokers', done: false },
    ],
    source: 'demo-seed',
    tags: ['regulatory', 'fintech'],
  },
  {
    id: 'task-7',
    title: 'Create 14-day Class 12 physics revision plan',
    summary: 'Two hours a day, weighted to current-electricity and optics, with two timed mock tests.',
    status: 'pending',
    priority: 'medium',
    agentId: 'study',
    due: daysFromNow(5),
    createdAt: minutesAgo(43),
    progress: 0,
    subtasks: [
      { id: 'sub-7-1', title: 'Rank chapters by board weightage', done: false },
      { id: 'sub-7-2', title: 'Allocate daily sessions', done: false },
      { id: 'sub-7-3', title: 'Add self-test checkpoints', done: false },
    ],
    source: 'demo-seed',
    tags: ['study', 'cbse'],
  },
  {
    id: 'task-8',
    title: 'Turn Q3 onboarding notes into a 10-slide deck',
    summary: 'Five themes from the onboarding interviews, each with one customer quote and a suggested fix.',
    status: 'pending',
    priority: 'medium',
    agentId: 'document',
    due: daysFromNow(6),
    createdAt: minutesAgo(130),
    progress: 0,
    subtasks: [
      { id: 'sub-8-1', title: 'Cluster the interview notes', done: false },
      { id: 'sub-8-2', title: 'Pick one quote per theme', done: false },
      { id: 'sub-8-3', title: 'Outline ten slides', done: false },
    ],
    source: 'demo-seed',
    tags: ['research', 'product'],
  },
  {
    id: 'task-9',
    title: 'Draft December investor update',
    summary: 'One page: metrics, wins, asks and a short founder note.',
    status: 'pending',
    priority: 'critical',
    agentId: 'communication',
    due: daysFromNow(2),
    createdAt: minutesAgo(25),
    progress: 0,
    subtasks: [
      { id: 'sub-9-1', title: 'Assemble the metric table', done: false },
      { id: 'sub-9-2', title: 'Write the founder note', done: false },
      { id: 'sub-9-3', title: 'Prepare the send request', done: false },
    ],
    source: 'demo-seed',
    tags: ['investors', 'monthly'],
  },
  {
    id: 'task-10',
    title: 'Competitor teardown: three D2C skincare brands',
    summary: 'Pricing, positioning, ad-spend signals and where each brand is weakest.',
    status: 'completed',
    priority: 'high',
    agentId: 'research',
    due: daysFromNow(-2),
    createdAt: minutesAgo(1600),
    progress: 100,
    subtasks: [
      { id: 'sub-10-1', title: 'Collect pricing and SKU range', done: true },
      { id: 'sub-10-2', title: 'Estimate ad-spend from public data', done: true },
      { id: 'sub-10-3', title: 'Write the teardown brief', done: true },
    ],
    source: 'demo-seed',
    tags: ['market', 'd2c'],
    outcome: '12-page teardown with pricing, positioning and spend estimates saved to the vault.',
  },
  {
    id: 'task-11',
    title: 'Polish the board deck narrative',
    summary: 'Rewrote six slides around one argument per slide and tightened the executive summary.',
    status: 'completed',
    priority: 'high',
    agentId: 'document',
    due: daysFromNow(-4),
    createdAt: minutesAgo(2900),
    progress: 100,
    subtasks: [
      { id: 'sub-11-1', title: 'Rewrite the executive summary', done: true },
      { id: 'sub-11-2', title: 'One argument per slide', done: true },
      { id: 'sub-11-3', title: 'Add appendix source list', done: true },
    ],
    source: 'demo-seed',
    tags: ['board', 'narrative'],
    outcome: 'Deck narrative revised; exported as “Board deck narrative”.',
  },
  {
    id: 'task-12',
    title: '7-day study schedule for AWS Solutions Architect',
    summary: 'Daily focus areas, two mock exams and an error log.',
    status: 'completed',
    priority: 'low',
    agentId: 'study',
    due: daysFromNow(-6),
    createdAt: minutesAgo(5200),
    progress: 100,
    subtasks: [
      { id: 'sub-12-1', title: 'Map domains to days', done: true },
      { id: 'sub-12-2', title: 'Schedule two mock exams', done: true },
    ],
    source: 'demo-seed',
    tags: ['study', 'aws'],
    outcome: 'Schedule exported as a checklist.',
  },
  {
    id: 'task-13',
    title: 'Reply templates for inbound partnership emails',
    summary: 'Four reusable replies for common partnership enquiries, each under 120 words.',
    status: 'completed',
    priority: 'medium',
    agentId: 'communication',
    due: daysFromNow(-8),
    createdAt: minutesAgo(7000),
    progress: 100,
    subtasks: [
      { id: 'sub-13-1', title: 'Group enquiries into four types', done: true },
      { id: 'sub-13-2', title: 'Draft templates', done: true },
    ],
    source: 'demo-seed',
    tags: ['templates', 'partnerships'],
    outcome: 'Four templates saved to the vault.',
  },
  {
    id: 'task-14',
    title: 'Scrape competitor pricing pages',
    summary: 'Collect live price lists for the three largest competitors.',
    status: 'failed',
    priority: 'medium',
    agentId: 'research',
    due: daysFromNow(-1),
    createdAt: minutesAgo(880),
    progress: 24,
    subtasks: [
      { id: 'sub-14-1', title: 'Fetch public pricing pages', done: true },
      { id: 'sub-14-2', title: 'Bypass login wall', done: false },
    ],
    source: 'demo-seed',
    tags: ['pricing', 'blocked'],
    outcome: 'Stopped: two of the three sites put pricing behind a login. Needs a different source or manual input.',
  },
  {
    id: 'task-15',
    title: 'Publish the weekly newsletter draft',
    summary: 'Schedule the Tuesday edition to the newsletter list.',
    status: 'failed',
    priority: 'high',
    agentId: 'communication',
    due: daysFromNow(-3),
    createdAt: minutesAgo(4400),
    progress: 60,
    subtasks: [
      { id: 'sub-15-1', title: 'Prepare newsletter draft', done: true },
      { id: 'sub-15-2', title: 'Approval to publish', done: false },
    ],
    source: 'demo-seed',
    tags: ['newsletter', 'blocked'],
    outcome: 'Stopped at the approval step: the publish request was rejected.',
    approvalId: 'apr-5',
  },
]

export const seedApprovals: Approval[] = [
  {
    id: 'apr-1',
    title: 'Send 8 follow-up emails to demo-day leads',
    whatHappens: 'Communication Agent will send eight individual emails from your connected Gmail account, one to each lead you met at last week’s demo day.',
    details: [
      'Sender: ananya@missionzero.demo (connected Gmail)',
      'Recipients: 8 leads — 3 warm, 4 cold, 1 previous no-reply',
      'Each message is under 120 words with a single ask and an opt-out line',
      'No attachments and no tracking pixels',
    ],
    ifApproved: 'All eight emails are queued to send in the next minute.',
    ifRejected: 'Nothing is sent. The drafts stay in your vault so you can edit them.',
    category: 'email',
    agentId: 'communication',
    relatedTask: 'Write follow-up emails for 8 demo-day leads',
    requestedAt: minutesAgo(9),
    status: 'pending',
    risk: 'medium',
  },
  {
    id: 'apr-2',
    title: 'Share “Q3 Vendor Comparison” memo with leadership',
    whatHappens: 'Creation Agent will create a view-only link in the “Leadership review” folder and give access to seven people on your leadership team.',
    details: [
      'Folder: Leadership review (Google Drive)',
      'People: 4 directors, 2 founders, 1 finance lead',
      'Access: view-only, download and copy disabled, comments allowed',
      'No one outside your organisation is added',
    ],
    ifApproved: 'The link is created and the seven reviewers get a notification.',
    ifRejected: 'The memo stays private in your vault; no notifications are sent.',
    category: 'file',
    agentId: 'document',
    relatedTask: seedMission.title,
    requestedAt: minutesAgo(21),
    status: 'pending',
    risk: 'low',
  },
  {
    id: 'apr-3',
    title: 'Publish “State of EV Charging” brief to the public blog',
    whatHappens: 'Research Agent will publish the finished brief as a public page on your company blog, where anyone — including search engines — can read it.',
    details: [
      'Destination: blog.missionzero.demo (public)',
      'Includes the pricing table and the three charts in the brief',
      'Search engines can index it and archives may keep copies',
      'Two quotes are attributed; one competitor is named critically',
    ],
    ifApproved: 'The page goes live immediately and a link is emailed to your subscribers.',
    ifRejected: 'Nothing is published. The brief stays available to your team only.',
    category: 'publish',
    agentId: 'research',
    relatedTask: 'Map EV charging operators in India',
    requestedAt: minutesAgo(48),
    status: 'pending',
    risk: 'high',
  },
  {
    id: 'apr-4',
    title: 'Create calendar reminders for board-meeting prep',
    whatHappens: 'Communication Agent will add three reminders to your connected calendar: one week, three days and one day before the board meeting.',
    details: [
      'Calendar: ananya@missionzero.demo',
      'Three events, 15 minutes each, with the prep checklist attached',
      'No invitations are sent to anyone else',
    ],
    ifApproved: 'The three reminders are added to your calendar.',
    ifRejected: 'No calendar events are created.',
    category: 'calendar',
    agentId: 'communication',
    relatedTask: 'Polish the board deck narrative',
    requestedAt: minutesAgo(300),
    status: 'approved',
    risk: 'low',
    resolvedAt: minutesAgo(280),
    outcome: 'Recorded as approved in this demo. No calendar events were created.',
  },
  {
    id: 'apr-5',
    title: 'Add 1,200 imported leads to the newsletter list',
    whatHappens: 'Communication Agent will upload a 1,200-contact list bought from a data vendor into your newsletter audience.',
    details: [
      'Source: purchased list, no recorded opt-in',
      'Would trigger the next newsletter send to 1,200 people',
      'Likely breach of the newsletter provider’s consent policy',
    ],
    ifApproved: 'All 1,200 contacts are added and included in the next campaign.',
    ifRejected: 'The list is discarded and nothing is uploaded.',
    category: 'data',
    agentId: 'communication',
    relatedTask: 'Publish the weekly newsletter draft',
    requestedAt: minutesAgo(4300),
    status: 'rejected',
    risk: 'high',
    resolvedAt: minutesAgo(4400),
    outcome: 'Rejected because the list has no recorded consent. The related task was stopped.',
  },
]

const demoVaultFiles: Omit<VaultFile, 'createdAt'>[] = [
  {
    id: 'file-1',
    name: 'Q3 Vendor Comparison Memo.md',
    kind: 'document',
    format: 'md',
    sizeKb: 42,
    agentId: 'document',
    missionTitle: 'Compare the three vendor proposals',
    summary: 'Four-page memo comparing the three vendor proposals on cost, lock-in and delivery risk.',
    tags: ['vendors', 'leadership'],
    content: `# Q3 Vendor Comparison Memo

## Purpose
Ask leadership to choose between three vendor proposals for the fulfilment platform.

## Proposals at a glance
| | Vendor A | Vendor B | Vendor C |
| --- | --- | --- | --- |
| Annual cost | ₹18.4L | ₹21.0L | ₹24.6L |
| Setup time | 10 weeks | 7 weeks | 4 weeks |
| SLA penalty | None | 2× monthly | 5× monthly |
| Lock-in | 36 months | 24 months | 12 months |

## Recommendation
Vendor B: the only option with both a meaningful SLA penalty and a 24-month exit.

## Risks
- Vendor B needs one integration we have not built yet.
- Vendor C is faster but 34% more expensive over three years.

## Decision requested
Approve Vendor B for a pilot of two warehouses before the board meeting.
`,
  },
  {
    id: 'file-2',
    name: 'Vendor Pricing Matrix.csv',
    kind: 'report',
    format: 'csv',
    sizeKb: 11,
    agentId: 'research',
    missionTitle: 'Compare the three vendor proposals',
    summary: 'Normalised three-year cost breakdown for the three vendor proposals.',
    tags: ['vendors', 'pricing'],
    content: `line_item,Vendor A,Vendor B,Vendor C
annual_license,1840000,2100000,2460000
setup_fee,250000,150000,50000
integration_estimate,400000,320000,180000
support_addon,120000,90000,150000
warranty_risk_equalised,0,0,0
three_year_total,7760000,7770000,8140000
`,
  },
  {
    id: 'file-3',
    name: 'Series A Investor Update — December.md',
    kind: 'document',
    format: 'md',
    sizeKb: 28,
    agentId: 'communication',
    missionTitle: 'Draft December investor update',
    summary: 'One-page investor update with metrics, wins and two asks.',
    tags: ['investors', 'monthly'],
    content: `# November in review

**Metrics**
- Revenue: ₹32.4L (+11% MoM)
- Active teams: 148 (+19)
- Net revenue retention: 108%

**Wins**
- Signed our first two education customers.
- Mission turnaround fell from 9 minutes to 6.

**What did not go well**
- Two enterprise trials stalled on security review.

**Asks**
1. Intros to CISOs who have run a SaaS vendor review.
2. Referrals to mid-size accounting firms.

— Ananya
`,
  },
  {
    id: 'file-4',
    name: 'Onboarding Deck Outline.md',
    kind: 'presentation',
    format: 'md',
    sizeKb: 36,
    agentId: 'document',
    missionTitle: 'Turn Q3 onboarding notes into a deck',
    summary: 'Ten-slide outline: five themes from onboarding interviews, each with a quote and a suggested fix.',
    tags: ['product', 'onboarding'],
    content: `# From notes to deck — 10 slides

1. Title: What 24 onboardings taught us
2. The method: 24 interviews, 5 themes, 1 fix per theme
3. Theme 1 — “I could not tell what to do first”
4. Fix 1: a single three-task starting checklist
5. Theme 2 — “Inviting my team was confusing”
6. Fix 2: invite links with a pre-set role
7. Theme 3 — “The first result arrived too slowly”
8. Fix 3: a starter mission that finishes in two minutes
9. Theme 4 & 5 — reporting and language
10. What we will ship next quarter
`,
  },
  {
    id: 'file-5',
    name: 'Class 12 Physics Revision Plan.md',
    kind: 'checklist',
    format: 'md',
    sizeKb: 19,
    agentId: 'study',
    missionTitle: 'Create a 14-day Class 12 physics revision plan',
    summary: '14-day checklist weighted to current electricity and optics.',
    tags: ['study', 'cbse'],
    content: `# Class 12 Physics — 14-day plan

- [x] Day 1 — Diagnostic test, log every miss
- [x] Day 2 — Current electricity: concept notes
- [ ] Day 3 — Current electricity: 12 numericals
- [ ] Day 4 — Optics: ray diagrams
- [ ] Day 5 — Optics: 10 numericals
- [ ] Day 6 — Mixed set, timed
- [ ] Day 7 — Mock test 1 (3 hours)
- [ ] Day 8 — Review mock, re-do misses
- [ ] Day 9 — Magnetism and matter
- [ ] Day 10 — EMI and AC: formula sheet
- [ ] Day 11 — Mixed set, timed
- [ ] Day 12 — Mock test 2 (3 hours)
- [ ] Day 13 — Error log only, no new topics
- [ ] Day 14 — Light revision, sleep early
`,
  },
  {
    id: 'file-6',
    name: 'D2C Skincare Competitor Teardown.md',
    kind: 'report',
    format: 'md',
    sizeKb: 88,
    agentId: 'research',
    missionTitle: 'Competitor teardown: three D2C skincare brands',
    summary: 'Pricing, positioning, ad-spend signals and the weakest point of each brand.',
    tags: ['market', 'd2c'],
    content: `# D2C Skincare — Competitor Teardown

## Brand 1 — priced for trial
- 12 SKUs under ₹499, heavy bundling at checkout.
- Ad-spend signals: 60+ active creatives, mostly UGC.
- Weak point: almost no serum range above ₹899.

## Brand 2 — priced for routines
- Routine builder drives 2.4 items per order.
- Weak point: slow delivery beyond metro cities.

## Brand 3 — priced for dermatology
- Strongest trust signals, weakest acquisition.
- Weak point: only one entry-price product.

## Where this leaves us
Own the ₹699–₹999 serum slot with a routine bundle and first-90-day delivery promise.
`,
  },
  {
    id: 'file-7',
    name: 'Demo-Day Follow-up Pack.md',
    kind: 'document',
    format: 'md',
    sizeKb: 31,
    agentId: 'communication',
    missionTitle: 'Write and send demo-day follow-ups',
    summary: 'Eight personalised follow-up drafts, held before sending.',
    tags: ['outreach', 'demo-day'],
    content: `# Demo-day follow-ups — draft pack

## Warm leads
**Priya N.** — asked about team roles. Reply: yes, three roles ship next month.
**Kunal S.** — asked about pricing per seat. Reply: send the two-tier sheet.

## Cold leads
**Rohan M.** — interested in reporting. One-line value, no attachments.
**Ishita R.** — community query, reply template.

## No reply yet
**Meera J.** — closing the loop, no pressure.

_Every message includes an opt-out line. Held before sending._
`,
  },
  {
    id: 'file-8',
    name: 'Weekly Admin Checklist.md',
    kind: 'checklist',
    format: 'md',
    sizeKb: 9,
    agentId: 'study',
    missionTitle: 'Build a weekly admin routine',
    summary: 'Fifteen-minute Friday routine to close the week and reset for Monday.',
    tags: ['routine', 'admin'],
    content: `# Friday reset checklist

- [ ] Clear the inbox to zero or snooze properly
- [ ] Review this week’s missions and archive finished ones
- [ ] Check the vault for files that need sharing
- [ ] Review pending approvals (none left waiting)
- [ ] Pick three priorities for Monday
- [ ] Note one thing that took longer than expected
`,
  },
]

export const seedFiles: VaultFile[] = demoVaultFiles.map((file, index) => ({
  ...file,
  createdAt: minutesAgo(90 + index * 340),
}))

export const seedActivities: ActivityEvent[] = [
  {
    id: 'act-1',
    type: 'started',
    title: 'Mission started',
    description: 'Creation Agent picked up “Draft the full document” for the vendor comparison memo.',
    agentId: 'document',
    at: minutesAgo(3),
    demo: true,
  },
  {
    id: 'act-2',
    type: 'approved',
    title: 'Share request awaiting approval',
    description: '“Q3 Vendor Comparison” memo needs your permission before it can be shared with leadership.',
    agentId: 'document',
    at: minutesAgo(21),
    demo: true,
  },
  {
    id: 'act-3',
    type: 'completed',
    title: 'Task completed',
    description: 'Research Agent finished the D2C skincare competitor teardown and saved a 12-page brief.',
    agentId: 'research',
    at: minutesAgo(140),
    demo: true,
  },
  {
    id: 'act-4',
    type: 'file',
    title: 'File created',
    description: '“Series A Investor Update — December” was added to the vault.',
    agentId: 'communication',
    at: minutesAgo(210),
    demo: true,
  },
  {
    id: 'act-5',
    type: 'rejected',
    title: 'Send request waiting',
    description: 'Follow-up mail pack is ready. Communication Agent is waiting for a send approval.',
    agentId: 'communication',
    at: minutesAgo(95),
    demo: true,
  },
  {
    id: 'act-6',
    type: 'failed',
    title: 'Task stopped',
    description: 'Newsletter publish was stopped because the related approval was rejected.',
    agentId: 'communication',
    at: minutesAgo(4400),
    demo: true,
  },
  {
    id: 'act-7',
    type: 'completed',
    title: 'Task completed',
    description: 'Creation Agent polished the board deck narrative and exported the revised outline.',
    agentId: 'document',
    at: minutesAgo(2900),
    demo: true,
  },
  {
    id: 'act-8',
    type: 'completed',
    title: 'Task completed',
    description: 'Study Agent produced a 7-day AWS Solutions Architect schedule.',
    agentId: 'study',
    at: minutesAgo(5200),
    demo: true,
  },
  {
    id: 'act-9',
    type: 'created',
    title: 'Task queued',
    description: '“Draft December investor update” was queued with a critical priority.',
    agentId: 'communication',
    at: minutesAgo(25),
    demo: true,
  },
  {
    id: 'act-10',
    type: 'info',
    title: 'Demo workspace loaded',
    description: 'All tasks, files, approvals and history shown here are sample data.',
    at: minutesAgo(12),
    demo: true,
  },
]

function lastDays(count: number): { day: string; date: string }[] {
  const formatter = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
  const now = Date.now()
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(now - (count - 1 - index) * 86_400_000)
    return { day: formatter.format(date), date: date.toISOString() }
  })
}

const dayWindow = lastDays(14)

export const completionTrend: TrendPoint[] = dayWindow.map(({ day }, index) => {
  const completed = [4, 6, 5, 8, 7, 9, 6, 10, 8, 11, 9, 12, 10, 13][index] ?? 0
  return { day, completed, planned: completed + [2, 1, 3, 1, 2, 0, 3, 1, 2, 1, 3, 0, 2, 1][index]! }
})

export const timeSaved: TimeSavedPoint[] = dayWindow.map(({ day }, index) => ({
  day,
  minutes: [72, 94, 81, 128, 110, 142, 96, 158, 124, 171, 139, 186, 152, 198][index] ?? 0,
}))

export const analyticsTotals = {
  tasksCompleted30d: 214,
  tasksCompletedDelta: '+18%',
  hoursSaved30d: 54.6,
  hoursSavedDelta: '+11%',
  avgTurnaroundMinutes: 6.4,
  avgTurnaroundDelta: '−22%',
  successRate: 94.2,
  approvalRequests: 37,
  approvalsApproved: 34,
} as const
