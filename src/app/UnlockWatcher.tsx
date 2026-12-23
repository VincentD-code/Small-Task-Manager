import { useEffect, useMemo } from 'react'
import { useFruitStore } from '../state/fruitStore'
import { useTreeGrowthStore } from '../state/treeGrowthStore'
import { useTaskStore } from '../state/taskStore'
import { useAchievementStore } from '../state/achievementStore'
import { achievementContextFrom, achievementName, evaluateAchievements } from '../domain/achievements'
import { emit } from '../platform/events'
import { evaluateUnlocks, SPECIES_LADDER, speciesName, unlockContextFrom } from '../domain/species-unlocks'

function listText(names: string[]): string {
  return names.length <= 3 ? names.join(', ') : `${names.slice(0, 3).join(', ')} and ${names.length - 3} more`
}

/**
 * App-wide unlock bookkeeping (mounted once in App, independent of the
 * active tab): records milestone species unlocks and achievements as
 * history changes, and announces new ones through the `unlocked` event
 * (toast + fanfare, see effects.ts). Renders nothing.
 */
export function UnlockWatcher() {
  const fruits = useFruitStore((s) => s.fruits)
  const archive = useTreeGrowthStore((s) => s.archive)
  const generation = useTreeGrowthStore((s) => s.generation)
  const stage = useTreeGrowthStore((s) => s.tree?.growthStage ?? 0)
  const unlockedSpecies = useTreeGrowthStore((s) => s.unlockedSpecies)
  const tasks = useTaskStore((s) => s.tasks)

  const speciesCtx = useMemo(() => unlockContextFrom(archive, generation, { stage, fruits }), [archive, generation, stage, fruits])

  useEffect(() => {
    const added = useTreeGrowthStore.getState().unlockSpecies(evaluateUnlocks(speciesCtx))
    if (added.length > 0) emit('unlocked', { kind: 'species', text: `New tree species: ${listText(added.map(speciesName))}. Plant it next season.` })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speciesCtx])

  useEffect(() => {
    const ctx = achievementContextFrom({
      currentFruits: fruits,
      archive,
      generation,
      currentStage: stage,
      tasks,
      speciesUnlocked: unlockedSpecies.length,
      speciesTotal: SPECIES_LADDER.length,
    })
    const added = useAchievementStore.getState().record(evaluateAchievements(ctx))
    if (added.length > 0) {
      emit('unlocked', { kind: 'achievement', text: `${added.length > 1 ? `${added.length} achievements unlocked` : 'Achievement unlocked'}: ${listText(added.map(achievementName))}` })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fruits, archive, generation, stage, tasks, unlockedSpecies])

  return null
}
