'use client'

import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Eyebrow } from '@/components/ui/panel'
import { cn } from '@/lib/utils'

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'

function useOverlay(open: boolean, onClose: () => void) {
  const panelRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose

  useEffect(() => {
    if (!open) return
    const previouslyFocused = document.activeElement as HTMLElement | null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const panel = panelRef.current
    panel?.focus({ preventScroll: true })

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeRef.current()
        return
      }
      if (event.key !== 'Tab' || !panel) return
      const nodes = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE))
      if (nodes.length === 0) return
      const first = nodes[0]
      const last = nodes[nodes.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
      previouslyFocused?.focus?.({ preventScroll: true })
    }
  }, [open])

  return panelRef
}

export function Sheet({
  open,
  onClose,
  title,
  eyebrow,
  children,
  footer,
  id,
}: {
  open: boolean
  onClose: () => void
  title: string
  eyebrow?: string
  children: React.ReactNode
  footer?: React.ReactNode
  id?: string
}) {
  const panelRef = useOverlay(open, onClose)
  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        aria-label="Close overlay"
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-background/80 animate-fade"
      />
      <div
        ref={panelRef}
        id={id}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className="relative flex h-dvh w-full max-w-xl flex-col border-l border-white/10 bg-card/85 shadow-[-30px_0_90px_-28px_oklch(0_0_0/90%)] backdrop-blur-2xl outline-none animate-in fade-in slide-in-from-right-6 duration-300"
      >
        <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-5 sm:px-6">
          <div className="min-w-0 space-y-1.5">
            {eyebrow ? <Eyebrow className="block">{eyebrow}</Eyebrow> : null}
            <h2 className="text-lg font-medium tracking-tight text-balance sm:text-xl">{title}</h2>
          </div>
          <Button variant="ghost" size="icon-sm" aria-label="Close panel" onClick={onClose} className="-mr-1">
            <X />
          </Button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
        {footer ? <div className="border-t border-border px-5 py-4 sm:px-6">{footer}</div> : null}
      </div>
    </div>
  )
}

export function Modal({
  open,
  onClose,
  title,
  eyebrow,
  description,
  children,
  className,
}: {
  open: boolean
  onClose: () => void
  title: string
  eyebrow?: string
  description?: string
  children: React.ReactNode
  className?: string
}) {
  const panelRef = useOverlay(open, onClose)
  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-3 sm:items-center sm:p-6">
      <button
        type="button"
        aria-label="Close overlay"
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-background/80 animate-fade"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={cn(
          'glass relative w-full max-w-lg rounded-3xl p-5 outline-none animate-in fade-in zoom-in-95 slide-in-from-bottom-4 duration-300 sm:p-6',
          className,
        )}
      >
        <div className="flex items-start justify-between gap-4 pb-4">
          <div className="min-w-0 space-y-1.5">
            {eyebrow ? <Eyebrow className="block">{eyebrow}</Eyebrow> : null}
            <h2 className="text-lg font-medium tracking-tight text-balance">{title}</h2>
            {description ? <p className="text-sm leading-relaxed text-muted-foreground text-pretty">{description}</p> : null}
          </div>
          <Button variant="ghost" size="icon-sm" aria-label="Close dialog" onClick={onClose} className="-mr-1">
            <X />
          </Button>
        </div>
        {children}
      </div>
    </div>
  )
}
