import { timeOfDay } from '../domain/clock'
import { useClock } from '../state/clock'
import { useState } from 'react'
import { ConfirmDialog } from './ConfirmDialog'
import { useToastStore } from './toast-store'
import { Icon } from './icons'

const TONE_DOT: Record<string, string> = {
  success: 'bg-emerald-500',
  info: 'bg-sky-400',
  achievement: 'bg-amber-400',
  species: 'bg-lime-400',
  reminder: 'bg-violet-400',
  error: 'bg-red-500',
}

/**
 * Header bell: the last 20 notifications of this session (review I-U4),
 * with a count of the ones not seen yet. Actions such as Undo stay on the
 * live toast only; from history they could act on stale state.
 */
export function NotificationHistory() {
  const h24 = useClock((s) => s.h24)
  const history = useToastStore((s) => s.history)
  const clearHistory = useToastStore((s) => s.clearHistory)
  const [open, setOpen] = useState(false)
  const [seenAt, setSeenAt] = useState(0)
  const unseen = history.filter((t) => t.at > seenAt).length

  const close = () => {
    setSeenAt(Date.now())
    setOpen(false)
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setSeenAt(Date.now())
          setOpen(true)
        }}
        aria-label={`Notifications${unseen > 0 ? `, ${unseen} new` : ''}`}
        title="Recent notifications"
        className="glass relative inline-flex h-11 w-11 items-center justify-center rounded-full text-stone-200 hover:text-stone-50"
      >
        <Icon name="bell" />
        {unseen > 0 && (
          <span aria-hidden="true" className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full bg-emerald-600 text-white text-xs leading-4 text-center">
            {unseen}
          </span>
        )}
      </button>
      {open && (
        <ConfirmDialog
          title="Recent notifications"
          summary={history.length === 0 ? 'Nothing yet this session.' : 'This session, newest first.'}
          confirmLabel="Clear"
          cancelLabel="Close"
          hideConfirm={history.length === 0}
          onConfirm={() => {
            clearHistory()
            close()
          }}
          onCancel={close}
        >
          {history.length > 0 && (
            <ul className="space-y-1.5 max-h-80 overflow-y-auto">
              {history.map((t) => (
                <li key={t.id} className="flex items-start gap-2 text-sm text-stone-200">
                  <span aria-hidden="true" className={`mt-1.5 inline-block w-2 h-2 rounded-full shrink-0 ${TONE_DOT[t.tone] ?? 'bg-stone-400'}`} />
                  <span className="flex-1">{t.text}</span>
                  <time className="text-xs text-stone-400 shrink-0" dateTime={new Date(t.at).toISOString()}>
                    {timeOfDay(t.at, h24)}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </ConfirmDialog>
      )}
    </>
  )
}
