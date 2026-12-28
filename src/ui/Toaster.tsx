import { useToastStore, type Toast, type ToastTone } from './toast-store'

const TONE: Record<ToastTone, { box: string; icon: string }> = {
  success: { box: 'border-emerald-700 text-emerald-100', icon: '' },
  info: { box: 'border-stone-600 text-stone-100', icon: '' },
  achievement: { box: 'border-amber-700 text-amber-100', icon: '🏆' },
  species: { box: 'border-emerald-700 text-emerald-100', icon: '🌱' },
  reminder: { box: 'border-amber-600 text-amber-100', icon: '⏰' },
  error: { box: 'border-red-700 text-red-100', icon: '⚠' },
}

function ToastCard({ t }: { t: Toast }) {
  const dismiss = useToastStore((s) => s.dismiss)
  const tone = TONE[t.tone]
  return (
    <div className={`pointer-events-auto flex w-full items-start gap-2 toast-in rounded-2xl border bg-stone-900/95 px-3 py-2 text-sm shadow-lg ${tone.box}`}>
      {t.swatch ? (
        <span aria-hidden="true" className="mt-1 inline-block h-3 w-3 flex-shrink-0 rounded-full" style={{ background: t.swatch }} />
      ) : (
        tone.icon && <span aria-hidden="true">{tone.icon}</span>
      )}
      <span className="flex-1">{t.text}</span>
      {t.action && (
        <button
          type="button"
          onClick={() => {
            t.action?.run()
            dismiss(t.id)
          }}
          className="rounded px-2 font-semibold underline underline-offset-2 hover:text-stone-50"
        >
          {t.action.label}
        </button>
      )}
      <button type="button" onClick={() => dismiss(t.id)} aria-label="Dismiss notification" className="min-h-6 min-w-6 text-stone-400 hover:text-stone-100">
        ✕
      </button>
    </div>
  )
}

/**
 * Renders every toast in one corner (bottom centre on phones, bottom right
 * on wider screens). Errors and reminders go in an assertive region, the
 * rest in a polite one, so screen readers hear each once.
 */
export function Toaster() {
  const toasts = useToastStore((s) => s.toasts)
  const urgent = toasts.filter((t) => t.tone === 'error' || t.tone === 'reminder')
  const polite = toasts.filter((t) => t.tone !== 'error' && t.tone !== 'reminder')
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 sm:bottom-4 z-50 flex flex-col items-center gap-2 px-4 sm:inset-x-auto sm:right-4 sm:items-end">
      <div role="alert" className="flex w-full max-w-sm flex-col gap-2">
        {urgent.map((t) => <ToastCard key={t.id} t={t} />)}
      </div>
      <div role="status" aria-live="polite" className="flex w-full max-w-sm flex-col gap-2">
        {polite.map((t) => <ToastCard key={t.id} t={t} />)}
      </div>
    </div>
  )
}
