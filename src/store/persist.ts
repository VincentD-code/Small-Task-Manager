import { createJSONStorage } from 'zustand/middleware'

let sharedMemoryStore: Map<string, string> | null = null

function memoryStorage() {
  // Singleton: zustand may invoke the factory more than once, and every
  // store in the app must see the same fallback map.
  if (!sharedMemoryStore) sharedMemoryStore = new Map<string, string>()
  const map = sharedMemoryStore
  return {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => {
      map.set(k, v)
    },
    removeItem: (k: string) => {
      map.delete(k)
    },
  }
}

/** localStorage JSON storage with in-memory fallback (SSR / tests without DOM). */
export function localStorageJSON() {
  try {
    if (typeof localStorage !== 'undefined' && localStorage.getItem('__probe__') !== '__throws__') {
      return createJSONStorage(() => localStorage)
    }
  } catch {
    // fall through to memory storage
  }
  return createJSONStorage(() => memoryStorage())
}

/** Probe for tests: clears the shared in-memory fallback. */
export function clearMemoryStorage(): void {
  sharedMemoryStore?.clear()
}

export function asRecord(v: unknown): Record<string, unknown> {
  return typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {}
}

export function toFiniteNumber(v: unknown, fallback: number): number {
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : fallback
}

/** Integer clamp with fallback for non-finite input. */
export function clampInt(v: unknown, min: number, max: number, fallback: number): number {
  return Math.min(max, Math.max(min, Math.floor(toFiniteNumber(v, fallback))))
}

/** True for finite numbers >= 0 (usable as a currency/amount delta). */
export function isValidAmount(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0
}

/**
 * Shared persist schema version for all stores. Bump atomically (all stores
 * at once) so backup/restore snapshots stay coherent across keys.
 */
export const STORE_SCHEMA_VERSION = 4

/**
 * True when a persisted payload claims a NEWER schema than this app build.
 * Callers must refuse (return defaults) instead of `asRecord`-parsing unknown
 * shapes — silently accepting downgrades corrupts state.
 */
export function isNewerPersistedVersion(version: unknown): boolean {
  return typeof version === 'number' && Number.isFinite(version) && version > STORE_SCHEMA_VERSION
}
