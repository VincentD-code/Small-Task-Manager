import { usePlanningSignals } from '../state/focus'
import { useEffect, useMemo } from 'react'
import { isFromOtherWindow } from '../state/window-sync'
import { useHistory } from '../state/hooks'
import { useTreeGrowthStore } from '../state/treeGrowthStore'
import { useTaskStore } from '../state/taskStore'
import { useAchievementStore } from '../state/achievementStore'
import { achievementContextFrom, achievementName, evaluateAchievements } from '../domain/achievements'
import { evaluateSceneUnlocks, sceneName } from '../domain/scene-unlocks'
import { emit } from '../platform/events'
import { evaluateUnlocks, SPECIES_LADDER, speciesName, unlockContextFrom } from '../domain/species-unlocks'

function listText(names: string[]): string {
  return names.length <= 3 ? names.join(', ') : `${names.slice(0, 3).join(', ')} and ${names.length - 3} more`
}

/**
 * App-wide unlock bookkeeping (mounted once in App, independent of the
 * active tab): records milestone species, backgrounds and achievements as
 * history changes, and announces new ones through the `unlocked` event
 * (toast + fanfare, see effects.ts). A change made in another window is
 * recorded there, not here. Renders nothing.
 */
export function UnlockWatcher() {
  const { fruits, seasons, generation, stage, unlockedSpecies } = useHistory()
  const tasks = useTaskStore((s) => s.tasks)
  const { today, fullFocusDone } = usePlanningSignals()

  const speciesCtx = useMemo(() => unlockContextFrom(seasons, generation, { stage, fruits }), [seasons, generation, stage, fruits])

  useEffect(() => {
    if (isFromOtherWindow()) return
    const added = useTreeGrowthStore.getState().unlockSpecies(evaluateUnlocks(speciesCtx))
    if (added.length > 0) emit('unlocked', { kind: 'species', text: `New tree species: ${listText(added.map(speciesName))}. Plant it next season.` })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speciesCtx])

  useEffect(() => {
    if (isFromOtherWindow()) return
    const ctx = achievementContextFrom({
      currentFruits: fruits,
      archive: seasons,
      generation,
      currentStage: stage,
      tasks,
      speciesUnlocked: unlockedSpecies.length,
      speciesTotal: SPECIES_LADDER.length,
      today,
      fullFocusDone,
    })
    const scenes = useTreeGrowthStore.getState().unlockScenes(evaluateSceneUnlocks(ctx))
    if (scenes.length > 0) emit('unlocked', { kind: 'scene', text: `New ${scenes.length > 1 ? 'backgrounds' : 'background'}: ${listText(scenes.map(sceneName))}. Pick ${scenes.length > 1 ? 'one' : 'it'} on the Tree tab.` })
    const added = useAchievementStore.getState().record(evaluateAchievements(ctx))
    if (added.length > 0) {
      emit('unlocked', { kind: 'achievement', text: `${added.length > 1 ? `${added.length} achievements unlocked` : 'Achievement unlocked'}: ${listText(added.map(achievementName))}` })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fruits, seasons, generation, stage, tasks, unlockedSpecies, today, fullFocusDone])

  return null
}
