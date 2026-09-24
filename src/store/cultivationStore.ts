import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { MAX_REALM_RANK, toRealmRank, type CultivationProgress, type TreeStage } from '../types'
import { SUB_LEVELS_PER_REALM, canBreakthrough, calculateTreeStage } from '../engine/cultivation'
import { STORE_SCHEMA_VERSION, asRecord, clampInt, isNewerPersistedVersion, isValidAmount, localStorageJSON } from './persist'

// Hard ceilings: legit endgame values are far below these (cap 70 needs
// ~7.9M total Qi; capacity at rank 70 is ~789k). They exist only to stop
// corrupt/tampered saves from freezing the UI in expensive math.
const MAX_CAP = MAX_REALM_RANK
const MAX_CAPACITY = 100_000_000
const MAX_QI = 1_000_000_000

export function sanitizeProgress(raw: unknown): CultivationProgress {
  const d = makeDefaultProgress()
  const r = asRecord(raw)
  const capacity = clampInt(r.dantianCapacity, 1, MAX_CAPACITY, d.dantianCapacity)
  return {
    realmRank: toRealmRank(clampInt(r.realmRank, 0, MAX_REALM_RANK, d.realmRank)),
    subLevel: clampInt(r.subLevel, 0, SUB_LEVELS_PER_REALM - 1, 0),
    dantianQi: Math.min(clampInt(r.dantianQi, 0, MAX_QI, 0), capacity),
    dantianCapacity: capacity,
    currentCap: clampInt(r.currentCap, 1, MAX_CAP, d.currentCap),
    cycleQi: clampInt(r.cycleQi, 0, MAX_QI, 0),
  }
}

interface CultivationStore {
  progress: CultivationProgress
  addQi: (amount: number) => void
  /** Cycle-only gain (tree progress) when the dantian is already full. */
  addCycleQi: (amount: number) => void
  breakthrough: () => boolean
  setCap: (newCap: number) => void
  resetCultivation: (newCap: number) => void
  getTreeStage: () => TreeStage
}

function makeDefaultProgress(): CultivationProgress {
  return {
    realmRank: toRealmRank(0),
    subLevel: 0,
    dantianQi: 0,
    dantianCapacity: 1000,
    currentCap: 1,
    cycleQi: 0,
  }
}

export const useCultivationStore = create<CultivationStore>()(
  persist(
    (set, get) => ({
      progress: makeDefaultProgress(),

      addQi: (amount) => {
        if (!isValidAmount(amount)) return
        // 2-decimal precision: keeps fractional gains (0.1/s passive × flow
        // multipliers) exact without float dust in the UI.
        const round2 = (n: number) => Math.round(n * 100) / 100
        set((state) => ({
          progress: {
            ...state.progress,
            dantianQi: Math.min(round2(state.progress.dantianQi + amount), state.progress.dantianCapacity),
            cycleQi: Math.min(round2(state.progress.cycleQi + amount), MAX_QI),
          },
        }))
      },

      addCycleQi: (amount) => {
        if (!isValidAmount(amount)) return
        const round2 = (n: number) => Math.round(n * 100) / 100
        set((state) => ({
          progress: {
            ...state.progress,
            cycleQi: Math.min(round2(state.progress.cycleQi + amount), MAX_QI),
          },
        }))
      },

      breakthrough: () => {
        const { progress } = get()
        if (!canBreakthrough(progress.dantianQi, progress.dantianCapacity)) return false
        if (progress.realmRank >= progress.currentCap) return false

        const cappedRank = Math.min(progress.realmRank + 1, progress.currentCap, MAX_REALM_RANK)
        const newRank = toRealmRank(cappedRank)
        const newSub = (progress.subLevel + 1) % SUB_LEVELS_PER_REALM
        const newCapacity = Math.min(MAX_CAPACITY, Math.floor(progress.dantianCapacity * 1.1))
        // Carry overflow into the next dantian instead of discarding it.
        const overflow = Math.max(0, Math.round((progress.dantianQi - progress.dantianCapacity) * 100) / 100)

        set({
          progress: {
            ...progress,
            realmRank: newRank,
            subLevel: newSub,
            dantianQi: Math.min(overflow, newCapacity),
            dantianCapacity: newCapacity,
          },
        })
        return true
      },

  setCap: (newCap) => {
    if (!Number.isFinite(newCap)) return
    const safe = clampInt(newCap, 1, MAX_CAP, 1)
    set((state) => ({
      progress: { ...state.progress, currentCap: safe },
    }))
  },

  resetCultivation: (newCap) => {
    if (!Number.isFinite(newCap)) return
    set({
      progress: { ...makeDefaultProgress(), currentCap: clampInt(newCap, 1, MAX_CAP, 1) },
    })
  },

      getTreeStage: () => {
        const { progress } = get()
        return calculateTreeStage(progress.cycleQi, progress.currentCap)
      },
    }),
    {
      name: 'cultivation-store',
      storage: localStorageJSON(),
      version: STORE_SCHEMA_VERSION,
      partialize: (s) => ({ progress: s.progress }),
      migrate: (persisted, version) => {
        if (isNewerPersistedVersion(version)) return { progress: makeDefaultProgress() } as CultivationStore
        const r = asRecord(persisted)
        return { progress: sanitizeProgress(r.progress) } as CultivationStore
      },
    },
  ),
)
