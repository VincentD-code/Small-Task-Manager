import { useState } from 'react'
import { useTreeGrowthStore } from '../../state/treeGrowthStore'
import { goalCountdown, seasonTitle } from '../../domain/season-goal'
import { localDayKey } from '../../domain/dates'
import { buttonSmall } from '../../ui/styles'
import { SeasonNameDialog } from './SeasonNameDialog'

/** The current season's name and end day on the Tree tab (review I-G3). */
export function SeasonName() {
  const generation = useTreeGrowthStore((s) => s.generation)
  const goal = useTreeGrowthStore((s) => s.seasonGoal)
  const setSeasonGoal = useTreeGrowthStore((s) => s.setSeasonGoal)
  const [editing, setEditing] = useState(false)
  const countdown = goalCountdown(goal, localDayKey(Date.now()))
  return (
    <div className="mt-1 flex flex-wrap items-center justify-center gap-2 text-sm">
      <span className="text-stone-300">
        {seasonTitle(generation, goal)}
        {countdown && <span className="text-stone-400"> · {countdown}</span>}
      </span>
      <button type="button" onClick={() => setEditing(true)} className={buttonSmall}>
        {goal?.name ? 'Rename season' : 'Name this season'}
      </button>
      {editing && <SeasonNameDialog generation={generation} goal={goal} onSave={setSeasonGoal} onClose={() => setEditing(false)} />}
    </div>
  )
}
