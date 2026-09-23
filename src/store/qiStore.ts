import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { QI_TYPE_NAMES } from '../lib/qi-types'
import { asRecord, localStorageJSON, toFiniteNumber } from './persist'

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

function sanitizeInventory(raw: unknown): Record<string, number> {
  const base = zeroedInventory()
  const r = asRecord(raw)
  for (const name of QI_TYPE_NAMES) {
    if (name in r) base[name] = Math.max(0, Math.floor(toFiniteNumber(r[name], 0)))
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
            [type]: (state.inventory[type] ?? 0) + 1,
          },
        }))
      },

      releaseQi: (type, amount) => {
        set((state) => ({
          inventory: {
            ...state.inventory,
            [type]: Math.max(0, (state.inventory[type] ?? 0) - amount),
          },
        }))
      },

      releaseAll: () => {
        set((state) => {
          const cleared = zeroedInventory()
          for (const k of Object.keys(state.inventory)) {
            if (!(k in cleared)) cleared[k] = 0
          }
          return { inventory: cleared }
        })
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
      version: 2,
      partialize: (s) => ({ inventory: s.inventory }),
      migrate: (persisted) => {
        const r = asRecord(persisted)
        return { inventory: sanitizeInventory(r.inventory) } as QiStore
      },
    },
  ),
)
