'use client'

import { useAuth } from '@clerk/nextjs'
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import useSWR, { preload, useSWRConfig } from 'swr'
import {
  ArrowUp,
  ArrowUpRight,
  Check,
  CircleAlert,
  Copy,
  ExternalLink,
  FilePlus2,
  Globe,
  ListPlus,
  LoaderCircle,
  MessageSquarePlus,
  MessageSquareText,
  Mic,
  PanelLeft,
  Presentation,
  Rocket,
  RotateCw,
  Sparkles,
  Square,
  Target,
  Trash2,
  Volume2,
  Workflow,
} from 'lucide-react'
import { ChatMarkdown } from '@/components/chat/chat-markdown'
import { BrandMark } from '@/components/shared/brand'
import { TimeAgo } from '@/components/shared/time-ago'
import { PageHeader } from '@/components/shell/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Notice, Panel } from '@/components/ui/panel'
import { ApiError, apiGet } from '@/lib/api-client'
import type { ChatMessageDTO, ChatThreadDetail, ChatThreadSummary } from '@/lib/chat/store'
import { fetchIntegrationStatus } from '@/lib/integrations/status-client'
import type { IntegrationStatus } from '@/lib/integrations/types'
import { safeHttpUrl } from '@/lib/security/url'
import { cn } from '@/lib/utils'

interface ThreadsResponse {
  ok: true
  threads: ChatThreadSummary[]
}

interface ThreadResponse {
  ok: true
  thread: ChatThreadDetail
}

interface ChatWebSource {
  title: string
  url: string
  domain: string | null
  publishedDate: string | null
}

type WebSearchMode = 'auto' | 'on' | 'off'
type ProviderMode = 'sarvam' | 'gemini' | 'duet'

const PROVIDER_OPTIONS: { id: ProviderMode; label: string; hint: string }[] = [
  { id: 'sarvam', label: 'Sarvam', hint: 'sarvam-105b · multilingual & Indian languages' },
  { id: 'gemini', label: 'Gemini', hint: 'Google Gemini · fast reasoning & coding' },
  { id: 'duet', label: 'Duet', hint: 'Gemini drafts · Sarvam reviews & polishes' },
]

const VOICE_SPEAKERS = [
  { id: 'shubh', label: 'Shubh' },
  { id: 'priya', label: 'Priya' },
  { id: 'kavya', label: 'Kavya' },
  { id: 'aditya', label: 'Aditya' },
  { id: 'shreya', label: 'Shreya' },
  { id: 'rohan', label: 'Rohan' },
  { id: 'kavitha', label: 'Kavitha' },
  { id: 'anand', label: 'Anand' },
] as const

function detectScriptBadge(text: string): string | null {
  if (/[\u0C00-\u0C7F]/.test(text)) return 'తెలుగు'
  if (/[\u0B80-\u0BFF]/.test(text)) return 'தமிழ்'
  if (/[\u0900-\u097F]/.test(text)) return 'हिन्दी'
  if (/[\u0980-\u09FF]/.test(text)) return 'বাংলা'
  if (/[\u0C80-\u0CFF]/.test(text)) return 'ಕನ್ನಡ'
  if (/[\u0D00-\u0D7F]/.test(text)) return 'മലയാളം'
  if (/[\u0A80-\u0AFF]/.test(text)) return 'ગુજરાતી'
  if (/[\u0A00-\u0A7F]/.test(text)) return 'ਪੰਜਾਬੀ'
  if (/[\u0B00-\u0B7F]/.test(text)) return 'ଓଡ଼ିଆ'
  return null
}

