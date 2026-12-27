'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, Flame, Pause, Play, RotateCcw, Sparkles, Timer } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Panel, PanelHeading } from '@/components/ui/panel'
import { Progress } from '@/components/ui/progress'
import { cn } from '@/lib/utils'

const PRESET_DURATIONS = [
  { label: '5m start', minutes: 5 },
  { label: '25m sprint', minutes: 25 },
  { label: '50m deep', minutes: 50 },
] as const

const STORAGE_KEY = 'missionzero_focus_sprint_v1'

interface StoredFocus {
  date: string
  completedCount: number
  completedMinutes: number
}

function todayKey(): string {
  return new Date().toISOString().slice(0, 10)
}

function readStoredFocus(): StoredFocus {
  const today = todayKey()
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return { date: today, completedCount: 0, completedMinutes: 0 }
    const parsed = JSON.parse(raw) as Partial<StoredFocus>
    if (parsed.date !== today) return { date: today, completedCount: 0, completedMinutes: 0 }
    return {
      date: today,
      completedCount: typeof parsed.completedCount === 'number' ? parsed.completedCount : 0,
      completedMinutes: typeof parsed.completedMinutes === 'number' ? parsed.completedMinutes : 0,
    }
  } catch {
    return { date: today, completedCount: 0, completedMinutes: 0 }
  }
}

function formatTimer(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60)
  const secs = totalSeconds % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

/** Anti-procrastination focus sprint timer with one-click Sarvam AI task breakdown. */
export function FocusSprintCard() {
  const router = useRouter()
  const [goal, setGoal] = useState('')
  const [durationMin, setDurationMin] = useState<number>(25)
  const [secondsLeft, setSecondsLeft] = useState<number>(25 * 60)
  const [running, setRunning] = useState(false)
  const [finished, setFinished] = useState(false)
  const [stats, setStats] = useState<StoredFocus>({ date: '', completedCount: 0, completedMinutes: 0 })

  useEffect(() => {
    setStats(readStoredFocus())
  }, [])

  useEffect(() => {
    if (!running) return
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer)
          setRunning(false)
          setFinished(true)
          setStats((current) => {
            const next: StoredFocus = {
              date: todayKey(),
              completedCount: current.completedCount + 1,
              completedMinutes: current.completedMinutes + durationMin,
            }
            try {
              window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
            } catch {
              // Ignore storage quota issues.
            }
            return next
          })
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => window.clearInterval(timer)
  }, [running, durationMin])

  function selectDuration(minutes: number) {
    setRunning(false)
    setFinished(false)
    setDurationMin(minutes)
    setSecondsLeft(minutes * 60)
  }

  function handleReset() {
    setRunning(false)
    setFinished(false)
    setSecondsLeft(durationMin * 60)
  }

  function breakDownWithSarvam() {
    const target = goal.trim() || 'the task I keep putting off'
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
        description="Pick one thing you've been putting off, break it into 3 tiny steps with Sarvam AI, and start a timer right now."
        action={
          <Badge tone={running ? 'positive' : finished ? 'accent' : 'neutral'} dot pulse={running}>
            {running ? 'Focusing' : finished ? 'Sprint done' : stats.completedCount > 0 ? `${stats.completedCount} today` : 'Ready'}
          </Badge>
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
              onChange={(event) => setGoal(event.target.value)}
              maxLength={180}
              placeholder="What have you been putting off? (e.g. Revise Chapter 4, finish pitch deck)"
              className="h-10 w-full rounded-lg border border-white/12 bg-[#09090c] px-3.5 text-sm text-white placeholder:text-zinc-500 transition-colors outline-none focus:border-white/30"
            />
          </div>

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
            <span className="ml-auto inline-flex items-center gap-1.5 font-mono text-[10px] tracking-[0.08em] text-zinc-500 uppercase">
              <Flame className="size-3 text-positive" aria-hidden="true" />
              {stats.completedMinutes}m focused today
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
          </div>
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
              onClick={() => {
                if (finished) {
                  setFinished(false)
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
    </Panel>
  )
}
