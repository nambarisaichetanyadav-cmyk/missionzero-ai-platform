'use client'

import { useEffect, useRef, useState } from 'react'
import { ArrowRight, CornerDownLeft, Mic, Square } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/controls'
import { Eyebrow } from '@/components/ui/panel'
import { SUPPORTED_LANGUAGES } from '@/lib/integrations/demo-planner'
import { cn } from '@/lib/utils'

interface SpeechResultEvent {
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>
}

interface RecognitionLike {
  lang: string
  interimResults: boolean
  continuous: boolean
  start: () => void
  stop: () => void
  abort: () => void
  onresult: ((event: SpeechResultEvent) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
}

type SpeechWindow = Window & {
  SpeechRecognition?: new () => RecognitionLike
  webkitSpeechRecognition?: new () => RecognitionLike
}

const SPEECH_LOCALES: Record<string, string> = {
  auto: 'en-IN',
  en: 'en-IN',
  hi: 'hi-IN',
  bn: 'bn-IN',
  ta: 'ta-IN',
  te: 'te-IN',
  mr: 'mr-IN',
}

const VOICE_ERRORS: Record<string, string> = {
  'not-allowed': 'Microphone access was blocked. Allow it in your browser, or type the mission instead.',
  'service-not-allowed': 'Speech capture is blocked by this browser. Type the mission instead — Sarvam AI speech will power this button later.',
  'no-speech': 'No speech was detected. Try again or type the mission.',
  'audio-capture': 'No microphone was found on this device.',
  network: 'Speech capture needs a network speech service that is not reachable here. Type the mission instead.',
}

export function CommandComposer({
  variant = 'hero',
  initialValue = '',
  onSubmit,
  submitLabel = 'Plan mission',
  busy = false,
  suggestions,
  className,
}: {
  variant?: 'hero' | 'compact'
  initialValue?: string
  onSubmit: (prompt: string, language: string) => void | Promise<unknown>
  submitLabel?: string
  busy?: boolean
  suggestions?: { label: string; prompt: string }[]
  className?: string
}) {
  const [value, setValue] = useState(initialValue)
  const [language, setLanguage] = useState('auto')
  const [listening, setListening] = useState(false)
  const [voiceNote, setVoiceNote] = useState<{ tone: 'info' | 'error'; text: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const recognitionRef = useRef<RecognitionLike | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const hero = variant === 'hero'

  useEffect(() => {
    if (initialValue) setValue(initialValue)
  }, [initialValue])

  useEffect(() => {
    return () => {
      recognitionRef.current?.abort()
    }
  }, [])

  function toggleVoice() {
    if (listening) {
      recognitionRef.current?.stop()
      setListening(false)
      return
    }

    const speechWindow = window as SpeechWindow
    const Recognition = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition
    if (!Recognition) {
      setVoiceNote({
        tone: 'error',
        text: 'Voice capture is not available in this browser. Type the mission instead — Sarvam AI speech will power this button once connected.',
      })
      return
    }

    try {
      const recognition = new Recognition()
      recognitionRef.current = recognition
      recognition.lang = SPEECH_LOCALES[language] ?? 'en-IN'
      recognition.interimResults = true
      recognition.continuous = false
      recognition.onresult = (event) => {
        const transcript = Array.from({ length: event.results.length }, (_, index) => event.results[index][0]?.transcript ?? '')
          .join(' ')
          .trim()
        if (transcript) {
          setValue(transcript)
          setError(null)
        }
      }
      recognition.onerror = (event) => {
        setListening(false)
        setVoiceNote({
          tone: 'error',
          text: VOICE_ERRORS[event.error] ?? 'Voice capture stopped unexpectedly. Type the mission instead.',
        })
      }
      recognition.onend = () => setListening(false)
      recognition.start()
      setListening(true)
      setVoiceNote({ tone: 'info', text: 'Listening… speak your mission, then press stop.' })
    } catch {
      setListening(false)
      setVoiceNote({ tone: 'error', text: 'Voice capture could not start. Type the mission instead.' })
    }
  }

  async function submit() {
    if (busy) return
    const prompt = value.trim()
    if (prompt.length < 8) {
      setError('Describe the mission in at least 8 characters so a plan can be built.')
      return
    }
    setError(null)
    setVoiceNote(null)
    try {
      await onSubmit(prompt, language)
      setValue('')
    } catch {
      // The parent shows the failure; keep the text so it can be edited or retried.
    }
  }

  return (
    <form
      aria-busy={busy}
      className={cn('space-y-3', className)}
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      <div
        className={cn(
          'group/composer relative rounded-2xl border border-white/10 bg-background/45 shadow-[inset_0_1px_0_0_oklch(1_0_0/6%),0_24px_60px_-40px_oklch(0_0_0/90%)] backdrop-blur-xl transition-all duration-300 focus-within:border-accent/45 focus-within:bg-background/60 focus-within:shadow-[inset_0_1px_0_0_oklch(1_0_0/8%),0_0_0_4px_oklch(0.845_0.138_205/10%),0_24px_70px_-40px_oklch(0.845_0.138_205/40%)]',
          listening && 'border-accent/50 shadow-[inset_0_1px_0_0_oklch(1_0_0/8%),0_0_0_4px_oklch(0.845_0.138_205/14%),0_24px_70px_-36px_oklch(0.845_0.138_205/55%)]',
          hero ? 'px-4 pt-4 pb-3 sm:px-5 sm:pt-5' : 'px-3.5 py-2.5',
        )}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-8 -top-px h-px bg-linear-to-r from-transparent via-accent/70 to-transparent opacity-70"
        />
        {hero ? (
          <div className="flex items-center justify-between gap-3 pb-2.5">
            <Eyebrow className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className={cn(
                  'size-1.5 rounded-full bg-accent shadow-[0_0_10px_0_var(--accent)]',
                  listening && 'animate-pulse',
                )}
              />
              Universal command
            </Eyebrow>
            <span className="hidden font-mono text-[10px] tracking-[0.14em] text-muted-foreground/80 uppercase sm:inline">
              Text · Voice · 6 languages
            </span>
          </div>
        ) : null}
        <label htmlFor={hero ? 'mission-command-hero' : 'mission-command-compact'} className="sr-only">
          Describe the mission you want completed
        </label>
        <textarea
          ref={textareaRef}
          id={hero ? 'mission-command-hero' : 'mission-command-compact'}
          value={value}
          onChange={(event) => {
            setValue(event.target.value)
            if (error) setError(null)
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.shiftKey) return
            if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return
            event.preventDefault()
            void submit()
          }}
          rows={hero ? 2 : 1}
          placeholder={
            hero
              ? 'e.g. Compare our three vendor proposals and draft a memo for leadership…'
              : 'Give MissionZero another instruction…'
          }
          className={cn(
            'field-sizing-content max-h-40 w-full resize-none bg-transparent text-foreground outline-none placeholder:text-muted-foreground/55',
            hero ? 'min-h-[3.5rem] text-base leading-relaxed sm:text-lg' : 'min-h-[1.75rem] text-sm leading-relaxed',
          )}
        />
        <div className={cn('flex flex-wrap items-center justify-between gap-2', hero ? 'pt-2' : 'pt-1')}>
          <div className="flex items-center gap-2">
            <span className="relative inline-flex">
              {listening ? (
                <>
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-1 animate-ping-soft rounded-full border border-accent/60"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-1 animate-ping-soft rounded-full border border-accent/35 [animation-delay:0.7s]"
                  />
                </>
              ) : null}
              <Button
                variant={listening ? 'accent' : 'glass'}
                size={hero ? 'icon' : 'icon-sm'}
                aria-label={listening ? 'Stop voice capture' : 'Start voice capture'}
                aria-pressed={listening}
                onClick={toggleVoice}
                className={cn(listening && 'shadow-[0_0_0_4px_oklch(0.845_0.138_205/18%),0_0_28px_-6px_var(--accent)]')}
              >
                {listening ? <Square className="fill-current" /> : <Mic />}
              </Button>
            </span>

            {listening ? (
              <span aria-hidden="true" className="flex h-5 items-center gap-0.5">
                {[0, 1, 2, 3, 4].map((bar) => (
                  <span
                    key={bar}
                    className="w-0.5 origin-center animate-bars rounded-full bg-accent"
                    style={{ height: `${[10, 16, 20, 14, 8][bar]}px`, animationDelay: `${bar * 0.11}s` }}
                  />
                ))}
              </span>
            ) : null}

            <Select
              aria-label="Input language"
              value={language}
              onChange={(event) => setLanguage(event.target.value)}
              className={hero ? 'h-10' : 'h-8'}
            >
              {SUPPORTED_LANGUAGES.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.native}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex items-center gap-2">
            {hero ? (
              <span className="hidden items-center gap-1.5 font-mono text-[10px] tracking-[0.12em] text-muted-foreground uppercase sm:inline-flex">
                <CornerDownLeft className="size-3" aria-hidden="true" /> Enter to plan
              </span>
            ) : null}
            <Button type="submit" size={hero ? 'lg' : 'sm'} disabled={busy}>
              {submitLabel}
              <ArrowRight className="transition-transform duration-200 group-hover/composer:translate-x-0.5" />
            </Button>
          </div>
        </div>
      </div>

      <div aria-live="polite" className="min-h-[1.25rem] px-1">
        {error ? (
          <p className="text-xs text-destructive">{error}</p>
        ) : voiceNote ? (
          <p className={cn('text-xs', voiceNote.tone === 'error' ? 'text-warning' : 'text-accent')}>{voiceNote.text}</p>
        ) : hero ? (
          <p className="text-xs leading-relaxed text-muted-foreground">
            Plans and deliverables are drafted by Gemini AI and reviewed and finalised by Sarvam AI, working together through a secure server route. Your API key never reaches
            the browser.
          </p>
        ) : null}
      </div>

      {hero && suggestions && suggestions.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5 px-1">
          <span className="mr-1 font-mono text-[10px] tracking-[0.18em] text-muted-foreground uppercase">Try</span>
          {suggestions.map((suggestion) => (
            <button
              key={suggestion.label}
              type="button"
              onClick={() => {
                setValue(suggestion.prompt)
                setError(null)
                setVoiceNote(null)
                textareaRef.current?.focus()
              }}
              className="cursor-pointer rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs text-muted-foreground backdrop-blur-md transition-colors outline-none hover:border-accent/40 hover:bg-white/[0.06] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              {suggestion.label}
            </button>
          ))}
        </div>
      ) : null}
    </form>
  )
}
