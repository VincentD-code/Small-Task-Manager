import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { TaskFruit } from '../domain/types'
import { STORE_SCHEMA_VERSION, asRecord, isNewerPersistedVersion, localStorageJSON } from './persist'
import { clampDifficulty, earlierGrowth, fruitMinutes, sanitizeFruits } from '../domain/sanitize'

interface FruitStore {
  /** One entry per completion — repeats grow a new fruit each cycle. */
  fruits: TaskFruit[]
  /** Record a completion. Idempotent per completion id. */
  addFruit: (fruit: Omit<TaskFruit, 'id'> & { id?: string }) => void
  /** Honest un-complete: drop the latest fruit for this task only. */
  removeLatestForTask: (taskId: string) => void
  /** Undo of one completion: drop exactly this fruit. */
  removeFruit: (id: string) => void
  clear: () => void
}

/** The saved fruits, repaired (on every load). */
function readSaved(persisted: unknown): Pick<FruitStore, 'fruits'> {
  return { fruits: sanitizeFruits(asRecord(persisted).fruits) }
}

export function fruitIdFor(taskId: string, completedAt: string): string {
  return `${taskId}:${completedAt}`
}

export const useFruitStore = create<FruitStore>()(
  persist(
    (set, get) => ({
      fruits: [],

      addFruit: (fruit) => {
        const id = fruit.id ?? fruitIdFor(fruit.taskId, fruit.completedAt)
        // Idempotent per completion id. Same-ms re-completion is safe: the
        // un-complete in between removes the fruit and frees the id, so a
        // present id always means a duplicate delivery — drop it.
        if (get().fruits.some((f) => f.id === id)) return
        const clean: TaskFruit = {
          id,
          taskId: fruit.taskId,
          taskName: fruit.taskName?.trim() ? fruit.taskName : 'Untitled',
          difficulty: clampDifficulty(fruit.difficulty),
          completedAt: fruit.completedAt,
          ...fruitMinutes(fruit.minutes),
          ...earlierGrowth(fruit.grownEarlier),
        }
        set((state) => ({ fruits: [...state.fruits, clean] }))
      },

      removeLatestForTask: (taskId) => {
        const fruits = get().fruits
        // Latest by (completedAt, id) — array position can't be trusted
        // after restores, backdates, or out-of-order completions.
        let latestIdx = -1
        let latestKey = ''
        for (let i = 0; i < fruits.length; i++) {
          if (fruits[i].taskId !== taskId) continue
          const key = `${fruits[i].completedAt}|${fruits[i].id}`
          if (latestIdx === -1 || key > latestKey) {
            latestIdx = i
            latestKey = key
          }
        }
        if (latestIdx === -1) return
        set({ fruits: fruits.filter((_, i) => i !== latestIdx) })
      },

      removeFruit: (id) => set({ fruits: get().fruits.filter((f) => f.id !== id) }),

      clear: () => set({ fruits: [] }),
    }),
    {
      name: 'fruit-store',
      storage: localStorageJSON(),
      version: STORE_SCHEMA_VERSION,
      partialize: (s) => ({ fruits: s.fruits }),
      migrate: (persisted, version) => {
        if (isNewerPersistedVersion(version)) return { fruits: [] } as unknown as FruitStore
        return readSaved(persisted) as unknown as FruitStore
      },
      merge: (persisted, current) => (persisted === undefined ? current : { ...current, ...readSaved(persisted) }),
    },
  ),
)
