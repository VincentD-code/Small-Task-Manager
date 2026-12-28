import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

interface Props {
  title: string
  /** Main sentence, read by screen readers as the dialog's description. */
  summary: ReactNode
  /** Extra content between the summary and the buttons. */
  children?: ReactNode
  confirmLabel: string
  cancelLabel?: string
  /** 'danger' paints the confirm button red (irreversible actions). */
  tone?: 'default' | 'danger'
  /** Hide the confirm button (e.g. "nothing to do", Cancel becomes Close). */
  hideConfirm?: boolean
  /** 'wide' for content-heavy dialogs (e.g. a full-size Grove tree). */
  size?: 'default' | 'wide'
  onConfirm: () => void
  onCancel: () => void
}

/**
 * Modal confirm step shared by every "are you sure" in the app. Focuses the
 * safe choice (Cancel) on open, or the field that asks for it; Escape and a backdrop click cancel; focus
 * returns to whatever had it before the dialog opened.
 */
export function ConfirmDialog({
  title,
  summary,
  children,
  confirmLabel,
  cancelLabel = 'Cancel',
  tone = 'default',
  hideConfirm = false,
  size = 'default',
  onConfirm,
  onCancel,
}: Props) {
  const id = useId()
  const cancelRef = useRef<HTMLButtonElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  // Before the first render's autofocus moves it.
  const [previous] = useState(() => document.activeElement as HTMLElement | null)
  const cancelCb = useRef(onCancel)
  cancelCb.current = onCancel

  useEffect(() => {
    // A field with autofocus keeps it: those dialogs are for typing.
    if (!dialogRef.current?.contains(document.activeElement)) cancelRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cancelCb.current()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      if (previous && document.contains(previous)) previous.focus()
    }
  }, [previous])

  // In <body>: a glass panel would otherwise trap `fixed` inside itself.
  return createPortal(
    <div
      className="fade-in fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4"
      role="presentation"
      onMouseDown={(e) => {
        // Backdrop click cancels (clicks inside the dialog don't reach here as target).
        if (e.target === e.currentTarget) onCancel()
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-summary`}
        className={`panel-in bg-stone-900 border border-stone-700 rounded-2xl shadow-2xl w-full p-6 space-y-4 ${size === 'wide' ? 'max-w-2xl max-h-[92vh] overflow-y-auto' : 'max-w-md'}`}
      >
        <h2 id={`${id}-title`} className="text-lg font-semibold text-stone-100">{title}</h2>
        <div id={`${id}-summary`} className="text-sm text-stone-300">{summary}</div>
        {children}
        <div className="flex gap-3">
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            className="flex-1 px-4 py-2.5 rounded-full font-medium bg-stone-700 hover:bg-stone-600 text-stone-200 transition-colors"
          >
            {cancelLabel}
          </button>
          {!hideConfirm && (
            <button
              type="button"
              onClick={onConfirm}
              className={`flex-1 px-4 py-2.5 rounded-full font-semibold text-white transition-colors ${
                tone === 'danger' ? 'bg-red-700 hover:bg-red-600' : 'bg-emerald-700 hover:bg-emerald-600'
              }`}
            >
              {confirmLabel}
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
