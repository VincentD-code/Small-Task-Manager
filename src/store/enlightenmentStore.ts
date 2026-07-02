import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'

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

export const useEnlightenmentStore = create<EnlightenmentStore>()(
  persist(
    (set, get) => ({
      points: 0,
      perkLevels: {},

      addPoints: (amount) => {
        set((state) => ({ points: state.points + amount }))
      },

      getPerkLevel: (id) => {
        return get().perkLevels[id] ?? 0
      },

      purchasePerk: (id) => {
        const perk = ENLIGHTENMENT_PERKS.find((p) => p.id === id)
        if (!perk) return false
        const currentLevel = get().perkLevels[id] ?? 0
        if (currentLevel >= perk.maxLevel) return false
        const cost = perk.costPerLevel * (currentLevel + 1)
        if (get().points < cost) return false
        set((state) => ({
          points: state.points - cost,
          perkLevels: { ...state.perkLevels, [id]: currentLevel + 1 },
        }))
        return true
      },
    }),
    {
      name: 'enlightenment-store',
      storage: createJSONStorage(() => localStorage),
    },
  ),
)

export function calculateEnlightenment(
  difficulty: number,
  streak: number,
  insightRate: number,
): number {
  return Math.floor(1 + streak * 0.1 + difficulty * 0.2 + insightRate * 0.5)
}