function formatLatency(ms?: number | null): string | null {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return null
  return ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(1)}s`
}

const STARTER_CARDS: { tag: string; prompt: string }[] = [
  { tag: 'Architecture', prompt: 'Explain how microservices communicate with simple examples.' },
  { tag: 'Live web', prompt: 'What is the latest GTA VI release date?' },
  { tag: 'Roadmap', prompt: 'Create a 7-day study roadmap for mastering SQL and Postgres.' },
  { tag: 'हिन्दी · Voice', prompt: 'हिंदी में बताइए कि AI एजेंट्स रोज़मर्रा के काम कैसे आसान बनाते हैं।' },
]

/** Converts any browser-recorded audio Blob into a clean 16 kHz mono 16-bit PCM WAV Blob for Sarvam STT. */
async function convertBlobToWav(blob: Blob): Promise<Blob> {
  const arrayBuffer = await blob.arrayBuffer()
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
  const ctx = new AudioCtx()
  try {
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0))
    const targetRate = 16000
    const mono = decoded.numberOfChannels === 1
      ? decoded.getChannelData(0)
      : (() => {
          const ch0 = decoded.getChannelData(0)
          const ch1 = decoded.getChannelData(1)
          const mixed = new Float32Array(decoded.length)
          for (let i = 0; i < decoded.length; i += 1) {
            mixed[i] = (ch0[i] + ch1[i]) * 0.5
          }
          return mixed
        })()

    const ratio = decoded.sampleRate / targetRate
    const maxSamples = targetRate * 29 // Stay strictly under Sarvam REST STT's 30-second limit.
    const outLength = Math.max(1, Math.min(maxSamples, Math.round(mono.length / ratio)))
    const pcm = new Int16Array(outLength)
    for (let i = 0; i < outLength; i += 1) {
      const idx = Math.min(mono.length - 1, Math.floor(i * ratio))
      const sample = Math.max(-1, Math.min(1, mono[idx]))
      pcm[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff
    }

    const wavBuffer = new ArrayBuffer(44 + pcm.length * 2)
    const view = new DataView(wavBuffer)
    const writeStr = (offset: number, str: string) => {
      for (let i = 0; i < str.length; i += 1) view.setUint8(offset + i, str.charCodeAt(i))
    }
    writeStr(0, 'RIFF')
    view.setUint32(4, 36 + pcm.length * 2, true)
    writeStr(8, 'WAVE')
    writeStr(12, 'fmt ')
    view.setUint32(16, 16, true) // PCM chunk size
    view.setUint16(20, 1, true) // PCM format
    view.setUint16(22, 1, true) // mono
    view.setUint32(24, targetRate, true)
    view.setUint32(28, targetRate * 2, true) // byte rate
    view.setUint16(32, 2, true) // block align
    view.setUint16(34, 16, true) // bits per sample
    writeStr(36, 'data')
    view.setUint32(40, pcm.length * 2, true)
    let offset = 44
    for (let i = 0; i < pcm.length; i += 1) {
      view.setInt16(offset, pcm[i], true)
      offset += 2
    }
    return new Blob([wavBuffer], { type: 'audio/wav' })
  } finally {
    await ctx.close().catch(() => {})
  }
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // Ignore clipboard failures in restricted environments.
    }
  }
  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-transparent px-2 py-0.5 font-mono text-[10px] tracking-[0.08em] text-muted-foreground uppercase transition-all hover:border-white/10 hover:bg-white/[0.06] hover:text-foreground"
      aria-label="Copy response"
    >
      {copied ? <Check className="size-3 text-positive" /> : <Copy className="size-3" />}
      {copied ? 'Copied' : 'Copy'}
    </button>
  )
}

function splitSpeechChunks(text: string, firstMax = 320, nextMax = 750): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim()
  if (cleaned.length <= firstMax) return cleaned ? [cleaned] : []
  const chunks: string[] = []
  let rest = cleaned
  let isFirst = true
  while (rest.length > 0 && chunks.length < 4) {
    const limit = isFirst ? firstMax : nextMax
    if (rest.length <= limit) {
      chunks.push(rest)
      break
    }
    const slice = rest.slice(0, limit)
    const sentenceEnd = Math.max(slice.lastIndexOf('. '), slice.lastIndexOf('! '), slice.lastIndexOf('? '), slice.lastIndexOf('। '))
    const cut = sentenceEnd > limit * 0.4 ? sentenceEnd + 1 : Math.max(slice.lastIndexOf(' '), Math.floor(limit * 0.8))
    chunks.push(rest.slice(0, cut).trim())
    rest = rest.slice(cut).trim()
    isFirst = false
  }
  return chunks.filter(Boolean)
}

const fetchChatThread = ([url]: readonly [string, string]) => apiGet<ThreadResponse>(url)

export function ChatView() {
  const { userId, isLoaded } = useAuth()
  const { mutate: globalMutate } = useSWRConfig()
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null)
  const [optimisticMessages, setOptimisticMessages] = useState<ChatMessageDTO[]>([])
  const [sourcesByMessageId, setSourcesByMessageId] = useState<Record<string, ChatWebSource[]>>({})
  const [webSearchMode, setWebSearchMode] = useState<WebSearchMode>('auto')
  const [providerMode, setProviderMode] = useState<ProviderMode>('sarvam')
  const [speaker, setSpeaker] = useState<string>('shubh')
  const [lastVoiceLang, setLastVoiceLang] = useState<string | null>(null)
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)

  // Sarvam Voice (STT recording)
  const [recording, setRecording] = useState(false)
  const [recordingSeconds, setRecordingSeconds] = useState(0)
  const [transcribing, setTranscribing] = useState(false)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const chunksRef = useRef<BlobPart[]>([])
  const recordTimerRef = useRef<number | null>(null)

  // Sarvam Voice (TTS playback + in-memory cache + chunked fast start)
  const [speakingId, setSpeakingId] = useState<string | null>(null)
  const [ttsLoadingId, setTtsLoadingId] = useState<string | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const audioCacheRef = useRef<Map<string, string[]>>(new Map())
  const playbackCancelRef = useRef(0)

  const router = useRouter()
  const endRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const prefilledPromptRef = useRef(false)
  const [taskActionState, setTaskActionState] = useState<Record<string, 'saving' | 'added' | string>>({})

  function compactText(text: string, maxLen: number): string {
    const cleaned = text.replace(/[#*`>_~]+/g, ' ').replace(/\s+/g, ' ').trim()
    return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen - 1).trim()}…` : cleaned
  }

  function contextGoal(messageIndex: number, assistantContent: string): string {
    for (let i = messageIndex - 1; i >= 0; i -= 1) {
      if (messages[i]?.role === 'user' && messages[i].content.trim()) {
        return compactText(messages[i].content, 110)
      }
    }
    return compactText(assistantContent, 110) || 'Follow up on AI Assistant plan'
  }

  async function addMessageAsTask(message: ChatMessageDTO, messageIndex: number) {
    setTaskActionState((prev) => ({ ...prev, [message.id]: 'saving' }))
    const rawTitle = contextGoal(messageIndex, message.content)
    const title = rawTitle.length >= 4 ? rawTitle.slice(0, 120) : `Action: ${rawTitle}`.slice(0, 120)
    const summary = compactText(message.content, 360) || 'Created from AI Assistant reply.'
    const due = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()

    try {
      const res = await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          summary,
          priority: 'medium',
          agentId: 'research',
          due,
        }),
      })
      const payload = (await res.json().catch(() => null)) as { ok?: boolean; message?: string } | null
      if (!res.ok || !payload?.ok) {
        throw new Error(payload?.message || `Could not save task (HTTP ${res.status}).`)
      }
      setTaskActionState((prev) => ({ ...prev, [message.id]: 'added' }))
      void globalMutate((key) => Array.isArray(key) && key[0] === '/api/tasks')
    } catch (error) {
      setTaskActionState((prev) => ({
        ...prev,
        [message.id]: error instanceof Error ? error.message : 'Could not add task.',
      }))
    }
  }

  useEffect(() => {
    if (prefilledPromptRef.current) return
    prefilledPromptRef.current = true
    const params = new URLSearchParams(window.location.search)
    const promptParam = params.get('prompt')?.trim()
    if (promptParam) {
      setInput(promptParam.slice(0, 4000))
      textareaRef.current?.focus()
    }
  }, [])

  const { data: statusData } = useSWR<IntegrationStatus>(
    isLoaded && userId ? '/api/system/status' : null,
    fetchIntegrationStatus,
    { revalidateOnFocus: false, dedupingInterval: 60_000 },
  )
  const sarvamReady = statusData ? statusData.providers.sarvamConfigured : null
  const geminiReady = statusData ? statusData.providers.geminiConfigured : null

  const threadsKey = isLoaded && userId ? (['/api/chat', userId] as const) : null
  const {
    data: threadsData,
    error: threadsError,
    isLoading: threadsLoading,
    mutate: mutateThreads,
  } = useSWR<ThreadsResponse>(threadsKey, ([url]: readonly [string, string]) => apiGet<ThreadsResponse>(url), {
    revalidateOnFocus: false,
    dedupingInterval: 15_000,
    shouldRetryOnError: (err) => !(err instanceof ApiError) || (err.status !== 401 && err.status !== 403),
  })

  const threadKey =
    isLoaded && userId && activeThreadId ? ([`/api/chat/${activeThreadId}`, userId] as const) : null
  const {
    data: threadData,
    error: threadError,
    isLoading: threadLoading,
    isValidating: threadValidating,
    mutate: mutateThread,
  } = useSWR<ThreadResponse>(threadKey, fetchChatThread, {
    revalidateOnFocus: false,
    revalidateIfStale: true,
    dedupingInterval: 10_000,
    shouldRetryOnError: (err) =>
      !(err instanceof ApiError) || (err.status !== 401 && err.status !== 403 && err.status !== 404),
  })

  function prefetchThread(id: string) {
    if (!userId) return
    void preload([`/api/chat/${id}`, userId] as const, fetchChatThread).catch(() => {})
  }

  const threads = threadsData?.threads ?? []
  const activeThreadLoaded = Boolean(activeThreadId && threadData?.thread?.id === activeThreadId)
  const activeThreadTitle =
    (activeThreadLoaded ? threadData?.thread?.title : null) ??
    threads.find((thread) => thread.id === activeThreadId)?.title ??
    'Saved chat'
  const savedMessages = activeThreadLoaded ? (threadData?.thread?.messages ?? []) : []
  const messages = optimisticMessages.length > 0 ? optimisticMessages : savedMessages
  const waitingForActiveThread = Boolean(
    activeThreadId && !activeThreadLoaded && !threadError && optimisticMessages.length === 0 && !sending,
  )

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length, sending, activeThreadId])

  useEffect(() => {
    return () => {
      if (recordTimerRef.current !== null) {
        window.clearInterval(recordTimerRef.current)
        recordTimerRef.current = null
      }
      if (audioRef.current) {
        audioRef.current.pause()
        audioRef.current = null
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop())
        streamRef.current = null
      }
    }
  }, [])

  function stopSpeaking() {
    playbackCancelRef.current += 1
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current = null
    }
    setSpeakingId(null)
    setTtsLoadingId(null)
  }

  async function fetchTtsDataUrl(text: string): Promise<string> {
    const response = await fetch('/api/chat/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, speaker }),
    })
    const payload = (await response.json().catch(() => null)) as
      | { ok?: boolean; audioBase64?: string; mimeType?: string; message?: string }
      | null
    if (!response.ok || !payload?.ok || !payload.audioBase64) {
      throw new Error(payload?.message || 'Could not generate voice audio.')
    }
    return `data:${payload.mimeType || 'audio/mpeg'};base64,${payload.audioBase64}`
  }

  function playDataUrl(url: string, runId: number): Promise<void> {
    return new Promise((resolve, reject) => {
      if (playbackCancelRef.current !== runId) {
        resolve()
        return
      }
      const audio = new Audio(url)
      audioRef.current = audio
      audio.onended = () => {
        if (audioRef.current === audio) audioRef.current = null
        resolve()
      }
      audio.onerror = () => {
        if (audioRef.current === audio) audioRef.current = null
        reject(new Error('Your browser could not play the generated audio.'))
      }
      void audio.play().catch(reject)
    })
  }

  async function toggleSpeak(message: ChatMessageDTO) {
    if (speakingId === message.id) {
      stopSpeaking()
      return
    }
    stopSpeaking()
    const runId = playbackCancelRef.current
    setSendError(null)

    const cached = audioCacheRef.current.get(message.id)
    if (cached && cached.length > 0) {
      setSpeakingId(message.id)
      try {
        for (const url of cached) {
          if (playbackCancelRef.current !== runId) break
          await playDataUrl(url, runId)
        }
      } catch (error) {
        if (playbackCancelRef.current === runId) {
          setSendError(error instanceof Error ? error.message : 'Audio playback failed.')
        }
      } finally {
        if (playbackCancelRef.current === runId) setSpeakingId(null)
      }
      return
    }

    const chunks = splitSpeechChunks(message.content)
    if (chunks.length === 0) return

    setTtsLoadingId(message.id)
    try {
      // Fetch the short first chunk immediately so audio starts fast, while prefetching the rest.
      const collected: string[] = []
      const firstPromise = fetchTtsDataUrl(chunks[0])
      let nextPromise: Promise<string> | null = chunks.length > 1 ? fetchTtsDataUrl(chunks[1]) : null

      const firstUrl = await firstPromise
      if (playbackCancelRef.current !== runId) return
      collected.push(firstUrl)
      setTtsLoadingId(null)
      setSpeakingId(message.id)
      await playDataUrl(firstUrl, runId)

      for (let i = 1; i < chunks.length; i += 1) {
        if (playbackCancelRef.current !== runId) break
        const currentPromise = nextPromise ?? fetchTtsDataUrl(chunks[i])
        nextPromise = i + 1 < chunks.length ? fetchTtsDataUrl(chunks[i + 1]) : null
        const url = await currentPromise
        if (playbackCancelRef.current !== runId) break
        collected.push(url)
        await playDataUrl(url, runId)
      }

      if (collected.length === chunks.length) {
        audioCacheRef.current.set(message.id, collected)
      }
    } catch (error) {
      if (playbackCancelRef.current === runId) {
        setSendError(error instanceof Error ? error.message : 'Sarvam voice playback failed.')
      }
    } finally {
      if (playbackCancelRef.current === runId) {
        setTtsLoadingId(null)
        setSpeakingId(null)
      }
    }
  }

  async function toggleRecording() {
    if (recording && recorderRef.current) {
      recorderRef.current.stop()
      return
    }
    setSendError(null)
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setSendError('Microphone recording is not supported in this browser.')
      return
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      chunksRef.current = []
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : ''
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream)
      recorderRef.current = recorder

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data)
      }

      recorder.onstop = () => {
        if (recordTimerRef.current !== null) {
          window.clearInterval(recordTimerRef.current)
          recordTimerRef.current = null
        }
        stream.getTracks().forEach((track) => track.stop())
        streamRef.current = null
        recorderRef.current = null
        setRecording(false)
        setRecordingSeconds(0)

        const blob = new Blob(chunksRef.current, { type: mimeType || 'audio/webm' })
        chunksRef.current = []
        if (blob.size < 200) {
          setSendError('Recording was too short. Hold the mic briefly and speak clearly.')
          return
        }
        void transcribeBlob(blob)
      }

      recorder.start()
      setRecording(true)
      setRecordingSeconds(0)
      const startedAt = Date.now()
      recordTimerRef.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - startedAt) / 1000)
        setRecordingSeconds(elapsed)
        if (elapsed >= 28 && recorder.state === 'recording') {
          recorder.stop()
        }
      }, 250)
    } catch {
      setSendError('Microphone access was denied. Allow microphone permission in your browser and try again.')
    }
  }

  async function transcribeBlob(blob: Blob) {
    setTranscribing(true)
    try {
      let uploadBlob: Blob
      let uploadName: string
      try {
        uploadBlob = await convertBlobToWav(blob)
        uploadName = 'voice.wav'
      } catch {
        // Fallback: strip `;codecs=...` suffix so upstream does not reject the MIME parameter.
        const cleanType = (blob.type || 'audio/webm').split(';')[0].trim() || 'audio/webm'
        uploadBlob = new Blob([blob], { type: cleanType })
        uploadName = cleanType.includes('mp4') ? 'voice.m4a' : cleanType.includes('ogg') ? 'voice.ogg' : 'voice.webm'
      }
      const form = new FormData()
      form.append('file', uploadBlob, uploadName)
      const response = await fetch('/api/chat/stt', { method: 'POST', body: form })
      const payload = (await response.json().catch(() => null)) as
        | { ok?: boolean; transcript?: string; languageCode?: string | null; message?: string }
        | null
      if (!response.ok || !payload?.ok || !payload.transcript) {
        throw new Error(payload?.message || 'Sarvam could not transcribe that recording.')
      }
      if (payload.languageCode) setLastVoiceLang(payload.languageCode)
      setInput((prev) => (prev.trim() ? `${prev.trim()} ${payload.transcript}` : payload.transcript!))
      textareaRef.current?.focus()
    } catch (error) {
      setSendError(error instanceof Error ? error.message : 'Voice transcription failed.')
    } finally {
      setTranscribing(false)
    }
  }

  function startNewChat() {
    stopSpeaking()
    setActiveThreadId(null)
    setOptimisticMessages([])
    setSendError(null)
    setSidebarOpen(false)
    textareaRef.current?.focus()
  }

  function selectThread(id: string) {
    stopSpeaking()
    setActiveThreadId(id)
    setOptimisticMessages([])
    setSendError(null)
    setSidebarOpen(false)
  }

  async function sendMessage(rawText?: string) {
    const text = (rawText ?? input).trim()
    if (!text || sending) return

    setSendError(null)
    setSending(true)
    if (rawText === undefined) setInput('')

    const tempUserMsg: ChatMessageDTO = {
      id: `temp_${Date.now()}`,
      threadId: activeThreadId ?? 'pending',
      role: 'user',
      content: text,
      model: null,
      createdAt: new Date().toISOString(),
    }
    setOptimisticMessages([...messages, tempUserMsg])

    try {
      let timeZone: string | undefined
      try {
        timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || undefined
      } catch {
        timeZone = undefined
      }
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          threadId: activeThreadId ?? undefined,
          message: text,
          webSearch: webSearchMode,
          provider: providerMode,
          timeZone,
        }),
      })
      const payload = (await response.json().catch(() => null)) as
        | {
            ok?: boolean
            persisted?: boolean
            saveWarning?: string
            threadId?: string
            thread?: ChatThreadDetail
            userMessage?: ChatMessageDTO
            assistantMessage?: ChatMessageDTO
            sources?: ChatWebSource[]
            message?: string
          }
        | null

      if (!response.ok || !payload?.ok) {
        throw new Error(payload?.message || `Chat request failed (HTTP ${response.status}).`)
      }

      if (payload.assistantMessage && Array.isArray(payload.sources) && payload.sources.length > 0) {
        setSourcesByMessageId((prev) => ({
          ...prev,
          [payload.assistantMessage!.id]: payload.sources!,
        }))
      }

      if (payload.persisted === false && payload.userMessage && payload.assistantMessage) {
        setOptimisticMessages([...messages, payload.userMessage, payload.assistantMessage])
        setSendError(payload.saveWarning || 'Reply received, but this chat could not be saved to history.')
        return
      }

      if (!payload.threadId) {
        throw new Error(payload?.message || 'Chat request did not return a thread id.')
      }

      const nextId = payload.threadId
      const targetKey = userId ? ([`/api/chat/${nextId}`, userId] as const) : null
      if (payload.thread && targetKey) {
        await globalMutate(targetKey, { ok: true, thread: payload.thread }, { revalidate: false })
      }
      setActiveThreadId(nextId)
      void mutateThreads()
      if (payload.thread && payload.thread.messages.length > 0) {
        setOptimisticMessages([])
      } else if (payload.userMessage && payload.assistantMessage) {
        setOptimisticMessages([...messages, payload.userMessage, payload.assistantMessage])
      }
    } catch (error) {
      setSendError(error instanceof Error ? error.message : 'The AI provider could not answer right now.')
      setOptimisticMessages(savedMessages)
      setInput(text)
    } finally {
      setSending(false)
      textareaRef.current?.focus()
    }
  }

  async function handleDelete(id: string) {
    if (deletingId) return
    setDeletingId(id)
    setSendError(null)
    try {
      const response = await fetch(`/api/chat/${encodeURIComponent(id)}`, { method: 'DELETE' })
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { message?: string } | null
        throw new Error(payload?.message || 'Could not delete this chat.')
      }
      if (activeThreadId === id) {
        setActiveThreadId(null)
        setOptimisticMessages([])
      }
      await mutateThreads()
    } catch (error) {
      setSendError(error instanceof Error ? error.message : 'Could not delete this chat.')
    } finally {
      setDeletingId(null)
    }
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      void sendMessage()
    }
  }

  const activeProviderLabel =
    providerMode === 'gemini' ? 'Gemini AI' : providerMode === 'duet' ? 'Gemini × Sarvam' : 'Sarvam AI'
  const activeProviderMissing =
    (providerMode === 'sarvam' && sarvamReady === false) ||
    (providerMode === 'gemini' && geminiReady === false) ||
    (providerMode === 'duet' && sarvamReady === false && geminiReady === false)

  return (
    <>
      <PageHeader
        eyebrow="MissionZero Chat"
        title="Ask anything. Speak or switch models."
        description="Private multi-turn AI chat with Sarvam Voice (speak & listen), live Tavily web search, and instant switching between Sarvam AI, Google Gemini, and Duet mode."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="glass"
              size="sm"
              className="lg:hidden"
              onClick={() => setSidebarOpen((open) => !open)}
              aria-label="Toggle chat history"
            >
              <PanelLeft />
              History
            </Button>
            <Badge tone="accent" dot>
              {activeProviderLabel}
            </Badge>
          </div>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[276px_minmax(0,1fr)]">
        {/* Conversation history sidebar */}
        <Panel
          className={cn(
            'flex h-[calc(100dvh-13.25rem)] min-h-[440px] flex-col p-3.5',
            sidebarOpen ? 'flex' : 'hidden lg:flex',
          )}
        >
          <Button size="sm" className="h-9 w-full justify-center" onClick={startNewChat}>
            <MessageSquarePlus />
            New chat
          </Button>

          <div className="mt-3.5 flex items-center justify-between px-1.5">
            <span className="font-mono text-[9.5px] font-medium tracking-[0.18em] text-muted-foreground/80 uppercase">
              Conversations
            </span>
            {threads.length > 0 ? (
              <span className="nums rounded-full border border-white/10 bg-white/[0.04] px-1.5 py-px font-mono text-[9px] text-muted-foreground">
                {threads.length}
              </span>
            ) : null}
          </div>

          <div className="mt-2 flex-1 overflow-y-auto pr-1">
            {threadsError ? (
              <p className="rounded-xl border border-warning/25 bg-warning/8 p-3 text-xs leading-relaxed text-warning">
                {threadsError.message}
              </p>
            ) : threadsLoading && threads.length === 0 ? (
              <p className="flex items-center gap-2 px-2 py-4 text-xs text-muted-foreground">
                <LoaderCircle className="size-3.5 animate-spin text-accent" />
                Loading chats…
              </p>
            ) : threads.length === 0 ? (
              <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-white/10 px-3 py-8 text-center">
                <MessageSquareText className="size-4 text-muted-foreground/70" aria-hidden="true" />
                <p className="text-xs leading-relaxed text-muted-foreground">
                  No conversations yet. Start a chat and it will be saved privately here.
                </p>
              </div>
            ) : (
              <ul className="space-y-1">
                {threads.map((thread) => {
                  const active = thread.id === activeThreadId
                  return (
                    <li
                      key={thread.id}
                      className={cn(
                        'group relative flex items-center gap-1 rounded-lg border px-2.5 py-2 transition-colors duration-150',
                        active
                          ? 'border-white/12 bg-zinc-900 text-white'
                          : 'border-transparent text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100',
                      )}
                    >
                      {active ? (
                        <span
                          aria-hidden="true"
                          className="absolute top-1/2 left-0 h-4 w-[2px] -translate-y-1/2 rounded-full bg-positive"
                        />
                      ) : null}
                      <button
                        type="button"
                        onMouseEnter={() => prefetchThread(thread.id)}
                        onFocus={() => prefetchThread(thread.id)}
                        onClick={() => selectThread(thread.id)}
                        className="min-w-0 flex-1 cursor-pointer text-left outline-none"
                      >
                        <span className="flex items-center gap-2">
                          <MessageSquareText
                            className={cn('size-3.5 shrink-0', active ? 'text-accent' : 'text-muted-foreground')}
                          />
                          <span className="truncate text-xs font-medium">{thread.title}</span>
                        </span>
                        <span className="mt-0.5 block pl-5 font-mono text-[9.5px] text-muted-foreground/80">
                          <TimeAgo iso={thread.updatedAt} />
                          {typeof thread.messageCount === 'number'
                            ? thread.messageCount === 0
                              ? ' · empty'
                              : ` · ${thread.messageCount} msg`
                            : null}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(thread.id)}
                        disabled={deletingId === thread.id}
                        aria-label={`Delete chat ${thread.title}`}
                        className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground opacity-0 transition-all hover:bg-destructive/15 hover:text-destructive focus:opacity-100 group-hover:opacity-100"
                      >
                        {deletingId === thread.id ? (
                          <LoaderCircle className="size-3 animate-spin" />
                        ) : (
                          <Trash2 className="size-3" />
                        )}
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </Panel>

        {/* Main ChatGPT-style conversation pane */}
        <Panel className="flex h-[calc(100dvh-13.25rem)] min-h-[540px] flex-col overflow-hidden">
          {/* Top model switcher bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.075] bg-[#0b0b0e] px-4 py-2.5">
            <div
              role="radiogroup"
              aria-label="Choose AI model"
              className="inline-flex items-center gap-0.5 rounded-lg border border-white/10 bg-[#070709] p-0.5"
            >
              {PROVIDER_OPTIONS.map((option) => {
                const active = providerMode === option.id
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    title={option.hint}
                    onClick={() => setProviderMode(option.id)}
                    className={cn(
                      'inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors duration-150',
                      active
                        ? 'bg-white text-zinc-950 font-semibold'
                        : 'text-zinc-400 hover:bg-white/[0.05] hover:text-white',
                    )}
                  >
                    {option.id === 'duet' ? (
                      <Workflow className="size-3" aria-hidden="true" />
                    ) : option.id === 'gemini' ? (
                      <Sparkles className="size-3" aria-hidden="true" />
                    ) : (
                      <MessageSquareText className="size-3" aria-hidden="true" />
                    )}
                    {option.label}
                  </button>
                )
              })}
            </div>
            <span className="hidden rounded-md border border-white/[0.08] bg-[#121216] px-2.5 py-1 font-mono text-[9.5px] tracking-[0.1em] text-zinc-400 uppercase sm:inline">
              {PROVIDER_OPTIONS.find((o) => o.id === providerMode)?.hint}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto bg-[#09090c] p-4 sm:p-6">
            {messages.length === 0 && !activeThreadId && !sending ? (
              <div className="relative mx-auto flex h-full max-w-2xl flex-col items-center justify-center gap-6 py-6 text-center">
                <span className="inline-flex size-12 items-center justify-center rounded-xl border border-white/12 bg-zinc-900 text-positive">
                  <Sparkles className="size-5.5" />
                </span>
                <div className="space-y-2">
                  <h2 className="text-[1.75rem] font-semibold tracking-[-0.035em] text-white text-balance sm:text-[2rem]">
                    How can I help you today?
                  </h2>
                  <p className="mx-auto max-w-md text-sm leading-relaxed text-zinc-400">
                    Switch between Sarvam AI, Google Gemini, or Duet mode. Speak in English or Indian languages, or tap
                    Listen on any reply.
                  </p>
                </div>
                <div className="grid w-full gap-2.5 sm:grid-cols-2">
                  {STARTER_CARDS.map((card) => (
                    <button
                      key={card.prompt}
                      type="button"
                      onClick={() => void sendMessage(card.prompt)}
                      className="group flex cursor-pointer flex-col gap-2 rounded-xl border border-white/[0.09] bg-[#0f0f12] px-4 py-3.5 text-left transition-colors duration-150 hover:border-white/25 hover:bg-[#141418]"
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[9.5px] font-medium tracking-[0.12em] text-positive uppercase">
                          {card.tag}
                        </span>
                        <ArrowUpRight
                          aria-hidden="true"
                          className="size-3.5 text-zinc-500 transition-colors group-hover:text-white"
                        />
                      </span>
                      <span className="text-[13px] leading-relaxed text-zinc-200 group-hover:text-white">
                        {card.prompt}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : waitingForActiveThread || (threadLoading && messages.length === 0) ? (
              <div className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground">
                <LoaderCircle className="size-4 animate-spin text-accent" />
                Loading conversation…
              </div>
            ) : activeThreadId && threadError && messages.length === 0 ? (
              <div className="mx-auto flex h-full max-w-md flex-col items-center justify-center gap-4 py-8 text-center">
                <Notice tone="warning" icon={<CircleAlert />}>
                  {threadError.message}
                </Notice>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Button variant="glass" size="sm" onClick={() => void mutateThread()} disabled={threadValidating}>
                    <RotateCw className={cn(threadValidating && 'animate-spin')} />
                    Retry
                  </Button>
                  <Button variant="ghost" size="sm" onClick={startNewChat}>
                    Start new chat
                  </Button>
                </div>
              </div>
            ) : activeThreadId && activeThreadLoaded && messages.length === 0 && !sending ? (
              <div className="mx-auto flex h-full max-w-md flex-col items-center justify-center gap-3 py-8 text-center">
                <span className="inline-flex size-11 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04]">
                  <MessageSquareText className="size-5 text-muted-foreground" />
                </span>
                <div className="space-y-1">
                  <h2 className="text-base font-medium text-foreground">{activeThreadTitle}</h2>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    No saved messages were found in this chat. It was likely created before message saving was fixed.
                    Send a message below to continue it, or delete it.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <Button
                    variant="glass"
                    size="sm"
                    onClick={() => void handleDelete(activeThreadId)}
                    disabled={deletingId === activeThreadId}
                  >
                    <Trash2 />
                    Delete empty chat
                  </Button>
                  <Button variant="ghost" size="sm" onClick={startNewChat}>
                    New chat
                  </Button>
                </div>
              </div>
            ) : (
              <div className="mx-auto max-w-3xl space-y-5">
                {messages.map((message, messageIndex) => {
                  const isUser = message.role === 'user'
                  const isSpeaking = speakingId === message.id
                  const isTtsLoading = ttsLoadingId === message.id
                  const messageSources =
                    (Array.isArray(message.sources) && message.sources.length > 0
                      ? message.sources
                      : sourcesByMessageId[message.id]) ?? []
                  const latencyLabel = formatLatency(message.latencyMs)
                  const scriptBadge = !isUser ? detectScriptBadge(message.content) : null
                  const taskState = taskActionState[message.id]
                  const actionGoal = !isUser ? contextGoal(messageIndex, message.content) : ''
                  const contextPrompt = !isUser
                    ? `${actionGoal}\n\nContext from AI Assistant:\n${compactText(message.content, 650)}`
                    : ''
                  return isUser ? (
                    <div key={message.id} className="flex justify-end">
                      <div className="max-w-[85%] rounded-2xl rounded-br-sm border border-white/12 bg-zinc-800/90 px-4 py-2.5 text-[14.5px] leading-relaxed whitespace-pre-wrap text-white">
                        {message.content}
                      </div>
                    </div>
                  ) : (
                    <div key={message.id} className="flex gap-3.5">
                      <span className="mt-0.5 inline-flex size-7.5 shrink-0 items-center justify-center rounded-lg border border-white/12 bg-zinc-900">
                        <BrandMark className="size-4 text-white" />
                      </span>
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-semibold text-white">MissionZero AI</span>
                            {message.model ? (
                              <span className="rounded border border-white/10 bg-zinc-900 px-1.5 py-px font-mono text-[9px] tracking-[0.1em] text-zinc-400 uppercase">
                                {message.model}
                              </span>
                            ) : null}
                            {scriptBadge ? (
                              <span className="rounded border border-positive/25 bg-positive/10 px-1.5 py-px font-mono text-[9px] text-positive">
                                {scriptBadge}
                              </span>
                            ) : null}
                            {latencyLabel ? (
                              <span className="nums rounded border border-white/[0.08] bg-zinc-900/80 px-1.5 py-px font-mono text-[9px] text-zinc-500">
                                {latencyLabel}
                              </span>
                            ) : null}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void toggleSpeak(message)}
                              disabled={isTtsLoading}
                              className={cn(
                                'inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[10px] tracking-[0.06em] uppercase transition-colors',
                                isSpeaking
                                  ? 'border-positive/40 bg-positive/12 text-positive'
                                  : 'border-white/10 bg-transparent text-zinc-400 hover:border-white/20 hover:bg-white/[0.05] hover:text-white',
                              )}
                              aria-label={isSpeaking ? 'Stop audio' : 'Listen with Sarvam Voice'}
                            >
                              {isTtsLoading ? (
                                <LoaderCircle className="size-3 animate-spin" />
                              ) : isSpeaking ? (
                                <Square className="size-2.5 fill-current" />
                              ) : (
                                <Volume2 className="size-3" />
                              )}
                              {isTtsLoading ? 'Loading' : isSpeaking ? 'Stop' : 'Listen'}
                            </button>
                            <CopyButton text={message.content} />
                          </div>
                        </div>
                        <div className="border-b border-white/[0.06] pb-4">
                          <ChatMarkdown content={message.content} />
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <button
                            type="button"
                            onClick={() =>
                              router.push(`/workspace?prompt=${encodeURIComponent(contextPrompt)}&lang=auto`)
                            }
                            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-white/12 bg-zinc-900 px-2 py-1 text-[11px] font-medium text-zinc-200 transition-colors hover:border-white/30 hover:text-white"
                            title="Run this suggestion in AI Workspace with Research, Creation & Verification agents"
                          >
                            <Rocket className="size-3 text-positive" aria-hidden="true" />
                            Execute as Mission
                          </button>
                          <button
                            type="button"
                            onClick={() => void addMessageAsTask(message, messageIndex)}
                            disabled={taskState === 'saving' || taskState === 'added'}
                            className={cn(
                              'inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors disabled:cursor-default',
                              taskState === 'added'
                                ? 'border-positive/40 bg-positive/12 text-positive'
                                : 'border-white/10 bg-[#121216] text-zinc-300 hover:border-white/25 hover:text-white',
                            )}
                            title="Save this suggestion to your private Task Centre in Neon Postgres"
                          >
                            {taskState === 'saving' ? (
                              <LoaderCircle className="size-3 animate-spin" aria-hidden="true" />
                            ) : taskState === 'added' ? (
                              <Check className="size-3" aria-hidden="true" />
                            ) : (
                              <ListPlus className="size-3" aria-hidden="true" />
                            )}
                            {taskState === 'saving'
                              ? 'Saving…'
                              : taskState === 'added'
                                ? 'Added to Missions'
                                : 'Add to My Missions'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              router.push(`/documents?prompt=${encodeURIComponent(contextPrompt)}`)
                            }
                            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-white/10 bg-[#121216] px-2 py-1 text-[11px] font-medium text-zinc-300 transition-colors hover:border-white/25 hover:text-white"
                            title="Open Create Documents with this context pre-filled"
                          >
                            <FilePlus2 className="size-3" aria-hidden="true" />
                            Create Document
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              router.push(`/presentations?prompt=${encodeURIComponent(contextPrompt)}`)
                            }
                            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-white/10 bg-[#121216] px-2 py-1 text-[11px] font-medium text-zinc-300 transition-colors hover:border-white/25 hover:text-white"
                            title="Open Create Presentations with this context pre-filled"
                          >
                            <Presentation className="size-3" aria-hidden="true" />
                            Create Presentation
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              router.push(`/focus?goal=${encodeURIComponent(actionGoal)}`)
                            }
                            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-white/10 bg-[#121216] px-2 py-1 text-[11px] font-medium text-zinc-300 transition-colors hover:border-white/25 hover:text-white"
                            title="Start a 5-minute anti-procrastination sprint for this step"
                          >
                            <Target className="size-3 text-accent" aria-hidden="true" />
                            Start Step
                          </button>
                        </div>
                        {taskState && taskState !== 'saving' && taskState !== 'added' ? (
                          <p className="text-[11px] text-warning">{taskState}</p>
                        ) : null}
                        <p className="font-mono text-[9.5px] tracking-[0.06em] text-zinc-500">
                          Advice only — use an action above to queue a task or execute a real mission.
                        </p>
                        {messageSources.length > 0 ? (
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            <span className="inline-flex items-center gap-1 font-mono text-[9.5px] tracking-[0.1em] text-zinc-400 uppercase">
                              <Globe className="size-3 text-accent" />
                              {messageSources.length} {messageSources.length === 1 ? 'source' : 'sources'}
                            </span>
                            {messageSources.map((source) => {
                              const href = safeHttpUrl(source.url)
                              if (!href) return null
                              return (
                                <a
                                  key={href}
                                  href={href}
                                  target="_blank"
                                  rel="noopener noreferrer nofollow"
                                  className="inline-flex max-w-[230px] items-center gap-1 rounded-md border border-white/10 bg-zinc-900 px-2 py-0.5 text-[11px] text-zinc-300 transition-colors hover:border-white/25 hover:text-white"
                                >
                                  <span className="truncate">{source.domain || source.title}</span>
                                  <ExternalLink className="size-2.5 shrink-0 opacity-70" />
                                </a>
                              )
                            })}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  )
                })}

                {sending ? (
                  <div className="flex gap-3" role="status" aria-live="polite">
                    <span className="mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-elevated/70">
                      <BrandMark className="size-4.5 animate-pulse text-foreground" />
                    </span>
                    <div className="glass-inset inline-flex items-center gap-2 rounded-2xl rounded-tl-md px-4 py-3 text-sm text-muted-foreground">
                      <LoaderCircle className="size-3.5 animate-spin text-accent" />
                      {webSearchMode === 'off'
                        ? `${activeProviderLabel} is thinking…`
                        : `Checking live web & asking ${activeProviderLabel}…`}
                    </div>
                  </div>
                ) : null}

                {threadError ? (
                  <Notice tone="warning" icon={<CircleAlert />}>
                    {threadError.message}
                  </Notice>
                ) : null}

                <div ref={endRef} />
              </div>
            )}
          </div>

          <div className="relative border-t border-white/[0.075] bg-[#0b0b0e] p-3 sm:p-4">
            <div className="mx-auto max-w-3xl space-y-2.5">
              {activeProviderMissing ? (
                <Notice tone="warning" icon={<CircleAlert />}>
                  {activeProviderLabel} is not configured on this server yet. Switch models above or add the missing key
                  in Vercel Environment Variables.
                </Notice>
              ) : null}
              {sendError ? (
                <Notice tone="warning" icon={<CircleAlert />}>
                  {sendError}
                </Notice>
              ) : null}
              <div className="flex items-end gap-2.5 rounded-xl border border-white/12 bg-[#121216] p-2 pl-2.5 transition-colors duration-150 focus-within:border-white/30">
                <button
                  type="button"
                  onClick={() => void toggleRecording()}
                  disabled={sending || transcribing}
                  aria-label={recording ? 'Stop voice recording' : 'Speak with Sarvam Voice'}
                  title={recording ? 'Tap to stop recording and transcribe' : 'Speak with Sarvam Voice (English & Indian languages)'}
                  className={cn(
                    'inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-all disabled:opacity-50',
                    recording
                      ? 'animate-pulse border-destructive/60 bg-destructive/20 text-destructive shadow-[0_0_0_4px_oklch(0.68_0.205_18/18%)]'
                      : transcribing
                        ? 'border-accent/40 bg-accent/15 text-accent'
                        : 'border-white/10 bg-white/[0.04] text-muted-foreground hover:border-accent/45 hover:bg-accent/10 hover:text-accent',
                  )}
                >
                  {transcribing ? (
                    <LoaderCircle className="size-4 animate-spin" />
                  ) : recording ? (
                    <Square className="size-3.5 fill-current" />
                  ) : (
                    <Mic className="size-4" />
                  )}
                </button>
                <textarea
                  ref={textareaRef}
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={
                    recording
                      ? `Listening… ${recordingSeconds}s / 28s (tap Stop when finished)`
                      : transcribing
                        ? 'Transcribing with Sarvam Voice…'
                        : 'Message MissionZero Chat… (Enter to send, Shift+Enter for new line)'
                  }
                  rows={1}
                  maxLength={4000}
                  disabled={sending}
                  className="max-h-36 min-h-[2.25rem] flex-1 resize-none bg-transparent py-1.5 text-[14.5px] leading-relaxed text-foreground placeholder:text-muted-foreground/75 focus:outline-none disabled:opacity-60"
                />
                <Button
                  size="icon-sm"
                  disabled={!input.trim() || sending || recording || transcribing}
                  onClick={() => void sendMessage()}
                  aria-label="Send message"
                  className="size-9 shrink-0 rounded-full"
                >
                  {sending ? <LoaderCircle className="size-4 animate-spin" /> : <ArrowUp className="size-4" />}
                </Button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setWebSearchMode((mode) => (mode === 'auto' ? 'on' : mode === 'on' ? 'off' : 'auto'))
                    }
                    className={cn(
                      'inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-[10px] tracking-[0.06em] uppercase transition-colors',
                      webSearchMode === 'off'
                        ? 'border-white/10 bg-transparent text-zinc-400 hover:text-white'
                        : 'border-accent/35 bg-accent/10 text-accent hover:bg-accent/15',
                    )}
                    title="Cycle Tavily live web search mode: Auto, On, or Off"
                  >
                    <Globe className="size-3" />
                    Web: {webSearchMode}
                  </button>
                  <label
                    className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-zinc-900 px-2 py-1 font-mono text-[10px] tracking-[0.06em] text-zinc-300 uppercase"
                    title="Choose Sarvam bulbul:v3 voice for Listen playback"
                  >
                    <Volume2 className="size-3 text-positive" aria-hidden="true" />
                    <span className="sr-only">Sarvam TTS voice</span>
                    <select
                      value={speaker}
                      onChange={(event) => {
                        stopSpeaking()
                        audioCacheRef.current.clear()
                        setSpeaker(event.target.value)
                      }}
                      className="cursor-pointer bg-transparent font-mono text-[10px] text-zinc-200 uppercase focus:outline-none"
                    >
                      {VOICE_SPEAKERS.map((voice) => (
                        <option key={voice.id} value={voice.id} className="bg-zinc-950 text-zinc-100">
                          {voice.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  {lastVoiceLang ? (
                    <span className="rounded-md border border-positive/25 bg-positive/10 px-2 py-1 font-mono text-[10px] text-positive uppercase">
                      saaras · {lastVoiceLang}
                    </span>
                  ) : null}
                </div>
                <p className="font-mono text-[9.5px] tracking-[0.1em] text-zinc-500 uppercase">
                  sarvam-105b · saaras v4 · bulbul v3
                </p>
              </div>
            </div>
          </div>
        </Panel>
      </div>
    </>
  )
}
