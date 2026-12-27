'use client'

import { useAuth } from '@clerk/nextjs'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import useSWR from 'swr'
import { ArrowRight, CheckCircle2, Coffee, Flame, Pause, Play, RotateCcw, Sparkles, Timer, Zap } from 'lucide-react'
import { useMissionState } from '@/components/providers/mission-provider'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Panel, PanelHeading } from '@/components/ui/panel'
import { Progress } from '@/components/ui/progress'
import { ApiError, apiGet } from '@/lib/api-client'
import type { FocusSummary } from '@/lib/focus/store'
import { useRuns } from '@/lib/hooks/use-mission-run'
import { cn } from '@/lib/utils'

interface FocusApiResponse {
  ok: true
  sprintId?: string
  summary: FocusSummary
}

const PRESET_DURATIONS = [
  { label: '5m start', minutes: 5 },
  { label: '25m sprint', minutes: 25 },
  { label: '50m deep', minutes: 50 },
] as const

const PRIORITY_RANK = { critical: 0, high: 1, medium: 2, low: 3 } as const

function formatTimer(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60)
  const secs = totalSeconds % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

/** Anti-procrastination focus sprint timer synced privately to Neon Postgres with stuck-task rescue. */
export function FocusSprintCard({
  initialGoal = '',
  initialTaskId = null,
  showRecent = false,
}: {
  initialGoal?: string
  initialTaskId?: string | null
  showRecent?: boolean
}) {
  const router = useRouter()
  const { userId, isLoaded } = useAuth()
  const tasks = useMissionState((state) => state.tasks)
  const { runs } = useRuns()

  const [goal, setGoal] = useState(initialGoal)
  const [linkedTaskId, setLinkedTaskId] = useState<string | null>(initialTaskId)
  const [linkedMissionId, setLinkedMissionId] = useState<string | null>(null)
  const [durationMin, setDurationMin] = useState<number>(25)
  const [secondsLeft, setSecondsLeft] = useState<number>(25 * 60)
  const [running, setRunning] = useState(false)
  const [finished, setFinished] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveNote, setSaveNote] = useState<string | null>(null)
  const [lastSprintId, setLastSprintId] = useState<string | null>(null)
  const [resultNote, setResultNote] = useState('')
  const [savingNote, setSavingNote] = useState(false)
  const [noteSaved, setNoteSaved] = useState(false)
  const goalRef = useRef(goal)
  const taskIdRef = useRef(linkedTaskId)
  const missionIdRef = useRef(linkedMissionId)

  useEffect(() => {
    goalRef.current = goal
  }, [goal])

  useEffect(() => {
    taskIdRef.current = linkedTaskId
  }, [linkedTaskId])

  useEffect(() => {
    missionIdRef.current = linkedMissionId
  }, [linkedMissionId])

  useEffect(() => {
    if (initialGoal) setGoal(initialGoal)
    if (initialTaskId !== undefined) setLinkedTaskId(initialTaskId)
  }, [initialGoal, initialTaskId])

  const focusKey = isLoaded && userId ? (['/api/focus', userId] as const) : null
  const { data: focusData, mutate: mutateFocus } = useSWR<FocusApiResponse>(
    focusKey,
    ([url]: readonly [string, string]) => apiGet<FocusApiResponse>(url),
    {
      revalidateOnFocus: true,
      shouldRetryOnError: (err) => !(err instanceof ApiError) || (err.status !== 401 && err.status !== 403),
    },
  )

  const summary: FocusSummary = focusData?.summary ?? {
    todayCount: 0,
    todayMinutes: 0,
    totalCount: 0,
    totalMinutes: 0,
    streakDays: 0,
    recent: [],
  }

  const pendingTasks = useMemo(
    () =>
      tasks
        .filter((task) => task.status === 'pending' || task.status === 'failed')
        .sort((a, b) => {
          const prioDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]
          if (prioDiff !== 0) return prioDiff
          return new Date(a.due).getTime() - new Date(b.due).getTime()
        })
        .slice(0, 4),
    [tasks],
  )

  const recentMissions = useMemo(
    () => runs.filter((run) => run.title || run.prompt).slice(0, 6),
    [runs],
  )

  const persistCompletion = useCallback(
    async (minutes: number) => {
      setSaving(true)
      setSaveNote(null)
      setNoteSaved(false)
      try {
        const res = await fetch('/api/focus', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            goal: goalRef.current.trim() || 'Focus sprint',
            durationMinutes: minutes,
            taskId: taskIdRef.current,
            missionId: missionIdRef.current,
          }),
        })
        const payload = (await res.json().catch(() => null)) as FocusApiResponse | { message?: string } | null
        if (!res.ok || !payload || !('summary' in payload)) {
          throw new Error(payload && 'message' in payload ? payload.message : 'Could not save sprint.')
        }
        if (payload.sprintId) setLastSprintId(payload.sprintId)
        await mutateFocus(payload, { revalidate: false })
        setSaveNote('Saved to your private focus history.')
      } catch {
        setSaveNote('Sprint finished (history will sync when online).')
      } finally {
        setSaving(false)
      }
    },
    [mutateFocus],
  )

  async function saveResultNote() {
    const note = resultNote.trim()
    if (!lastSprintId || !note) return
    setSavingNote(true)
    try {
      const res = await fetch('/api/focus', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sprintId: lastSprintId, resultNote: note }),
      })
      const payload = (await res.json().catch(() => null)) as FocusApiResponse | null
      if (res.ok && payload && 'summary' in payload) {
        await mutateFocus(payload, { revalidate: false })
        setNoteSaved(true)
      }
    } finally {
      setSavingNote(false)
    }
  }

  useEffect(() => {
    if (!running) return
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer)
          setRunning(false)
          setFinished(true)
          void persistCompletion(durationMin)
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => window.clearInterval(timer)
  }, [running, durationMin, persistCompletion])

  function selectDuration(minutes: number) {
    setRunning(false)
    setFinished(false)
    setSaveNote(null)
    setDurationMin(minutes)
    setSecondsLeft(minutes * 60)
  }

  function handleReset() {
    setRunning(false)
    setFinished(false)
    setSaveNote(null)
    setSecondsLeft(durationMin * 60)
  }

  function rescueTask(taskTitle: string, taskId: string, startFiveMin = false) {
    setGoal(taskTitle)
    setLinkedTaskId(taskId)
    setSaveNote(null)
    setFinished(false)
    if (startFiveMin) {
      setDurationMin(5)
      setSecondsLeft(5 * 60)
      setRunning(true)
    }
  }

  function pickEasiestWin() {
    if (pendingTasks.length === 0) {
      const prompt =
        'I feel overwhelmed and procrastinating right now. Give me one tiny 5-minute win I can do immediately to build momentum today, plus a calm encouraging line.'
      router.push(`/chat?prompt=${encodeURIComponent(prompt)}`)
      return
    }
    const chosen = pendingTasks[0]
    rescueTask(chosen.title, chosen.id, true)
  }

  function breakDownWithSarvam() {
    const target = goal.trim() || pendingTasks[0]?.title || 'the task I keep putting off'
    const prompt = `I am procrastinating on: "${target}". Give me exactly 3 tiny, zero-friction steps I can finish in the next 5 minutes to build momentum right now, plus one motivating line.`
    router.push(`/chat?prompt=${encodeURIComponent(prompt)}`)
  }

  function launchAsMission() {
    const target = goal.trim()
    if (target.length < 4) return
    const prompt = `Help me stop procrastinating and actually finish: ${target}. Build a concise action checklist and a practical starter deliverable I can use immediately.`
    router.push(`/workspace?prompt=${encodeURIComponent(prompt)}&lang=auto`)
  }

  const totalSeconds = durationMin * 60
  const elapsedPct = totalSeconds > 0 ? Math.round(((totalSeconds - secondsLeft) / totalSeconds) * 100) : 0

  return (
    <Panel className="relative overflow-hidden p-5 sm:p-6 animate-rise">
      <PanelHeading
        eyebrow="Stop procrastinating"
        title="Action Focus Sprint"
        description="Defeat blank-page paralysis: pick an avoided task, break it into 3 tiny steps with Sarvam AI, or let MissionZero draft the starter deliverable while you focus."
        action={
          <div className="flex items-center gap-2">
            {summary.streakDays > 0 ? (
              <Badge tone="warning" dot>
                {summary.streakDays}d streak
              </Badge>
            ) : null}
            <Badge tone={running ? 'positive' : finished ? 'accent' : 'neutral'} dot pulse={running}>
              {running ? 'Focusing' : finished ? 'Sprint done' : summary.todayCount > 0 ? `${summary.todayCount} today` : 'Ready'}
            </Badge>
          </div>
        }
      />

      <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)]">
        <div className="space-y-3.5">
          <div>
            <label htmlFor="focus-goal-input" className="sr-only">
              Task you want to finish
            </label>
            <input
              id="focus-goal-input"
              type="text"
              value={goal}
              onChange={(event) => {
                setGoal(event.target.value)
                if (linkedTaskId) setLinkedTaskId(null)
              }}
              maxLength={180}
              placeholder="What have you been putting off? (e.g. Revise Chapter 4, finish pitch deck)"
              className="h-10 w-full rounded-lg border border-white/12 bg-[#09090c] px-3.5 text-sm text-white placeholder:text-zinc-500 transition-colors outline-none focus:border-white/30"
            />
          </div>

          {recentMissions.length > 0 ? (
            <div className="space-y-1.5">
              <label htmlFor="focus-mission-select" className="font-mono text-[9.5px] tracking-[0.12em] text-zinc-500 uppercase">
                Link a mission (optional)
              </label>
              <select
                id="focus-mission-select"
                value={linkedMissionId ?? ''}
                onChange={(event) => {
                  const id = event.target.value || null
                  setLinkedMissionId(id)
                  const selectedMission = recentMissions.find((item) => item.id === id)
                  if (selectedMission && !goal.trim()) {
                    setGoal((selectedMission.title || selectedMission.prompt).slice(0, 120))
                  }
                }}
                className="h-9 w-full rounded-lg border border-white/10 bg-[#09090c] px-3 text-xs text-zinc-200 outline-none focus:border-white/30"
              >
                <option value="">No linked mission</option>
                {recentMissions.map((item) => (
                  <option key={item.id} value={item.id}>
                    {(item.title || item.prompt).slice(0, 72)} ({item.status})
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          {pendingTasks.length > 0 ? (
            <div className="space-y-1.5">
              <span className="font-mono text-[9.5px] tracking-[0.12em] text-zinc-500 uppercase">
                Rescue a pending task
              </span>
              <div className="flex flex-wrap gap-1.5">
                {pendingTasks.map((task) => {
                  const selected = linkedTaskId === task.id
                  return (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => rescueTask(task.title, task.id, false)}
                      className={cn(
                        'max-w-[230px] cursor-pointer truncate rounded-md border px-2.5 py-1 text-xs transition-colors',
                        selected
                          ? 'border-positive/50 bg-positive/12 text-positive'
                          : 'border-white/10 bg-[#141418] text-zinc-300 hover:border-white/25 hover:text-white',
                      )}
                      title={task.title}
                    >
                      {task.title}
                    </button>
                  )
                })}
              </div>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-1.5">
            {PRESET_DURATIONS.map((preset) => {
              const active = durationMin === preset.minutes
              return (
                <button
                  key={preset.minutes}
                  type="button"
                  onClick={() => selectDuration(preset.minutes)}
                  className={cn(
                    'cursor-pointer rounded-md border px-2.5 py-1 font-mono text-[10px] font-medium tracking-[0.08em] uppercase transition-colors',
                    active
                      ? 'border-white bg-white text-zinc-950'
                      : 'border-white/10 bg-[#141418] text-zinc-400 hover:border-white/25 hover:text-white',
                  )}
                >
                  {preset.label}
                </button>
              )
            })}
            <span className="ml-auto inline-flex items-center gap-1.5 font-mono text-[10px] tracking-[0.08em] text-zinc-400 uppercase">
              <Flame className="size-3 text-positive" aria-hidden="true" />
              {summary.todayMinutes}m today · {summary.totalMinutes}m total
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <Button size="sm" onClick={breakDownWithSarvam}>
              <Sparkles />
              Break down in Chat
            </Button>
            <Button
              variant="glass"
              size="sm"
              onClick={launchAsMission}
              disabled={goal.trim().length < 4}
              title="Launch an autonomous mission in AI Workspace to create a starter deliverable"
            >
              Execute as mission
              <ArrowRight />
            </Button>
            <Button variant="ghost" size="sm" onClick={pickEasiestWin} className="text-zinc-300 hover:text-white">
              <Zap className="text-positive" />
              Pick easiest win
            </Button>
          </div>

          {finished ? (
            <div className="space-y-2.5 rounded-xl border border-positive/30 bg-positive/8 p-3.5">
              <div className="flex items-start gap-2">
                <Coffee className="mt-0.5 size-4 shrink-0 text-positive" aria-hidden="true" />
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs font-semibold text-white">Sprint complete — take a 5-minute break.</p>
                  <p className="text-[11px] leading-relaxed text-zinc-300">
                    Hydrate and stretch before your next block. Linked tasks are never marked complete automatically — update them in Task Centre when truly done.
                  </p>
                </div>
              </div>
              {lastSprintId ? (
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={resultNote}
                    onChange={(event) => {
                      setResultNote(event.target.value)
                      setNoteSaved(false)
                    }}
                    maxLength={240}
                    placeholder="Record what you accomplished (optional)…"
                    className="h-8 min-w-[200px] flex-1 rounded-lg border border-white/12 bg-[#09090c] px-2.5 text-xs text-white placeholder:text-zinc-500 outline-none focus:border-white/30"
                  />
                  <Button
                    size="sm"
                    variant="glass"
                    disabled={savingNote || !resultNote.trim() || noteSaved}
                    onClick={() => void saveResultNote()}
                  >
                    {noteSaved ? 'Note saved' : savingNote ? 'Saving…' : 'Save note'}
                  </Button>
                </div>
              ) : null}
            </div>
          ) : null}

          {saveNote ? (
            <p className="flex items-center gap-1.5 text-xs text-positive">
              <CheckCircle2 className="size-3.5" aria-hidden="true" />
              {saveNote}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#09090c] p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] tracking-[0.12em] text-zinc-400 uppercase">
              <Timer className="size-3.5 text-positive" aria-hidden="true" />
              Focus timer
            </span>
            <span className="nums font-mono text-[10px] text-zinc-500">{elapsedPct}%</span>
          </div>

          <p className="nums text-center font-mono text-[2.35rem] leading-none font-semibold tracking-tight text-white">
            {formatTimer(secondsLeft)}
          </p>

          <Progress value={elapsedPct} tone={running ? 'positive' : 'primary'} label="Focus sprint progress" />

          <div className="flex items-center gap-2">
            <Button
              variant={running ? 'glass' : 'primary'}
              size="sm"
              className="flex-1"
              disabled={saving}
              onClick={() => {
                if (finished) {
                  setFinished(false)
                  setSaveNote(null)
                  setSecondsLeft(durationMin * 60)
                }
                setRunning((prev) => !prev)
              }}
            >
              {running ? <Pause /> : <Play />}
              {running ? 'Pause' : finished ? 'Restart' : 'Start sprint'}
            </Button>
            <Button variant="ghost" size="icon-sm" onClick={handleReset} aria-label="Reset focus timer">
              <RotateCcw />
            </Button>
          </div>
        </div>
      </div>

      {showRecent && summary.recent.length > 0 ? (
        <div className="mt-5 border-t border-white/[0.075] pt-4">
          <p className="mb-2.5 font-mono text-[10px] tracking-[0.12em] text-zinc-500 uppercase">
            Recent completed sprints (saved in Neon Postgres)
          </p>
          <ul className="grid gap-2 sm:grid-cols-2">
            {summary.recent.map((sprint) => (
              <li
                key={sprint.id}
                className="flex items-start justify-between gap-3 rounded-lg border border-white/[0.07] bg-[#09090c] px-3 py-2"
              >
                <span className="min-w-0 flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-positive" aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="block truncate text-xs text-zinc-200">{sprint.goal}</span>
                    {sprint.resultNote ? (
                      <span className="mt-0.5 block truncate text-[11px] text-zinc-500">{sprint.resultNote}</span>
                    ) : null}
                  </span>
                </span>
                <span className="nums shrink-0 font-mono text-[10px] text-zinc-500">{sprint.durationMinutes}m</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </Panel>
  )
}
