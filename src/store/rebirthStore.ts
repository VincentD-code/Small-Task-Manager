import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import type { Mutation, TreeStats } from '../types'
import { DEFAULT_SPECIES_ID } from '../lib/species'

interface RebirthStore {
  count: number
  spiritEssence: number
  currentSpecies: string
  currentMutations: Mutation[]
  statUpgrades: Record<keyof TreeStats, number>
  addSpiritEssence: (amount: number) => void
  spendSpiritEssence: (amount: number) => boolean
  upgradeStat: (stat: keyof TreeStats, cost: number) => boolean
  performRebirth: (highestRealm: number, rebirthEssenceBonus: number) => void
  setSpecies: (speciesId: string) => void
  setMutations: (mutations: Mutation[]) => void
  getStatLevel: (stat: keyof TreeStats) => number
}

const MAX_LEVELS: Record<keyof TreeStats, number> = {
  realmCap: 20,
  qiAbsorption: 20,
  streakGrace: 10,
  subRealmGain: 15,
  mutationWeight: 15,
  insightRate: 20,
  luck: 15,
  rebirthEssence: 10,
  difficultyBonus: 15,
}

export const useRebirthStore = create<RebirthStore>()(
  persist(
    (set, get) => ({
      count: 0,
      spiritEssence: 0,
      currentSpecies: DEFAULT_SPECIES_ID,
      currentMutations: [],
      statUpgrades: {
        realmCap: 0,
        qiAbsorption: 0,
        streakGrace: 0,
        subRealmGain: 0,
        mutationWeight: 0,
        insightRate: 0,
        luck: 0,
        rebirthEssence: 0,
        difficultyBonus: 0,
      },

      addSpiritEssence: (amount) => {
        set((state) => ({ spiritEssence: state.spiritEssence + amount }))
      },

      spendSpiritEssence: (amount) => {
        const { spiritEssence } = get()
        if (spiritEssence < amount) return false
        set({ spiritEssence: spiritEssence - amount })
        return true
      },

      upgradeStat: (stat, cost) => {
        const { statUpgrades, spendSpiritEssence } = get()
        if (statUpgrades[stat] >= MAX_LEVELS[stat]) return false
        if (!spendSpiritEssence(cost)) return false
        set((state) => ({
          statUpgrades: { ...state.statUpgrades, [stat]: state.statUpgrades[stat] + 1 },
        }))
        return true
      },

      performRebirth: (highestRealm, rebirthEssenceBonus) => {
        const base = 10
        const realmFactor = highestRealm / 70
        const countFactor = Math.max(1, get().count + 1)
        const essence = Math.floor(base * realmFactor * countFactor * (1 + rebirthEssenceBonus))
        set((state) => ({
          count: state.count + 1,
          spiritEssence: state.spiritEssence + essence,
        }))
      },

  setSpecies: (speciesId) => {
    set({ currentSpecies: speciesId })
  },

  setMutations: (mutations) => {
    set({ currentMutations: mutations })
  },

  getStatLevel: (stat) => {
    return get().statUpgrades[stat]
  },
    }),
    {
      name: 'rebirth-store',
      storage: createJSONStorage(() => localStorage),
    },
  ),
)
