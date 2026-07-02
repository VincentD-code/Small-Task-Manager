import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import type { CultivationProgress, RealmRank } from '../types'
import { canBreakthrough, calculateTreeStage } from '../engine/cultivation'

interface CultivationStore {
  progress: CultivationProgress
  addQi: (amount: number) => void
  breakthrough: () => boolean
  setCap: (newCap: number) => void
  resetCultivation: (newCap: number) => void
  getTreeStage: () => number
}

const DEFAULT_PROGRESS: CultivationProgress = {
  realmRank: 0,
  subLevel: 0,
  dantianQi: 0,
  dantianCapacity: 1000,
  currentCap: 1,
  cycleQi: 0,
}

export const useCultivationStore = create<CultivationStore>()(
  persist(
    (set, get) => ({
      progress: DEFAULT_PROGRESS,

      addQi: (amount) => {
        set((state) => ({
          progress: {
            ...state.progress,
            dantianQi: Math.min(state.progress.dantianQi + amount, state.progress.dantianCapacity),
            cycleQi: state.progress.cycleQi + amount,
          },
        }))
      },

      breakthrough: () => {
        const { progress } = get()
        if (!canBreakthrough(progress.dantianQi, progress.dantianCapacity)) return false
        if (progress.realmRank >= progress.currentCap) return false

        const newRank = (progress.realmRank + 1) as RealmRank
        const newSub = (progress.subLevel + 1) % 10

        set({
          progress: {
            ...progress,
            realmRank: newRank > progress.currentCap ? progress.currentCap : newRank,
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
      progress: { ...DEFAULT_PROGRESS, currentCap: newCap },
    })
  },

      getTreeStage: () => {
        const { progress } = get()
        return calculateTreeStage(progress.cycleQi, progress.currentCap)
      },
    }),
    {
      name: 'cultivation-store',
      storage: createJSONStorage(() => localStorage),
    },
  ),
)
