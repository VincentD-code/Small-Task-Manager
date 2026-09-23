import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { MAX_REALM_RANK, toRealmRank, type CultivationProgress, type TreeStage } from '../types'
import { SUB_LEVELS_PER_REALM, canBreakthrough, calculateTreeStage } from '../engine/cultivation'
import { asRecord, localStorageJSON, toFiniteNumber } from './persist'

function sanitizeProgress(raw: unknown): CultivationProgress {
  const d = makeDefaultProgress()
  const r = asRecord(raw)
  return {
    realmRank: toRealmRank(toFiniteNumber(r.realmRank, d.realmRank)),
    subLevel: Math.max(0, Math.floor(toFiniteNumber(r.subLevel, 0))),
    dantianQi: Math.max(0, toFiniteNumber(r.dantianQi, 0)),
    dantianCapacity: Math.max(1, Math.floor(toFiniteNumber(r.dantianCapacity, d.dantianCapacity))),
    currentCap: Math.max(1, Math.floor(toFiniteNumber(r.currentCap, d.currentCap))),
    cycleQi: Math.max(0, toFiniteNumber(r.cycleQi, 0)),
  }
}

interface CultivationStore {
  progress: CultivationProgress
  addQi: (amount: number) => void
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
        set((state) => ({
          progress: {
            ...state.progress,
            dantianQi: Math.min(Math.round((state.progress.dantianQi + amount) * 10) / 10, state.progress.dantianCapacity),
            cycleQi: Math.round((state.progress.cycleQi + amount) * 10) / 10,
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

        set({
          progress: {
            ...progress,
            realmRank: newRank,
            subLevel: newSub,
            dantianQi: 0,
            dantianCapacity: Math.floor(progress.dantianCapacity * 1.1),
          },
        })
        return true
      },

  setCap: (newCap) => {
    set((state) => ({
      progress: { ...state.progress, currentCap: newCap },
    }))
  },

  resetCultivation: (newCap) => {
    set({
      progress: { ...makeDefaultProgress(), currentCap: Math.max(1, Math.floor(newCap)) },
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
      version: 2,
      partialize: (s) => ({ progress: s.progress }),
      migrate: (persisted) => {
        const r = asRecord(persisted)
        return { progress: sanitizeProgress(r.progress) } as CultivationStore
      },
    },
  ),
)
