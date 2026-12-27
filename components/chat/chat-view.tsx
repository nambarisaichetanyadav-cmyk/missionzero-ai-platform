'use client'

import { useAuth } from '@clerk/nextjs'
import { useEffect, useRef, useState } from 'react'
import useSWR from 'swr'
import {
  ArrowUp,
  Check,
  CircleAlert,
  Copy,
  ExternalLink,
  Globe,
  LoaderCircle,
  MessageSquarePlus,
  MessageSquareText,
  PanelLeft,
  Sparkles,
  Trash2,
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
import { cn } from '@/lib/utils'

interface ThreadsResponse {
  ok: true
  threads: ChatThreadSummary[]
}

interface ThreadResponse {
  ok: true
  thread: ChatThreadDetail
}

const STARTER_PROMPTS = [
  'Explain how microservices communicate with simple examples.',
  'Write a crisp email asking a client to reschedule our Friday demo.',
  'Create a 7-day study roadmap for mastering SQL and Postgres.',
  'हिंदी में बताइए कि AI एजेंट्स रोज़मर्रा के काम कैसे आसान बनाते हैं।',
]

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
      className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[10px] tracking-[0.08em] text-muted-foreground uppercase transition-colors hover:bg-white/[0.06] hover:text-foreground"
      aria-label="Copy response"
    >
      {copied ? <Check className="size-3 text-positive" /> : <Copy className="size-3" />}
      {copied ? 'Copied' : 'Copy'}
    </button>
  )
}

interface ChatWebSource {
  title: string
  url: string
  domain: string | null
  publishedDate: string | null
}

type WebSearchMode = 'auto' | 'on' | 'off'

