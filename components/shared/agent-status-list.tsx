'use client'

import Link from 'next/link'
import { ArrowUpRight } from 'lucide-react'
import { useMission } from '@/components/providers/mission-provider'
import { AgentGlyph } from '@/components/shared/brand'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { agents } from '@/lib/demo-data'
import { getAgentExecution } from '@/lib/selectors'
import type { Tone } from '@/lib/types'

const STATE_META: Record<'executing' | 'queued' | 'idle', { label: string; tone: Tone; pulse: boolean }> = {
  executing: { label: 'Executing', tone: 'primary', pulse: true },
  queued: { label: 'Queued', tone: 'accent', pulse: false },
  idle: { label: 'Idle', tone: 'neutral', pulse: false },
}

export function AgentStatusList() {
  const { tasks, mission } = useMission()

  return (
    <ul className="mt-4 divide-y divide-border/70">
      {agents.map((agent) => {
        const execution = getAgentExecution(agent.id, tasks, mission)
        const meta = STATE_META[execution.state]
        return (
          <li key={agent.id} className="py-3.5 first:pt-1 last:pb-0">
            <div className="flex items-center gap-3">
              <AgentGlyph agentId={agent.id} size="md" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-medium">{agent.name}</p>
                  <Badge tone={meta.tone} dot pulse={meta.pulse}>
                    {meta.label}
                  </Badge>
                </div>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                  {execution.state === 'executing' && execution.currentTitle
                    ? execution.currentTitle
                    : execution.state === 'queued'
                      ? `${execution.pendingCount} ${execution.pendingCount === 1 ? 'task' : 'tasks'} waiting`
                      : `Available · ${agent.role}`}
                </p>
              </div>
              <Link
                href="/agents"
                aria-label={`Open ${agent.name} in the Agent Centre`}
                className="inline-flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-elevated hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <ArrowUpRight className="size-3.5" />
              </Link>
            </div>
            {execution.state === 'executing' ? (
              <div className="mt-2.5 flex items-center gap-2.5 pl-12">
                <Progress value={execution.progress} tone="primary" label={`${agent.name} progress`} className="h-1" />
                <span className="nums w-8 shrink-0 text-right font-mono text-[10px] text-muted-foreground">
                  {execution.progress}%
                </span>
              </div>
            ) : null}
          </li>
        )
      })}
    </ul>
  )
}
