import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Mutation, MutationTier, RealmRank, TreeStats } from '../types'
import { DEFAULT_SPECIES_ID, isValidSpeciesId } from '../lib/species'
import { calculateSpiritEssence } from '../engine/cultivation'
import { STORE_SCHEMA_VERSION, asRecord, clampInt, isNewerPersistedVersion, isValidAmount, localStorageJSON, toFiniteNumber } from './persist'

const VALID_TIERS = new Set<MutationTier>(['common', 'uncommon', 'rare', 'legendary', 'mythic'])

export function sanitizeMutations(raw: unknown): Mutation[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: Mutation[] = []
  for (const m of raw) {
    const r = asRecord(m)
    if (typeof r.id !== 'string' || !r.id || typeof r.name !== 'string') continue
    if (seen.has(r.id)) continue
    seen.add(r.id)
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
  /** Cost is derived in-store from UPGRADE_BASE_COSTS — callers never set prices. */
  upgradeStat: (stat: keyof TreeStats) => boolean
  getUpgradeCost: (stat: keyof TreeStats) => number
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

/**
 * Base price per upgrade level, from docs/rebirth-system.md.
 * Cost for the next level = base * (currentLevel + 1).
 */
export const UPGRADE_BASE_COSTS: Record<keyof TreeStats, number> = {
  realmCap: 10,
  qiAbsorption: 15,
  streakGrace: 50,
  subRealmGain: 20,
  mutationWeight: 30,
  insightRate: 15,
  luck: 25,
  rebirthEssence: 40,
  difficultyBonus: 20,
}

export function getUpgradeCostForLevel(stat: keyof TreeStats, level: number): number {
  return UPGRADE_BASE_COSTS[stat] * (Math.max(0, Math.floor(level)) + 1)
}

// Ceilings against tampered saves; legit play never approaches these.
const MAX_REBIRTHS = 1_000_000
const MAX_ESSENCE = 1_000_000_000_000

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
        if (!isValidAmount(amount)) return
        set((state) => ({
          spiritEssence: Math.min(MAX_ESSENCE, Math.floor(state.spiritEssence + amount)),
        }))
      },

      spendSpiritEssence: (amount) => {
        if (!Number.isInteger(amount) || amount <= 0) return false
        const { spiritEssence } = get()
        if (spiritEssence < amount) return false
        set({ spiritEssence: spiritEssence - amount })
        return true
      },

      upgradeStat: (stat) => {
        let success = false
        set((state) => {
          if (state.statUpgrades[stat] >= MAX_LEVELS[stat]) return state
          const cost = getUpgradeCostForLevel(stat, state.statUpgrades[stat])
          if (state.spiritEssence < cost) return state
          success = true
          return {
            spiritEssence: state.spiritEssence - cost,
            statUpgrades: { ...state.statUpgrades, [stat]: state.statUpgrades[stat] + 1 },
          }
        })
        return success
      },

      getUpgradeCost: (stat) => {
        return getUpgradeCostForLevel(stat, get().statUpgrades[stat])
      },

      performRebirth: (highestRealm, rebirthEssenceBonus) => {
        if (!Number.isFinite(highestRealm) || !Number.isFinite(rebirthEssenceBonus)) return
        const essence = calculateSpiritEssence(
          highestRealm as RealmRank,
          get().count + 1,
          Math.max(0, rebirthEssenceBonus),
        )
        set((state) => ({
          count: Math.min(MAX_REBIRTHS, state.count + 1),
          spiritEssence: Math.min(MAX_ESSENCE, state.spiritEssence + essence),
        }))
      },

  setSpecies: (speciesId) => {
    if (!isValidSpeciesId(speciesId)) return
    set({ currentSpecies: speciesId })
  },

  setMutations: (mutations) => {
    set({ currentMutations: sanitizeMutations(mutations) })
  },

  getStatLevel: (stat) => {
    return get().statUpgrades[stat]
  },
    }),
    {
      name: 'rebirth-store',
      storage: localStorageJSON(),
      version: STORE_SCHEMA_VERSION,
      partialize: (s) => ({
        count: s.count,
        spiritEssence: s.spiritEssence,
        currentSpecies: s.currentSpecies,
        currentMutations: s.currentMutations,
        statUpgrades: s.statUpgrades,
      }),
      migrate: (persisted, version) => {
        if (isNewerPersistedVersion(version)) {
          return {
            count: 0,
            spiritEssence: 0,
            currentSpecies: DEFAULT_SPECIES_ID,
            currentMutations: [],
            statUpgrades: sanitizeUpgrades(undefined),
          } as RebirthStore
        }
        const r = asRecord(persisted)
        const species = typeof r.currentSpecies === 'string' && isValidSpeciesId(r.currentSpecies)
          ? r.currentSpecies
          : DEFAULT_SPECIES_ID
        return {
          count: clampInt(r.count, 0, MAX_REBIRTHS, 0),
          spiritEssence: clampInt(r.spiritEssence, 0, MAX_ESSENCE, 0),
          currentSpecies: species,
          currentMutations: sanitizeMutations(r.currentMutations),
          statUpgrades: sanitizeUpgrades(r.statUpgrades),
        } as RebirthStore
      },
    },
  ),
)
