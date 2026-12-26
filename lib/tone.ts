import type { ApprovalStatus, MissionStatus, Priority, TaskStatus, Tone } from '@/lib/types'

export const toneText: Record<Tone, string> = {
  primary: 'text-primary',
  accent: 'text-accent',
  positive: 'text-positive',
  warning: 'text-warning',
  danger: 'text-destructive',
  neutral: 'text-muted-foreground',
}

export const toneSoft: Record<Tone, string> = {
  primary: 'border-primary/30 bg-primary/12 text-primary',
  accent: 'border-accent/30 bg-accent/12 text-accent',
  positive: 'border-positive/30 bg-positive/12 text-positive',
  warning: 'border-warning/30 bg-warning/12 text-warning',
  danger: 'border-destructive/35 bg-destructive/12 text-destructive',
  neutral: 'border-border bg-elevated/70 text-muted-foreground',
}

export const toneDot: Record<Tone, string> = {
  primary: 'bg-primary',
  accent: 'bg-accent',
  positive: 'bg-positive',
  warning: 'bg-warning',
  danger: 'bg-destructive',
  neutral: 'bg-muted-foreground',
}

export const toneBar: Record<Tone, string> = {
  primary: 'bg-linear-to-r from-primary to-accent',
  accent: 'bg-linear-to-r from-accent/80 to-accent',
  positive: 'bg-positive',
  warning: 'bg-warning',
  danger: 'bg-destructive',
  neutral: 'bg-muted-foreground',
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
