/**
 * Tiny typed event bus for side effects (sound, particles, toasts).
 * State actions emit what happened; app-level effects decide how it looks
 * and sounds. Replaces ad-hoc direct calls from components (review I-C4).
 */

export interface AppEvents {
  /** A completion actually rooted a fruit. */
  'fruit-rooted': {
    taskId: string
    taskName: string
    difficulty: number
    /** Growth points it is worth. */
    growth: number
    /** The part its finished steps had given already. */
    fromSteps: number
    worldTree: boolean
    /** This completion is the one that made the tree a World Tree. */
    reachedWorldTree: boolean
    /** A repeating task: when it comes back ("back tomorrow"); '' otherwise. */
    returns?: string
    undo: () => void
  }
  /** A finished step (not a whole task) made the tree a World Tree. */
  'world-tree-reached': Record<string, never>
  /** A focus session reached its full time. */
  'focus-finished': { taskId: string; taskName: string; minutes: number }
  /** Tasks were deleted, cleared or rescheduled; `undo` puts them back as they were. */
  'tasks-undoable': { text: string; undo: () => void }
  /** A season was archived and a new seed planted. */
  'season-started': { season: number; species: string }
  /** New species, backgrounds or achievements were recorded. */
  unlocked: { kind: 'species' | 'scene' | 'achievement'; text: string }
  /** A save to durable storage failed (disk full, storage blocked). */
  'storage-failed': { key: string }
  /** A new app version is installed and waiting; `apply` switches and reloads. */
  'update-ready': { apply: () => void }
  /** Switch the app to a tab (e.g. from a toast button). */
  'show-tab': { tab: 'tasks' | 'focus' | 'tree' | 'stats' | 'settings' }
}

type Handler<K extends keyof AppEvents> = (payload: AppEvents[K]) => void

const handlers = new Map<keyof AppEvents, Set<Handler<never>>>()

export function on<K extends keyof AppEvents>(type: K, fn: Handler<K>): () => void {
  let set = handlers.get(type)
  if (!set) handlers.set(type, (set = new Set()))
  set.add(fn as Handler<never>)
  return () => set.delete(fn as Handler<never>)
}

export function emit<K extends keyof AppEvents>(type: K, payload: AppEvents[K]): void {
  for (const fn of handlers.get(type) ?? []) {
    try {
      ;(fn as Handler<K>)(payload)
    } catch (err) {
      // An effect must never break the action that emitted it.
      if (import.meta.env?.DEV) console.warn(`[events] ${type} handler failed`, err)
    }
  }
}
