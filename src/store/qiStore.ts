import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { QI_TYPE_NAMES } from '../lib/qi-types'
import { STORE_SCHEMA_VERSION, asRecord, clampInt, isNewerPersistedVersion, localStorageJSON } from './persist'

// Per-type ceiling: legit play accumulates hundreds at most; the cap only
// stops tampered saves from freezing getQiHistory (which expands counts).
const MAX_QI_COUNT = 100_000

interface QiStore {
  inventory: Record<string, number>
  addQiType: (type: string) => void
  releaseQi: (type: string, amount: number) => void
  releaseAll: () => void
  getTotalQiTypes: () => number
  getTopTypes: (n: number) => [string, number][]
  getQiHistory: () => string[]
}

const KNOWN_QI_TYPES = new Set(QI_TYPE_NAMES)

function zeroedInventory(): Record<string, number> {
  return Object.fromEntries(QI_TYPE_NAMES.map((name) => [name, 0]))
}

export function sanitizeInventory(raw: unknown): Record<string, number> {
  const base = zeroedInventory()
  const r = asRecord(raw)
  for (const name of QI_TYPE_NAMES) {
    if (name in r) base[name] = clampInt(r[name], 0, MAX_QI_COUNT, 0)
  }
  return base
}

export const useQiStore = create<QiStore>()(
  persist(
    (set, get) => ({
      inventory: zeroedInventory(),

      addQiType: (type) => {
        if (!KNOWN_QI_TYPES.has(type)) return
        set((state) => ({
          inventory: {
            ...state.inventory,
            [type]: Math.min(MAX_QI_COUNT, (state.inventory[type] ?? 0) + 1),
          },
        }))
      },

      releaseQi: (type, amount) => {
        if (!KNOWN_QI_TYPES.has(type)) return
        if (!Number.isInteger(amount) || amount <= 0) return
        set((state) => ({
          inventory: {
            ...state.inventory,
            [type]: Math.max(0, (state.inventory[type] ?? 0) - amount),
          },
        }))
      },

      releaseAll: () => {
        set({ inventory: zeroedInventory() })
      },

      getTotalQiTypes: () => {
        return Object.values(get().inventory).filter((v) => v > 0).length
      },

      getTopTypes: (n) => {
        return Object.entries(get().inventory)
          .filter(([, v]) => v > 0)
          .sort(([, a], [, b]) => b - a)
          .slice(0, n)
      },

      getQiHistory: () => {
        return Object.entries(get().inventory).flatMap(([name, count]) =>
          Array.from({ length: count }, () => name),
        )
      },
    }),
    {
      name: 'qi-store',
      storage: localStorageJSON(),
      version: STORE_SCHEMA_VERSION,
      partialize: (s) => ({ inventory: s.inventory }),
      migrate: (persisted, version) => {
        if (isNewerPersistedVersion(version)) return { inventory: sanitizeInventory(undefined) } as QiStore
        const r = asRecord(persisted)
        return { inventory: sanitizeInventory(r.inventory) } as QiStore
      },
    },
  ),
)
