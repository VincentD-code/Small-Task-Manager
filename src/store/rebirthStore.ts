import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import type { Mutation, TreeStats } from '../types'
import { DEFAULT_SPECIES_ID, SPECIES } from '../lib/species'
import { calculateSpiritEssence } from '../engine/cultivation'

const VALID_SPECIES = new Set(SPECIES.map(s => s.id))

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
        let success = false
        set((state) => {
          if (state.statUpgrades[stat] >= MAX_LEVELS[stat]) return state
          if (state.spiritEssence < cost) return state
          success = true
          return {
            spiritEssence: state.spiritEssence - cost,
            statUpgrades: { ...state.statUpgrades, [stat]: state.statUpgrades[stat] + 1 },
          }
        })
        return success
      },

      performRebirth: (highestRealm, rebirthEssenceBonus) => {
        const essence = calculateSpiritEssence(
          Math.max(0, Math.floor(highestRealm)),
          get().count + 1,
          rebirthEssenceBonus,
        )
        set((state) => ({
          count: state.count + 1,
          spiritEssence: state.spiritEssence + essence,
        }))
      },

  setSpecies: (speciesId) => {
    if (!VALID_SPECIES.has(speciesId)) return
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
      version: 1,
    },
  ),
)
