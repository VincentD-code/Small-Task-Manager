import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import {
  advanceTreeToStage,
  createNewTree,
  SCA_STEPS_PER_GROWTH,
  type TreeGrowthState,
} from '../engine/tree-growth'
import { useRebirthStore } from './rebirthStore'

export interface ArchivedTree {
  seed: number
  generation: number
  species: string
  mutations: string[]
  nodes: { parentId: number | null; x: number; y: number; thickness: number }[]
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
        const { tree } = get()
        const base = tree && tree.species === species ? tree : createNewTree(species)
        const grown = advanceTreeToStage(base, targetStage, stepsPerStage)
        set({ tree: grown.state })
      },

      archiveAndReset: (newSpecies) => {
        const { tree, archive, generation } = get()
        const nextArchive = [...archive]

        if (tree && tree.nodes.length > 1) {
          const mutations = useRebirthStore.getState().currentMutations
          nextArchive.unshift({
            seed: tree.seed,
            generation,
            species: tree.species,
            mutations: mutations.map((m) => m.id),
            nodes: tree.nodes.map((n) => ({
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

        set({ tree: createNewTree(newSpecies), archive: nextArchive, generation: generation + 1 })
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