import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { CollectionCategory, CollectionEntry } from '../types'
import { STORE_SCHEMA_VERSION, asRecord, isNewerPersistedVersion, localStorageJSON } from './persist'

const VALID_CATEGORIES = new Set<CollectionCategory>([
  'species', 'mutations', 'flowers', 'leaves', 'fruits', 'relics', 'titles', 'achievements', 'qi_types',
])

function sanitizeEntries(raw: unknown): CollectionEntry[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: CollectionEntry[] = []
  for (const e of raw) {
    const r = asRecord(e)
    if (!VALID_CATEGORIES.has(r.category as CollectionCategory)) continue
    if (typeof r.itemId !== 'string' || !r.itemId) continue
    const key = `${r.category}:${r.itemId}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push({
      category: r.category as CollectionCategory,
      itemId: r.itemId,
      unlockedAt: typeof r.unlockedAt === 'string' ? r.unlockedAt : new Date().toISOString(),
    })
  }
  return out
}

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
        if (!VALID_CATEGORIES.has(category) || !itemId) return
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
      storage: localStorageJSON(),
      version: STORE_SCHEMA_VERSION,
      partialize: (s) => ({ entries: s.entries }),
      migrate: (persisted, version) => {
        if (isNewerPersistedVersion(version)) return { entries: [] } as CollectionStore
        const r = asRecord(persisted)
        return { entries: sanitizeEntries(r.entries) } as CollectionStore
      },
    },
  ),
)
