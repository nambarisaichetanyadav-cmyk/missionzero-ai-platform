import { getCollaborationEnvironment } from '@/lib/ai/provider'
import { getGeminiModel } from '@/lib/gemini/client'
import { SARVAM_MODEL } from '@/lib/sarvam/client'
import { isWebResearchConfigured } from '@/lib/research/tavily'
import type { IntegrationStatus } from './types'

/**
 * Server-only. Reads whether the optional backends are configured and returns
 * booleans — key values never leave this module and are never sent to a client.
 *
 * Expected environment variables:
 *   GEMINI_API_KEY            - Google Gemini API key (drafting lead for every agent step)
 *   Sarvamapikey              - Sarvam AI key (review partner that finalises every draft; multilingual, voice transcription and speech synthesis)
 *   TAVILY_API_KEY            - Tavily Search key for the Research Agent
 *   LANGGRAPH_API_URL         - base URL of the Python LangGraph service
 *   LANGGRAPH_API_KEY         - bearer token for that service
 *   DATABASE_URL              - Postgres (Neon) connection string for saved tasks, runs and files
 */
export interface ServerIntegrationConfig {
  geminiApiKey: string | null
  sarvamApiKey: string | null
  langgraphUrl: string | null
  langgraphApiKey: string | null
}

export function readIntegrationConfig(): ServerIntegrationConfig {
  return {
    geminiApiKey: process.env.GEMINI_API_KEY || null,
    sarvamApiKey: process.env.Sarvamapikey || null,
    langgraphUrl: process.env.LANGGRAPH_API_URL || null,
    langgraphApiKey: process.env.LANGGRAPH_API_KEY || null,
  }
}

export function getIntegrationStatus(): IntegrationStatus {
  const config = readIntegrationConfig()
  const langgraphConfigured = Boolean(config.langgraphUrl)
  const geminiConfigured = Boolean(config.geminiApiKey)
  const sarvamConfigured = Boolean(config.sarvamApiKey)
  const researchConfigured = isWebResearchConfigured()
  const storageConfigured = Boolean(process.env.DATABASE_URL)
  const geminiModel = getGeminiModel()
  const sarvamModel = SARVAM_MODEL
  const environment = getCollaborationEnvironment()

  // The orchestrator's planning lead right now: Gemini whenever it is configured.
  const planner = langgraphConfigured ? 'langgraph' : geminiConfigured ? 'gemini' : sarvamConfigured ? 'sarvam' : 'local-demo-planner'

  const researchNote = researchConfigured
    ? 'Tavily Search is configured on the server, so the Research Agent runs real web searches and cites the pages it actually retrieved.'
    : 'Tavily Search is not configured (TAVILY_API_KEY missing), so missions stop at the research stage with a clear error instead of inventing sources.'

  const storageNote = storageConfigured
    ? 'Tasks, executions, agent activity logs and generated files are stored in Postgres.'
    : 'DATABASE_URL is not set in this environment, so tasks, runs and generated files cannot be saved until Postgres is connected.'

  let note: string
  if (environment === 'duet') {
    note = `Gemini AI (${geminiModel}) and Sarvam AI (${sarvamModel}) run as a two-model team: Gemini drafts every agent step (mission plan, research brief, deliverables and verification review), then Sarvam AI reviews that draft against the same instructions and returns the final version, strengthening completeness and Indian-language quality. Both providers are called on every step and each run logs the handoffs. If one cannot take part, the other completes that step alone. No API key reaches the browser. ${researchNote} ${storageNote} Seeded approvals and analytics remain sample data.`
  } else if (environment === 'gemini-only') {
    note = `Gemini AI (${geminiModel}) is configured on the server and currently drafts and finalises every agent step alone, because Sarvam AI (Sarvamapikey) is not configured as the review partner. Add Sarvamapikey in Vercel to switch on the two-model Gemini × Sarvam collaboration. No API key reaches the browser. ${researchNote} ${storageNote} Seeded approvals and analytics remain sample data.`
  } else if (environment === 'sarvam-only') {
    note = `Sarvam AI (${sarvamModel}) is configured on the server and currently completes every agent step alone, because GEMINI_API_KEY is not configured as the drafting lead. Add GEMINI_API_KEY in Vercel to switch on the two-model Gemini × Sarvam collaboration. No API key reaches the browser. ${researchNote} ${storageNote} Seeded approvals and analytics remain sample data.`
  } else if (langgraphConfigured) {
    note = `A LangGraph URL is configured, but AI Workspace needs GEMINI_API_KEY (drafting lead) and Sarvamapikey (review partner) on the server to run missions. ${researchNote} ${storageNote}`
  } else {
    note = `Neither Gemini AI nor Sarvam AI is configured on the server yet. Add GEMINI_API_KEY (drafting lead) and Sarvamapikey (review partner) to switch on the two-model collaboration; until then AI Workspace missions show a clear error and no demo response is substituted. ${researchNote} ${storageNote}`
  }

  return {
    mode: environment !== 'none' || langgraphConfigured ? 'connected' : 'demo',
    planner,
    providers: {
      environment,
      lead: geminiConfigured ? 'gemini' : 'none',
      partner: sarvamConfigured ? 'sarvam' : 'none',
      geminiConfigured,
      geminiModel,
      sarvamConfigured,
      sarvamModel,
      collaborationEnabled: environment === 'duet',
    },
    services: [
      {
        id: 'gemini',
        name: 'Google Gemini',
        role: `Drafting lead — writes the first version of every mission plan, research brief, deliverable and verification review through POST /api/missions (server-side Gemini API, model ${geminiModel})`,
        configured: geminiConfigured,
        envVar: 'GEMINI_API_KEY',
      },
      {
        id: 'sarvam',
        name: 'Sarvam AI',
        role: `Review partner — reviews and finalises each Gemini draft for completeness, formatting and Indian-language quality, and owns multilingual tasks, voice transcription and speech synthesis (model ${sarvamModel})`,
        configured: sarvamConfigured,
        envVar: 'Sarvamapikey',
      },
      {
        id: 'tavily',
        name: 'Tavily Search',
        role: 'Live web research for the Research Agent: real pages, URLs and publication dates through POST /api/research and every mission run',
        configured: researchConfigured,
        envVar: 'TAVILY_API_KEY',
      },
      {
        id: 'langgraph',
        name: 'LangGraph backend',
        role: 'Reserved Python orchestration service — not called by this build',
        configured: langgraphConfigured,
        envVar: 'LANGGRAPH_API_URL',
      },
      {
        id: 'postgres',
        name: 'Postgres storage',
        role: 'Saved tasks, executions, agent activity logs and generated files',
        configured: storageConfigured,
        envVar: 'DATABASE_URL',
      },
    ],
    note,
  }
}
