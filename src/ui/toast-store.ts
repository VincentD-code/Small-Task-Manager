import { create } from 'zustand'

export type ToastTone = 'success' | 'info' | 'achievement' | 'species' | 'reminder' | 'error'

export interface ToastInput {
  text: string
  tone?: ToastTone
  /** CSS colour of a small dot before the text (fruit colour). */
  swatch?: string
  /** One button, e.g. Undo. Running it dismisses the toast. */
  action?: { label: string; run: () => void }
  /** Auto-dismiss after this many ms (default by tone). */
  ms?: number
}

export interface Toast extends Required<Pick<ToastInput, 'text' | 'tone'>> {
  id: number
  swatch?: string
  action?: ToastInput['action']
  at: number
}

const DEFAULT_MS: Record<ToastTone, number> = {
  success: 3500,
  info: 4000,
  achievement: 6000,
  species: 6000,
  reminder: 10000,
  error: 8000,
}
/** At most this many on screen; older ones drop off. */
export const MAX_VISIBLE = 4
/** Recent notifications kept for the history list. */
export const HISTORY_SIZE = 20

interface ToastState {
  toasts: Toast[]
  history: Toast[]
  push: (t: ToastInput) => number
  dismiss: (id: number) => void
  clearHistory: () => void
}

let nextId = 1
const timers = new Map<number, ReturnType<typeof setTimeout>>()

/** One toast system for the whole app (fruit, unlocks, status, reminders, undo). */
export const useToastStore = create<ToastState>()((set, get) => ({
  toasts: [],
  history: [],
  push: (input) => {
    const id = nextId++
    const tone = input.tone ?? 'info'
    const toast: Toast = { id, text: input.text, tone, swatch: input.swatch, action: input.action, at: Date.now() }
    set((s) => {
      const toasts = [...s.toasts, toast]
      for (const old of toasts.slice(0, Math.max(0, toasts.length - MAX_VISIBLE))) clearTimer(old.id)
      return { toasts: toasts.slice(-MAX_VISIBLE), history: [toast, ...s.history].slice(0, HISTORY_SIZE) }
    })
    timers.set(id, setTimeout(() => get().dismiss(id), input.ms ?? DEFAULT_MS[tone]))
    return id
  },
  dismiss: (id) => {
    clearTimer(id)
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }))
  },
  clearHistory: () => set({ history: [] }),
}))

function clearTimer(id: number): void {
  const t = timers.get(id)
  if (t) clearTimeout(t)
  timers.delete(id)
}

/** Shorthand for non-React callers. */
export const toast = (t: ToastInput): number => useToastStore.getState().push(t)
