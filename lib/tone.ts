import type { ApprovalStatus, MissionStatus, Priority, TaskStatus, Tone } from '@/lib/types'

export const toneText: Record<Tone, string> = {
  primary: 'text-foreground',
  accent: 'text-accent',
  positive: 'text-positive',
  warning: 'text-warning',
  danger: 'text-destructive',
  neutral: 'text-muted-foreground',
}

export const toneSoft: Record<Tone, string> = {
  primary: 'border-white/15 bg-white/[0.07] text-foreground',
  accent: 'border-accent/25 bg-accent/[0.09] text-accent',
  positive: 'border-positive/25 bg-positive/[0.09] text-positive',
  warning: 'border-warning/25 bg-warning/[0.09] text-warning',
  danger: 'border-destructive/30 bg-destructive/[0.1] text-destructive',
  neutral: 'border-white/10 bg-white/[0.04] text-muted-foreground',
}

export const toneDot: Record<Tone, string> = {
  primary: 'bg-foreground',
  accent: 'bg-accent',
  positive: 'bg-positive',
  warning: 'bg-warning',
  danger: 'bg-destructive',
  neutral: 'bg-zinc-500',
}

export const toneBar: Record<Tone, string> = {
  primary: 'bg-zinc-100',
  accent: 'bg-accent',
  positive: 'bg-positive',
  warning: 'bg-warning',
  danger: 'bg-destructive',
  neutral: 'bg-zinc-500',
}

export const priorityTone: Record<Priority, Tone> = {
  low: 'neutral',
  medium: 'accent',
  high: 'warning',
  critical: 'danger',
}

export const taskStatusTone: Record<TaskStatus, Tone> = {
  pending: 'neutral',
  executing: 'primary',
  completed: 'positive',
  failed: 'danger',
}

export const approvalStatusTone: Record<ApprovalStatus, Tone> = {
  pending: 'warning',
  approved: 'positive',
  rejected: 'danger',
}

export const missionStatusTone: Record<MissionStatus, Tone> = {
  running: 'primary',
  paused: 'warning',
  completed: 'positive',
  cancelled: 'danger',
}
