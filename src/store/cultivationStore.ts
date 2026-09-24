import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { MAX_REALM_RANK, toRealmRank, type CultivationProgress } from '../types'
import { SUB_LEVELS_PER_REALM, calculateTreeStage, canBreakthrough, capacityAtRank, cycleQiFactor } from '../engine/cultivation'
import { sublevelsForRank } from '../lib/realms'
import { STORE_SCHEMA_VERSION, asRecord, clampInt, isNewerPersistedVersion, isValidAmount, localStorageJSON } from './persist'
import { useRebirthStore } from './rebirthStore'
import { useTreeGrowthStore } from './treeGrowthStore'

// Hard ceilings: legit endgame values are far below these (cap 70 needs
// ~7.9M total Qi; capacity at rank 70 is ~789k). They exist only to stop
// corrupt/tampered saves from freezing the UI in expensive math.
// (Capacity ceiling lives in capacityAtRank in the engine.)
const MAX_CAP = MAX_REALM_RANK
const MAX_QI = 1_000_000_000

export function sanitizeProgress(raw: unknown): CultivationProgress {
  const d = makeDefaultProgress()
  const r = asRecord(raw)
  const realmRank = toRealmRank(clampInt(r.realmRank, 0, MAX_REALM_RANK, d.realmRank))
  // Recompute-wins: capacity is a pure function of rank, so tampered/legacy
  // values self-heal to the unified trajectory instead of persisting divergence.
  const capacity = capacityAtRank(realmRank)
  return {
    realmRank,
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

/**
 * Event-driven tree growth: every Qi write that moves the Attunement stage
 * nudges the tree, instead of growth living in the Pixi render effect.
 * Lazy getState() keeps the store DAG acyclic (cultivation → tree →
 * {rebirth, collection}); guarded so passive ticks cost one comparison when
 * nothing changed; never throws into Qi income.
 */
function requestTreeGrowth(): void {
  try {
    const progress = useCultivationStore.getState().progress
    const stage = calculateTreeStage(progress.cycleQi, progress.currentCap)
    if (!(stage > 0)) return
    const species = useRebirthStore.getState().currentSpecies
    const trees = useTreeGrowthStore.getState()
    if (trees.tree && trees.tree.species === species && trees.tree.growthStage >= stage) return
    trees.advance(species, stage)
  } catch {
    // never break Qi income on growth issues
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
            // Diminishing tree credit as Attunement fills (see cycleQiFactor).
            cycleQi: Math.min(round2(state.progress.cycleQi + amount * cycleQiFactor(state.progress.cycleQi, state.progress.currentCap)), MAX_QI),
          },
        }))
        requestTreeGrowth()
      },

      addCycleQi: (amount) => {
        if (!isValidAmount(amount)) return
        const round2 = (n: number) => Math.round(n * 100) / 100
        set((state) => ({
          progress: {
            ...state.progress,
            cycleQi: Math.min(round2(state.progress.cycleQi + amount * cycleQiFactor(state.progress.cycleQi, state.progress.currentCap)), MAX_QI),
          },
        }))
        requestTreeGrowth()
      },

      breakthrough: () => {
        const { progress } = get()
        if (!canBreakthrough(progress.dantianQi, progress.dantianCapacity)) return false
        if (progress.realmRank >= progress.currentCap) return false

        // Sublevels are real: leaving a rank takes sublevelsForRank(rank)
        // breakthroughs (Body Tempering's 9 layers → 3, 3-stage realms → 1).
        // subLevel counts completed breakthroughs in the current rank.
        const required = sublevelsForRank(progress.realmRank)
        const willWrap = progress.subLevel + 1 >= required
        const cappedRank = willWrap ? Math.min(progress.realmRank + 1, progress.currentCap, MAX_REALM_RANK) : progress.realmRank
        const newRank = toRealmRank(cappedRank)
        const newSub = willWrap ? 0 : progress.subLevel + 1
        // Unified trajectory: recomputed from rank so a diverged (tampered or
        // legacy) capacity self-heals instead of drifting from the denominator.
        const newCapacity = capacityAtRank(cappedRank)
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
