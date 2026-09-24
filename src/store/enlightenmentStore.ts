import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { STORE_SCHEMA_VERSION, asRecord, clampInt, isNewerPersistedVersion, isValidAmount, localStorageJSON, toFiniteNumber } from './persist'

const MAX_POINTS = 1_000_000_000

export interface EnlightenmentPerk {
  id: string
  name: string
  description: string
  maxLevel: number
  costPerLevel: number
}

export const ENLIGHTENMENT_PERKS: EnlightenmentPerk[] = [
  {
    id: 'streak_insight',
    name: 'Streak Insight',
    description: 'Shows current streak on each task card',
    maxLevel: 1,
    costPerLevel: 5,
  },
  {
    id: 'qi_vision',
    name: 'Qi Vision',
    description: 'Shows elemental Qi drop chance when completing tasks',
    maxLevel: 1,
    costPerLevel: 10,
  },
  {
    id: 'mutation_foresight',
    name: 'Mutation Foresight',
    description: 'Shows predicted elemental affinity before rebirth',
    maxLevel: 1,
    costPerLevel: 20,
  },
  {
    id: 'efficient_flow',
    name: 'Efficient Flow',
    description: '+5% Qi from all sources per level',
    maxLevel: 3,
    costPerLevel: 15,
  },
]

interface EnlightenmentStore {
  points: number
  perkLevels: Record<string, number>
  addPoints: (amount: number) => void
  getPerkLevel: (id: string) => number
  purchasePerk: (id: string) => boolean
}

function sanitizePerkLevels(raw: unknown): Record<string, number> {
  const r = asRecord(raw)
  const out: Record<string, number> = {}
  for (const perk of ENLIGHTENMENT_PERKS) {
    if (perk.id in r) {
      out[perk.id] = Math.min(perk.maxLevel, Math.max(0, Math.floor(toFiniteNumber(r[perk.id], 0))))
    }
  }
  return out
}

export const useEnlightenmentStore = create<EnlightenmentStore>()(
  persist(
    (set, get) => ({
      points: 0,
      perkLevels: {},

      addPoints: (amount) => {
        if (!isValidAmount(amount)) return
        set((state) => ({ points: Math.min(MAX_POINTS, Math.floor(state.points + amount)) }))
      },

      getPerkLevel: (id) => {
        return get().perkLevels[id] ?? 0
      },

      purchasePerk: (id) => {
        const perk = ENLIGHTENMENT_PERKS.find((p) => p.id === id)
        if (!perk) return false
        let success = false
        set((state) => {
          const currentLevel = state.perkLevels[id] ?? 0
          if (currentLevel >= perk.maxLevel) return state
          const cost = perk.costPerLevel * (currentLevel + 1)
          if (state.points < cost) return state
          success = true
          return {
            points: state.points - cost,
            perkLevels: { ...state.perkLevels, [id]: currentLevel + 1 },
          }
        })
        return success
      },
    }),
    {
      name: 'enlightenment-store',
      storage: localStorageJSON(),
      version: STORE_SCHEMA_VERSION,
      partialize: (s) => ({ points: s.points, perkLevels: s.perkLevels }),
      migrate: (persisted, version) => {
        if (isNewerPersistedVersion(version)) return { points: 0, perkLevels: sanitizePerkLevels(undefined) } as EnlightenmentStore
        const r = asRecord(persisted)
        return {
          points: clampInt(r.points, 0, MAX_POINTS, 0),
          perkLevels: sanitizePerkLevels(r.perkLevels),
        } as EnlightenmentStore
      },
    },
  ),
)

/**
 * Enlightenment gain: base from difficulty/streak, multiplied by insight.
 * insightLevels is the effective level (upgrades + species bonus, floored
 * at 0): +5% gain per level, per docs/rebirth-system.md.
 */
export function calculateEnlightenment(
  difficulty: number,
  streak: number,
  insightLevels: number,
): number {
  const safeDifficulty = Math.min(10, Math.max(1, Math.floor(toFiniteNumber(difficulty, 1))))
  const safeStreak = Math.max(0, Math.floor(toFiniteNumber(streak, 0)))
  const safeInsight = Math.max(0, Math.floor(toFiniteNumber(insightLevels, 0)))
  const base = 1 + safeStreak * 0.1 + safeDifficulty * 0.2
  return Math.floor(base * (1 + 0.05 * safeInsight))
}

/** +5% Qi from all sources per Efficient Flow level. */
export function getQiGainMultiplier(): number {
  try {
    const levels = useEnlightenmentStore.getState().perkLevels['efficient_flow'] ?? 0
    return 1 + 0.05 * Math.max(0, Math.floor(levels))
  } catch {
    return 1
  }
}