export function ChatView() {
  const { userId, isLoaded } = useAuth()
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null)
  const [optimisticMessages, setOptimisticMessages] = useState<ChatMessageDTO[]>([])
  const [sourcesByMessageId, setSourcesByMessageId] = useState<Record<string, ChatWebSource[]>>({})
  const [webSearchMode, setWebSearchMode] = useState<WebSearchMode>('auto')
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const { data: statusData } = useSWR<IntegrationStatus>(
    isLoaded && userId ? '/api/system/status' : null,
    fetchIntegrationStatus,
    { revalidateOnFocus: true },
  )
  const sarvamReady = statusData ? statusData.providers.sarvamConfigured : null

  const threadsKey = isLoaded && userId ? (['/api/chat', userId] as const) : null
  const {
    data: threadsData,
    error: threadsError,
    isLoading: threadsLoading,
    mutate: mutateThreads,
  } = useSWR<ThreadsResponse>(threadsKey, ([url]: readonly [string, string]) => apiGet<ThreadsResponse>(url), {
    revalidateOnFocus: true,
    shouldRetryOnError: (err) => !(err instanceof ApiError) || (err.status !== 401 && err.status !== 403),
  })

  const threadKey =
    isLoaded && userId && activeThreadId ? ([`/api/chat/${activeThreadId}`, userId] as const) : null
  const {
    data: threadData,
    error: threadError,
    isLoading: threadLoading,
    mutate: mutateThread,
  } = useSWR<ThreadResponse>(threadKey, ([url]: readonly [string, string]) => apiGet<ThreadResponse>(url), {
    revalidateOnFocus: false,
    shouldRetryOnError: (err) =>
      !(err instanceof ApiError) || (err.status !== 401 && err.status !== 403 && err.status !== 404),
  })

  const threads = threadsData?.threads ?? []
  const savedMessages = activeThreadId && threadData?.thread?.id === activeThreadId ? threadData.thread.messages : []
  const messages = optimisticMessages.length > 0 ? optimisticMessages : savedMessages

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length, sending, activeThreadId])

  function startNewChat() {
    setActiveThreadId(null)
    setOptimisticMessages([])
    setSendError(null)
    setSidebarOpen(false)
    textareaRef.current?.focus()
  }

  function selectThread(id: string) {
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
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          threadId: activeThreadId ?? undefined,
          message: text,
          webSearch: webSearchMode,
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
      setActiveThreadId(nextId)
      if (payload.thread) {
        await mutateThread({ ok: true, thread: payload.thread }, { revalidate: false })
      }
      await mutateThreads()
      setOptimisticMessages([])
    } catch (error) {
      setSendError(error instanceof Error ? error.message : 'Sarvam AI could not answer right now.')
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

  return (
    <>
      <PageHeader
        eyebrow="MissionZero Chat"
        title="Ask anything. Powered by Sarvam AI."
        description="Private, multi-turn conversations saved to your account. Fluent in English and Indian languages."
        actions={
          <div className="flex items-center gap-2">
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
              Sarvam AI · sarvam-105b
            </Badge>
          </div>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[272px_minmax(0,1fr)]">
        {/* Conversation history sidebar */}
        <Panel
          className={cn(
            'flex h-[calc(100svh-14.5rem)] min-h-[420px] flex-col p-3.5',
            sidebarOpen ? 'flex' : 'hidden lg:flex',
          )}
        >
          <Button size="sm" className="w-full justify-center" onClick={startNewChat}>
            <MessageSquarePlus />
            New chat
          </Button>

          <div className="mt-3 flex-1 overflow-y-auto pr-1">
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
              <p className="px-2 py-6 text-center text-xs leading-relaxed text-muted-foreground">
                No conversations yet. Start a chat and it will be saved privately here.
              </p>
            ) : (
              <ul className="space-y-1">
                {threads.map((thread) => {
                  const active = thread.id === activeThreadId
                  return (
                    <li
                      key={thread.id}
                      className={cn(
                        'group flex items-center gap-1 rounded-xl border px-2 py-1.5 transition-colors',
                        active
                          ? 'border-accent/35 bg-accent/10 text-foreground'
                          : 'border-transparent text-muted-foreground hover:bg-white/[0.04] hover:text-foreground',
                      )}
                    >
                      <button
                        type="button"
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
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(thread.id)}
                        disabled={deletingId === thread.id}
                        aria-label={`Delete chat ${thread.title}`}
                        className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground opacity-0 transition-all hover:bg-destructive/15 hover:text-destructive focus:opacity-100 group-hover:opacity-100"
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
        <Panel className="flex h-[calc(100svh-14.5rem)] min-h-[500px] flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            {messages.length === 0 && !threadLoading && !sending ? (
              <div className="mx-auto flex h-full max-w-2xl flex-col items-center justify-center gap-6 py-8 text-center">
                <span className="inline-flex size-14 items-center justify-center rounded-2xl border border-accent/25 bg-accent/10 shadow-[0_0_40px_-12px_var(--accent)]">
                  <Sparkles className="size-6 text-accent" />
                </span>
                <div className="space-y-2">
                  <h2 className="text-2xl font-medium tracking-tight text-balance">
                    How can I help you today?
                  </h2>
                  <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
                    Ask questions, draft emails, write code, brainstorm ideas, or chat in English, Hindi, Telugu, Tamil
                    and more. Everything stays private to your account.
                  </p>
                </div>
                <div className="grid w-full gap-2.5 sm:grid-cols-2">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void sendMessage(prompt)}
                      className="glass-inset cursor-pointer rounded-xl px-4 py-3 text-left text-xs leading-relaxed text-foreground/85 transition-colors hover:border-accent/40 hover:bg-white/[0.05] hover:text-foreground"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : threadLoading && messages.length === 0 ? (
              <div className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground">
                <LoaderCircle className="size-4 animate-spin text-accent" />
                Loading conversation…
              </div>
            ) : (
              <div className="mx-auto max-w-3xl space-y-5">
                {messages.map((message) => {
                  const isUser = message.role === 'user'
                  return isUser ? (
                    <div key={message.id} className="flex justify-end">
                      <div className="max-w-[85%] rounded-2xl rounded-br-md border border-primary/25 bg-primary/15 px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap text-foreground">
                        {message.content}
                      </div>
                    </div>
                  ) : (
                    <div key={message.id} className="flex gap-3">
                      <span className="mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-elevated/70">
                        <BrandMark className="size-4.5 text-foreground" />
                      </span>
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-2">
                            <span className="text-xs font-medium">Sarvam AI</span>
                            {message.model ? (
                              <span className="font-mono text-[9.5px] tracking-[0.12em] text-muted-foreground uppercase">
                                {message.model}
                              </span>
                            ) : null}
                          </span>
                          <CopyButton text={message.content} />
                        </div>
                        <div className="glass-inset rounded-2xl rounded-tl-md px-4 py-3.5">
                          <ChatMarkdown content={message.content} />
                        </div>
                        {sourcesByMessageId[message.id]?.length ? (
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            <span className="inline-flex items-center gap-1 font-mono text-[9.5px] tracking-[0.1em] text-muted-foreground uppercase">
                              <Globe className="size-3 text-accent" />
                              Sources
                            </span>
                            {sourcesByMessageId[message.id].map((source) => (
                              <a
                                key={source.url}
                                href={source.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex max-w-[230px] items-center gap-1 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-0.5 text-[11px] text-foreground/80 transition-colors hover:border-accent/40 hover:text-accent"
                              >
                                <span className="truncate">{source.domain || source.title}</span>
                                <ExternalLink className="size-2.5 shrink-0 opacity-70" />
                              </a>
                            ))}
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
                      {webSearchMode === 'off' ? 'Sarvam AI is thinking…' : 'Checking live web & thinking…'}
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

          <div className="border-t border-border bg-background/40 p-3 sm:p-4">
            <div className="mx-auto max-w-3xl space-y-2">
              {sarvamReady === false ? (
                <Notice tone="warning" icon={<CircleAlert />}>
                  Sarvam AI is not configured on this server yet. Add the <code className="font-mono">Sarvamapikey</code>{' '}
                  environment variable in Vercel (case-sensitive) and redeploy.
                </Notice>
              ) : null}
              {sendError ? (
                <Notice tone="warning" icon={<CircleAlert />}>
                  {sendError}
                </Notice>
              ) : null}
              <div className="glass-inset flex items-end gap-2 rounded-2xl p-2 pl-4 focus-within:border-accent/45">
                <textarea
                  ref={textareaRef}
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Message MissionZero Chat… (Enter to send, Shift+Enter for new line)"
                  rows={1}
                  maxLength={4000}
                  disabled={sending}
                  className="max-h-36 min-h-[2.25rem] flex-1 resize-none bg-transparent py-1.5 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground focus:outline-none disabled:opacity-60"
                />
                <Button
                  size="icon-sm"
                  disabled={!input.trim() || sending}
                  onClick={() => void sendMessage()}
                  aria-label="Send message"
                  className="shrink-0 rounded-xl"
                >
                  {sending ? <LoaderCircle className="size-4 animate-spin" /> : <ArrowUp className="size-4" />}
                </Button>
              </div>
              <div className="flex items-center justify-between gap-2 px-1">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setWebSearchMode((mode) => (mode === 'auto' ? 'on' : mode === 'on' ? 'off' : 'auto'))
                    }
                    className={cn(
                      'inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[10px] tracking-[0.08em] uppercase transition-colors',
                      webSearchMode === 'off'
                        ? 'border-white/10 bg-white/[0.02] text-muted-foreground hover:text-foreground'
                        : 'border-accent/35 bg-accent/10 text-accent hover:bg-accent/15',
                    )}
                    title="Cycle Tavily live web search mode: Auto, On, or Off"
                  >
                    <Globe className="size-3" />
                    Web search: {webSearchMode}
                  </button>
                </div>
                <p className="font-mono text-[9.5px] tracking-[0.12em] text-muted-foreground/75 uppercase">
                  Sarvam AI + Tavily live web
                </p>
              </div>
            </div>
          </div>
        </Panel>
      </div>
    </>
  )
}
