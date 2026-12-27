import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { ACHIEVEMENT_IDS } from '../domain/achievements'
import { STORE_SCHEMA_VERSION, asRecord, isNewerPersistedVersion, localStorageJSON } from './persist'

/** id → ISO unlock time. Known ids only; valid dates only. */
export function sanitizeUnlocks(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [id, at] of Object.entries(asRecord(raw))) {
    if (!ACHIEVEMENT_IDS.has(id) || typeof at !== 'string' || !Number.isFinite(Date.parse(at))) continue
    out[id] = at
  }
  return out
}

/** The saved unlocks, repaired (on every load). */
function readSaved(persisted: unknown): Pick<AchievementStore, 'unlocked'> {
  return { unlocked: sanitizeUnlocks(asRecord(persisted).unlocked) }
}

interface AchievementStore {
  unlocked: Record<string, string>
  /** Record achievements met now; returns the newly unlocked ids. Monotonic. */
  record: (ids: readonly string[], at?: string) => string[]
  clear: () => void
}

export const useAchievementStore = create<AchievementStore>()(
  persist(
    (set, get) => ({
      unlocked: {},
      record: (ids, at = new Date().toISOString()) => {
        const current = get().unlocked
        const added = [...new Set(ids)].filter((id) => ACHIEVEMENT_IDS.has(id) && !(id in current))
        if (added.length > 0) set({ unlocked: { ...current, ...Object.fromEntries(added.map((id) => [id, at])) } })
        return added
      },
      clear: () => set({ unlocked: {} }),
    }),
    {
      name: 'achievement-store',
      storage: localStorageJSON(),
      version: STORE_SCHEMA_VERSION,
      partialize: (s) => ({ unlocked: s.unlocked }),
      migrate: (persisted, version) => {
        if (isNewerPersistedVersion(version)) return { unlocked: {} } as unknown as AchievementStore
        return readSaved(persisted) as unknown as AchievementStore
      },
      merge: (persisted, current) => (persisted === undefined ? current : { ...current, ...readSaved(persisted) }),
    },
  ),
)
