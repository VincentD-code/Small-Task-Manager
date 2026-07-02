import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import type { CollectionCategory, CollectionEntry } from '../types'

interface CollectionStore {
  entries: CollectionEntry[]
  unlock: (category: CollectionCategory, itemId: string) => void
  isUnlocked: (category: CollectionCategory, itemId: string) => boolean
  getCount: (category: CollectionCategory) => number
  getAllCount: () => number
}

export const useCollectionStore = create<CollectionStore>()(
  persist(
    (set, get) => ({
      entries: [],

      unlock: (category, itemId) => {
        const { entries } = get()
        const already = entries.some((e) => e.category === category && e.itemId === itemId)
        if (already) return
        set({
          entries: [
            ...entries,
            { category, itemId, unlockedAt: new Date().toISOString() },
          ],
        })
      },

      isUnlocked: (category, itemId) => {
        return get().entries.some((e) => e.category === category && e.itemId === itemId)
      },

      getCount: (category) => {
        return get().entries.filter((e) => e.category === category).length
      },

      getAllCount: () => {
        return get().entries.length
      },
    }),
    {
      name: 'collection-store',
      storage: createJSONStorage(() => localStorage),
    },
  ),
)
