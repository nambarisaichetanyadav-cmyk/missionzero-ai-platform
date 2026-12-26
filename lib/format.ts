const DAY_MS = 86_400_000

export function uid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function daysFromNow(days: number, hour = 18): string {
  const date = new Date(Date.now() + days * DAY_MS)
  date.setUTCHours(hour, 0, 0, 0)
  return date.toISOString()
}

export function minutesAgo(minutes: number): string {
  return new Date(Date.now() - minutes * 60_000).toISOString()
}

function utcFormatter(options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...options })
}

const dayShort = utcFormatter({ day: 'numeric', month: 'short' })
const timeShort = utcFormatter({ hour: '2-digit', minute: '2-digit' })
const weekdayShort = utcFormatter({ weekday: 'short' })

export function formatDate(iso: string): string {
  return dayShort.format(new Date(iso))
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso)
  return `${dayShort.format(date)} · ${timeShort.format(date)}`
}

export function formatTime(iso: string): string {
  return timeShort.format(new Date(iso))
}

export function formatWeekday(iso: string): string {
  return weekdayShort.format(new Date(iso))
}

export function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const minutes = Math.round(diff / 60_000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.round(hours / 24)
  if (days === 1) return 'yesterday'
  if (days < 14) return `${days}d ago`
  return formatDate(iso)
}

export function formatDue(iso: string): { label: string; overdue: boolean; urgent: boolean } {
  const due = new Date(iso)
  const now = new Date()
  const startOfToday = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  const dueDay = Date.UTC(due.getUTCFullYear(), due.getUTCMonth(), due.getUTCDate())
  const days = Math.round((dueDay - startOfToday) / DAY_MS)

  if (days < 0) return { label: `Overdue ${Math.abs(days)}d`, overdue: true, urgent: true }
  if (days === 0) return { label: 'Due today', overdue: false, urgent: true }
  if (days === 1) return { label: 'Due tomorrow', overdue: false, urgent: true }
  return { label: `Due ${formatDate(iso)}`, overdue: false, urgent: days <= 3 }
}

export function formatClock(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

export function formatHours(minutes: number): string {
  const hours = minutes / 60
  return hours >= 10 ? `${Math.round(hours)}h` : `${hours.toFixed(1)}h`
}

export function formatSize(kb: number): string {
  return kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${Math.round(kb)} KB`
}

export function titleCase(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1)
}

function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  anchor.rel = 'noopener'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export type DownloadOutcome = 'saved' | 'opened-tab' | 'failed'

/**
 * Saves a file served by the app. The bytes are fetched into memory first so
 * the save does not depend on how the host treats download navigations (the
 * embedded v0 preview fails those with "File wasn't available on site").
 * If the fetch fails, the URL is opened in a new tab instead.
 */
export async function downloadFromUrl(url: string, fileName: string): Promise<DownloadOutcome> {
  try {
    const response = await fetch(url, { credentials: 'same-origin' })
    if (!response.ok) throw new Error(`Download failed with status ${response.status}`)
    saveBlob(await response.blob(), fileName)
    return 'saved'
  } catch {
    const popup = window.open(url, '_blank')
    if (!popup) return 'failed'
    try {
      popup.opener = null
    } catch {
      // Cross-origin popups can refuse opener changes; the tab still works.
    }
    return 'opened-tab'
  }
}

export function downloadTextFile(file: { name: string; format: string; content: string }) {
  const base = file.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  saveBlob(new Blob([file.content], { type: 'text/plain;charset=utf-8' }), `${base || 'missionzero-file'}.${file.format}`)
}
