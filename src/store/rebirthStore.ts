import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Mutation, MutationTier, RealmRank, TreeStats } from '../types'
import { DEFAULT_SPECIES_ID, isValidSpeciesId } from '../lib/species'
import { calculateSpiritEssence } from '../engine/cultivation'
import { asRecord, localStorageJSON, toFiniteNumber } from './persist'

const VALID_TIERS = new Set<MutationTier>(['common', 'uncommon', 'rare', 'legendary', 'mythic'])

function sanitizeMutations(raw: unknown): Mutation[] {
  if (!Array.isArray(raw)) return []
  const out: Mutation[] = []
  for (const m of raw) {
    const r = asRecord(m)
    if (typeof r.id !== 'string' || !r.id || typeof r.name !== 'string') continue
    out.push({
      id: r.id,
      name: r.name,
      tier: VALID_TIERS.has(r.tier as MutationTier) ? (r.tier as MutationTier) : 'common',
      description: typeof r.description === 'string' ? r.description : '',
    })
  }
  return out
}

function sanitizeUpgrades(raw: unknown): Record<keyof TreeStats, number> {
  const base = zeroedUpgrades()
  const r = asRecord(raw)
  for (const k of Object.keys(base) as (keyof TreeStats)[]) {
    if (k in r) base[k] = Math.min(MAX_LEVELS[k], Math.max(0, Math.floor(toFiniteNumber(r[k], 0))))
  }
  return base
}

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

export const MAX_LEVELS: Record<keyof TreeStats, number> = {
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

export function getMaxLevel(stat: keyof TreeStats): number {
  return MAX_LEVELS[stat]
}

function zeroedUpgrades(): Record<keyof TreeStats, number> {
  return {
    realmCap: 0,
    qiAbsorption: 0,
    streakGrace: 0,
    subRealmGain: 0,
    mutationWeight: 0,
    insightRate: 0,
    luck: 0,
    rebirthEssence: 0,
    difficultyBonus: 0,
  }
}

export const useRebirthStore = create<RebirthStore>()(
  persist(
    (set, get) => ({
      count: 0,
      spiritEssence: 0,
      currentSpecies: DEFAULT_SPECIES_ID,
      currentMutations: [],
      statUpgrades: zeroedUpgrades(),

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
          highestRealm as RealmRank,
          get().count + 1,
          rebirthEssenceBonus,
        )
        set((state) => ({
          count: state.count + 1,
          spiritEssence: state.spiritEssence + essence,
        }))
      },

  setSpecies: (speciesId) => {
    if (!isValidSpeciesId(speciesId)) return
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
      storage: localStorageJSON(),
      version: 2,
      partialize: (s) => ({
        count: s.count,
        spiritEssence: s.spiritEssence,
        currentSpecies: s.currentSpecies,
        currentMutations: s.currentMutations,
        statUpgrades: s.statUpgrades,
      }),
      migrate: (persisted) => {
        const r = asRecord(persisted)
        const species = typeof r.currentSpecies === 'string' && isValidSpeciesId(r.currentSpecies)
          ? r.currentSpecies
          : DEFAULT_SPECIES_ID
        return {
          count: Math.max(0, Math.floor(toFiniteNumber(r.count, 0))),
          spiritEssence: Math.max(0, Math.floor(toFiniteNumber(r.spiritEssence, 0))),
          currentSpecies: species,
          currentMutations: sanitizeMutations(r.currentMutations),
          statUpgrades: sanitizeUpgrades(r.statUpgrades),
        } as RebirthStore
      },
    },
  ),
)
