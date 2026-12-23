import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Difficulty } from '../domain/types'
import type { TaskFruit } from '../engine/task-ornaments'
import { STORE_SCHEMA_VERSION, asRecord, isNewerPersistedVersion, localStorageJSON, toFiniteNumber } from './persist'

function clampDifficulty(n: unknown): Difficulty {
  const d = Math.floor(toFiniteNumber(n, 1))
  return (Math.min(10, Math.max(1, d)) || 1) as Difficulty
}

function sanitizeFruit(raw: unknown): TaskFruit | null {
  const r = asRecord(raw)
  if (typeof r.id !== 'string' || !r.id) return null
  if (typeof r.taskId !== 'string' || !r.taskId) return null
  return {
    id: r.id,
    taskId: r.taskId,
    taskName: typeof r.taskName === 'string' ? r.taskName : 'Untitled',
    difficulty: clampDifficulty(r.difficulty),
    completedAt: typeof r.completedAt === 'string' ? r.completedAt : new Date().toISOString(),
  }
}

interface FruitStore {
  /** One entry per completion — repeats grow a new fruit each cycle. */
  fruits: TaskFruit[]
  /** Record a completion. Idempotent per completion id. */
  addFruit: (fruit: Omit<TaskFruit, 'id'> & { id?: string }) => void
  /** Honest un-complete: drop the latest fruit for this task only. */
  removeLatestForTask: (taskId: string) => void
  clear: () => void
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

      clear: () => set({ fruits: [] }),
    }),
    {
      name: 'fruit-store',
      storage: localStorageJSON(),
      version: STORE_SCHEMA_VERSION,
      partialize: (s) => ({ fruits: s.fruits }),
      migrate: (persisted, version) => {
        if (isNewerPersistedVersion(version)) return { fruits: [] } as unknown as FruitStore
        const r = asRecord(persisted)
        const raw = Array.isArray(r.fruits) ? r.fruits : []
        return { fruits: raw.map(sanitizeFruit).filter((f): f is TaskFruit => f !== null) } as unknown as FruitStore
      },
    },
  ),
)
