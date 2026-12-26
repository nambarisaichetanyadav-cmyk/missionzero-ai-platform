import type { MissionRunSummary } from '@/lib/agents/types'
import type { Task, TrendPoint } from '@/lib/types'

/** Builds a real 14-day trend purely from the signed-in user's saved runs and tasks. */
export function buildRealCompletionTrend(runs: MissionRunSummary[], tasks: Task[], days = 14): TrendPoint[] {
  const formatter = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
  const buckets = new Map<string, TrendPoint>()
  const now = new Date()
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())

  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const d = new Date(todayUtc - offset * 86_400_000)
    const key = d.toISOString().slice(0, 10)
    buckets.set(key, { day: formatter.format(d), completed: 0, planned: 0 })
  }

  for (const run of runs) {
    const dayKey = (run.createdAt || '').slice(0, 10)
    const bucket = buckets.get(dayKey)
    if (!bucket) continue
    bucket.planned += 1
    if (run.status === 'completed') bucket.completed += 1
  }

  for (const task of tasks) {
    const dayKey = (task.createdAt || '').slice(0, 10)
    const bucket = buckets.get(dayKey)
    if (!bucket) continue
    bucket.planned += 1
    if (task.status === 'completed') bucket.completed += 1
  }

  return Array.from(buckets.values())
}

/** Computes real workspace totals from the signed-in user's runs and tasks. */
export function computeRealTotals(runs: MissionRunSummary[], tasks: Task[]) {
  const completedRuns = runs.filter((run) => run.status === 'completed')
  const failedRuns = runs.filter((run) => run.status === 'failed')
  const completedTasks = tasks.filter((task) => task.status === 'completed')
  const failedTasks = tasks.filter((task) => task.status === 'failed')
  const totalFinished = completedRuns.length + completedTasks.length
  const totalTerminal = totalFinished + failedRuns.length + failedTasks.length
  const successRate = totalTerminal > 0 ? Math.round((totalFinished / totalTerminal) * 100) : 0

  const durations = completedRuns
    .map((run) => run.durationMs)
    .filter((ms): ms is number => typeof ms === 'number' && ms > 0)
  const avgDurationSec =
    durations.length > 0 ? Math.round(durations.reduce((sum, ms) => sum + ms, 0) / durations.length / 1000) : 0

  return {
    completedRuns: completedRuns.length,
    failedRuns: failedRuns.length,
    completedTasks: completedTasks.length,
    totalFinished,
    totalTerminal,
    successRate,
    avgDurationSec,
  }
}
