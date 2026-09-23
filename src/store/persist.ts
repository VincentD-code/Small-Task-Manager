import { createJSONStorage } from 'zustand/middleware'

function memoryStorage() {
  const map = new Map<string, string>()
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
    if (typeof localStorage !== 'undefined') return createJSONStorage(() => localStorage)
  } catch {
    // fall through to memory storage
  }
  return createJSONStorage(() => memoryStorage())
}

export function asRecord(v: unknown): Record<string, unknown> {
  return typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {}
}

export function toFiniteNumber(v: unknown, fallback: number): number {
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : fallback
}
