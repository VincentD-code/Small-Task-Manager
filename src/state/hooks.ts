import { useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { stageForPoints } from '../engine/fruits'
import { GROVE_SPECIES } from '../engine/pixel/recipes'
import { useFruitStore } from './fruitStore'
import { useTreeGrowthStore } from './treeGrowthStore'

/**
 * Everything history-based views need (stats, achievements, species
 * unlocks): the season's fruits plus every past season, the Grove's 12 and
 * the older ones kept without a tree (`seasons`, newest first). One
 * selector so the four views read the same fields the same way (I-C5).
 */
export function useHistory() {
  const fruits = useFruitStore((s) => s.fruits)
  const tree = useTreeGrowthStore(
    useShallow((s) => ({
      archive: s.archive,
      pastSeasons: s.pastSeasons,
      generation: s.generation,
      stage: stageForPoints(s.tree?.grownPoints ?? 0),
      species: s.tree?.species ?? GROVE_SPECIES,
      unlockedSpecies: s.unlockedSpecies,
    })),
  )
  const { archive, pastSeasons, ...rest } = tree
  const seasons = useMemo(() => [...archive, ...pastSeasons], [archive, pastSeasons])
  return { fruits, seasons, ...rest }
}
