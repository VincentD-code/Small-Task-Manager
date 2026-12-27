/**
 * Durable storage for the four big stores (review I-D4).
 *
 * localStorage caps a site at 5–10 MB and the live tree saves every
 * attraction point, so the stores live in IndexedDB instead. IndexedDB is
 * asynchronous while the stores (zustand persist) read synchronously, so
 * this keeps an in-memory mirror: it is loaded once at boot, before the
 * stores are created, reads come from it, and every write updates it and
 * is sent on to IndexedDB at once.
 *
 * Until `loadDurable` succeeds (tests, browsers without IndexedDB, or a
 * failed open) nothing is routed here and `safeStorage` keeps using
 * localStorage, so the app always works.
 */
import { emit } from './events'

/** Where durable values are kept: IndexedDB in the app, memory in tests. */
export interface DurableBackend {
  loadAll(keys: readonly string[]): Promise<Record<string, string>>
  put(key: string, value: string): Promise<void>
  remove(key: string): Promise<void>
}

/** The old home of the stores, read once for migration. */
export interface LegacyStorage {
  getItem(key: string): string | null
  removeItem(key: string): void
}

let mirror: Map<string, string> | null = null
let handled = new Set<string>()
let backend: DurableBackend | null = null
const inFlight = new Set<Promise<void>>()

/** True when `key` is kept here (after a successful load). */
export function isDurable(key: string): boolean {
  return mirror !== null && handled.has(key)
}

/** Told about every write made here (not those applied from another window). */
type WriteListener = (key: string, value: string | null) => void
const writeListeners = new Set<WriteListener>()

export function onDurableWrite(l: WriteListener): () => void {
  writeListeners.add(l)
  return () => writeListeners.delete(l)
}

/** Another window saved `key` (it is already in the backend): update the mirror only. */
export function applyExternalWrite(key: string, value: string | null): void {
  if (!isDurable(key) || !mirror) return
  if (value === null) mirror.delete(key)
  else mirror.set(key, value)
}

function track(p: Promise<void>, key: string): void {
  const done = p
    .catch((err: unknown) => {
      if (import.meta.env?.DEV) console.warn(`[durable] write ${key} failed`, err)
      emit('storage-failed', { key })
    })
    .finally(() => inFlight.delete(done))
  inFlight.add(done)
}

export function durableGet(key: string): string | null {
  return mirror?.get(key) ?? null
}

export function durableSet(key: string, value: string): void {
  if (!mirror || !backend) return
  mirror.set(key, value)
  track(backend.put(key, value), key)
  for (const l of writeListeners) l(key, value)
}

export function durableRemove(key: string): void {
  if (!mirror || !backend) return
  mirror.delete(key)
  track(backend.remove(key), key)
  for (const l of writeListeners) l(key, null)
}

/** Resolves once every write so far has reached the backend (or failed). */
export async function flushDurable(): Promise<void> {
  while (inFlight.size > 0) await Promise.all([...inFlight])
}

/**
 * Load `keys` into the mirror and start routing them here. Values still in
 * `legacy` (localStorage) and not yet in the backend are copied over first;
 * the localStorage copies are removed only after every copy succeeded.
 * When the backend already has a key, it wins. Returns whether durable
 * storage is now active; on any failure nothing changes.
 */
export async function loadDurable(b: DurableBackend, keys: readonly string[], legacy: LegacyStorage | null): Promise<boolean> {
  try {
    const stored = await b.loadAll(keys)
    const m = new Map<string, string>()
    const moved: string[] = []
    for (const key of keys) {
      let old: string | null = null
      try {
        old = legacy?.getItem(key) ?? null
      } catch {
        old = null
      }
      const kept = stored[key]
      if (typeof kept === 'string') {
        m.set(key, kept)
      } else if (old !== null) {
        await b.put(key, old)
        m.set(key, old)
      }
      if (old !== null) moved.push(key)
    }
    mirror = m
    handled = new Set(keys)
    backend = b
    for (const key of moved) {
      try {
        legacy?.removeItem(key)
      } catch {
        // A leftover copy is harmless: the backend wins from now on.
      }
    }
    return true
  } catch (err) {
    if (import.meta.env?.DEV) console.warn('[durable] load failed, staying on localStorage', err)
    return false
  }
}

/** Test helper: back to plain localStorage. */
export function resetDurable(): void {
  mirror = null
  handled = new Set()
  backend = null
  inFlight.clear()
}

/** In-memory backend (tests). */
export function memoryBackend(initial: Record<string, string> = {}): DurableBackend & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial))
  return {
    data,
    loadAll: async (keys) => Object.fromEntries(keys.filter((k) => data.has(k)).map((k) => [k, data.get(k)!])),
    put: async (k, v) => {
      data.set(k, v)
    },
    remove: async (k) => {
      data.delete(k)
    },
  }
}
