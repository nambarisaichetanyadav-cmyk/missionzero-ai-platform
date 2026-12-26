'use client'

import { Badge } from '@/components/ui/badge'
import { Panel, PanelHeading } from '@/components/ui/panel'
import { AgentNetwork, NetworkLegend } from '@/components/visual/agent-network'
import { networkIsActive, runNetwork } from '@/lib/agent-network'
import type { MissionRunRecord } from '@/lib/agents/types'
import { cn } from '@/lib/utils'

/**
 * Real-time view of the Orchestrator and specialist agents for the open run.
 * Statuses are derived from the run's plan steps and stage, never simulated.
 */
export function LiveAgentNetwork({ run, className }: { run: MissionRunRecord | null; className?: string }) {
  const nodes = runNetwork(run)
  const active = networkIsActive(nodes)
  const executing = nodes.filter((node) => node.state === 'executing').length

  const description = run
    ? active
      ? 'Connected to this run. A node lights up and its connection pulses only while that agent is working on a real step.'
      : 'This run is no longer executing. The network keeps the final state each agent finished in.'
    : 'Send an instruction and watch the Orchestrator plan while the Research, Creation and Verification Agents work as a two-model team: Gemini AI drafts each step, Sarvam AI reviews and finalises it.'

  return (
    <Panel className={cn('relative overflow-hidden p-5 sm:p-6 animate-rise', className)}>
      <PanelHeading
        eyebrow="3D agent network"
        title="Orchestrator + specialist agents"
        description={description}
        action={
          <Badge tone={active ? 'accent' : run ? 'positive' : 'neutral'} dot pulse={active}>
            {active ? `${executing} executing` : run ? 'Run ended' : 'Standing by'}
          </Badge>
        }
      />
      <div className="glass-inset relative mt-5 overflow-hidden rounded-2xl">
        <AgentNetwork
          nodes={nodes}
          className="h-[280px] sm:h-[300px]"
          label={run ? 'Agent network for the current run' : 'Agent network standing by'}
        />
      </div>
      <NetworkLegend nodes={nodes} className="mt-4" />
    </Panel>
  )
}
