import { createJSONStorage } from 'zustand/middleware'
import { asRecord } from '../domain/sanitize'
import { safeStorage } from '../platform/storage'

let readOnly = false
const readOnlyListeners = new Set<() => void>()

/**
 * True once a save from a NEWER app version was found (an old cached copy of
 * the app, or another window that has updated). The stores then stop saving,
 * so the newer data stays exactly as it is, and the app asks for a reload.
 */
export const isReadOnly = () => readOnly

export function subscribeReadOnly(l: () => void): () => void {
  readOnlyListeners.add(l)
  return () => readOnlyListeners.delete(l)
}

/** Test helper. */
export function resetReadOnly(): void {
  readOnly = false
}

function savedByNewerVersion(raw: string): boolean {
  try {
    return isNewerPersistedVersion(asRecord(JSON.parse(raw)).version)
  } catch {
    return false
  }
}

/**
 * Store storage: `safeStorage`, so the stores follow durable storage
 * (IndexedDB) once it is loaded and never throw on blocked storage. Data
 * from a newer version is neither read nor overwritten (see isReadOnly).
 */
export function localStorageJSON() {
  return createJSONStorage(() => ({
    getItem: (k: string) => {
      const raw = safeStorage.get(k)
      if (raw === null || !savedByNewerVersion(raw)) return raw
      readOnly = true
      for (const l of readOnlyListeners) l()
      return null
    },
    setItem: (k: string, v: string) => {
      if (!readOnly) safeStorage.set(k, v)
    },
    removeItem: (k: string) => {
      if (!readOnly) safeStorage.remove(k)
    },
  }))
}

// Repair helpers live in the domain; re-exported for the stores.
export { MAX_JSON_FILE_BYTES, asRecord, asRecords, clampDifficulty, clampInt, toFiniteNumber } from '../domain/sanitize'


/**
 * Shared persist schema version for all stores. Bump atomically (all stores
 * at once) so backup/restore snapshots stay coherent across keys.
 */
export const STORE_SCHEMA_VERSION = 15

/**
 * True when a persisted payload claims a NEWER schema than this app build.
 * Callers must refuse (return defaults) instead of `asRecord`-parsing unknown
 * shapes — silently accepting downgrades corrupts state.
 */
export function isNewerPersistedVersion(version: unknown): boolean {
  return typeof version === 'number' && Number.isFinite(version) && version > STORE_SCHEMA_VERSION
}
