'use client'

import { useAuth } from '@clerk/nextjs'
import useSWR from 'swr'
import { ApiError, apiGet } from '@/lib/api-client'
import { isTerminalStage, type MissionRunRecord, type MissionRunSummary } from '@/lib/agents/types'

interface RunResponse {
  ok: true
  run: MissionRunRecord
}

interface RunsResponse {
  ok: true
  runs: MissionRunSummary[]
}

/**
 * Polls one persisted run until it reaches a terminal stage. Once completed or
 * failed, polling stops and the final record stays cached per Clerk userId.
 */
export function useMissionRun(runId: string | null) {
  const { userId, isLoaded } = useAuth()
  const { data, error, isLoading, mutate } = useSWR<RunResponse>(
    isLoaded && userId && runId ? [`/api/missions/${runId}`, userId] : null,
    ([url]: [string, string]) => apiGet<RunResponse>(url),
    {
      refreshInterval: (latest) => {
        const status = latest?.run?.status
        return status && isTerminalStage(status) ? 0 : 1000
      },
      refreshWhenHidden: false,
      revalidateOnFocus: false,
      dedupingInterval: 400,
      errorRetryInterval: 2000,
      shouldRetryOnError: (err) =>
        !(err instanceof ApiError) ||
        (err.status !== 404 && err.status !== 400 && err.status !== 401 && err.status !== 403),
    },
  )
  return {
    run: data?.run ?? null,
    error: (error as Error | null) ?? null,
    isLoading,
    refresh: mutate,
  }
}

/** Lists saved runs for the signed-in user; refreshes while any run is still active. */
export function useRuns() {
  const { userId, isLoaded } = useAuth()
  const { data, error, isLoading, mutate } = useSWR<RunsResponse>(
    isLoaded && userId ? ['/api/missions', userId] : null,
    ([url]: [string, string]) => apiGet<RunsResponse>(url),
    {
      refreshInterval: (latest) => (latest?.runs.some((run) => !isTerminalStage(run.status)) ? 2500 : 0),
      refreshWhenHidden: false,
      revalidateOnFocus: false,
      dedupingInterval: 15_000,
      errorRetryInterval: 4000,
      shouldRetryOnError: (err) => !(err instanceof ApiError) || (err.status !== 401 && err.status !== 403),
    },
  )
  const runs = data?.runs ?? []
  return {
    runs,
    activeCount: runs.filter((run) => !isTerminalStage(run.status)).length,
    error: (error as Error | null) ?? null,
    isLoading,
    refresh: mutate,
  }
}
