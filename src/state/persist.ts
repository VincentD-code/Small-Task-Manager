import { createJSONStorage } from 'zustand/middleware'
import { safeStorage } from '../platform/storage'

/**
 * Store storage: `safeStorage`, so the stores follow durable storage
 * (IndexedDB) once it is loaded and never throw on blocked storage.
 */
export function localStorageJSON() {
  return createJSONStorage(() => ({
    getItem: (k: string) => safeStorage.get(k),
    setItem: (k: string, v: string) => {
      safeStorage.set(k, v)
    },
    removeItem: (k: string) => safeStorage.remove(k),
  }))
}

// Repair helpers live in the domain; re-exported for the stores.
export { MAX_JSON_FILE_BYTES, asRecord, clampDifficulty, clampInt, toFiniteNumber } from '../domain/sanitize'


/**
 * Shared persist schema version for all stores. Bump atomically (all stores
 * at once) so backup/restore snapshots stay coherent across keys.
 */
export const STORE_SCHEMA_VERSION = 12

/**
 * True when a persisted payload claims a NEWER schema than this app build.
 * Callers must refuse (return defaults) instead of `asRecord`-parsing unknown
 * shapes — silently accepting downgrades corrupts state.
 */
export function isNewerPersistedVersion(version: unknown): boolean {
  return typeof version === 'number' && Number.isFinite(version) && version > STORE_SCHEMA_VERSION
}
