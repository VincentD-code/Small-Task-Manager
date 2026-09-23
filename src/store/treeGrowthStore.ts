import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import {
  advanceTreeToStage,
  createNewTree,
  SCA_STEPS_PER_GROWTH,
  type TreeGrowthState,
} from '../engine/tree-growth'
import { useRebirthStore } from './rebirthStore'
import { SPECIES } from '../lib/species'

const VALID_SPECIES_IDS = new Set(SPECIES.map(s => s.id))

function sanitizeSpecies(id: string): string {
  return VALID_SPECIES_IDS.has(id) ? id : 'oak'
}

export interface ArchivedTree {
  seed: number
  generation: number
  species: string
  mutations: string[]
  nodes: { id: number; parentId: number | null; x: number; y: number; thickness: number }[]
  finalGrowthStage: number
  archivedAt: number
}

interface TreeGrowthStore {
  tree: TreeGrowthState | null
  archive: ArchivedTree[]
  generation: number
  advance: (species: string, targetStage: number, stepsPerStage?: number) => void
  archiveAndReset: (newSpecies: string) => void
  clear: () => void
}

const MAX_ARCHIVE = 12

export const useTreeGrowthStore = create<TreeGrowthStore>()(
  persist(
    (set, get) => ({
      tree: null,
      archive: [],
      generation: 0,

      advance: (species, targetStage, stepsPerStage = SCA_STEPS_PER_GROWTH) => {
        const safeSpecies = sanitizeSpecies(species)
        const safeTarget = Math.max(0, Math.min(10, Math.floor(targetStage)))
        const { tree } = get()
        const base = tree && tree.species === safeSpecies ? tree : createNewTree(safeSpecies)
        const grown = advanceTreeToStage(base, safeTarget, stepsPerStage)
        set({ tree: grown.state })
      },

      archiveAndReset: (newSpecies) => {
        const safeSpecies = sanitizeSpecies(newSpecies)
        const { tree, archive, generation } = get()
        const nextArchive = [...archive]

        if (tree && tree.nodes.length > 1) {
          const mutations = useRebirthStore.getState().currentMutations
          nextArchive.unshift({
            seed: tree.seed,
            generation,
            species: sanitizeSpecies(tree.species),
            mutations: mutations.map((m) => `${m.id}:${m.tier}`),
            nodes: tree.nodes.map((n) => ({
              id: n.id,
              parentId: n.parentId,
              x: n.x,
              y: n.y,
              thickness: n.thickness,
            })),
            finalGrowthStage: tree.growthStage,
            archivedAt: Date.now(),
          })
          if (nextArchive.length > MAX_ARCHIVE) nextArchive.length = MAX_ARCHIVE
        }

        set({ tree: createNewTree(safeSpecies), archive: nextArchive, generation: generation + 1 })
      },

      clear: () => set({ tree: null, archive: [], generation: 0 }),
    }),
    {
      name: 'tree-growth-store',
      storage: createJSONStorage(() => localStorage),
      version: 1,
    },
  ),
)