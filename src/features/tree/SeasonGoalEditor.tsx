import { useState } from 'react'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { useTreeGrowthStore } from '../../state/treeGrowthStore'
import { goalCountdown, MAX_GOAL_NAME, seasonTitle } from '../../domain/season-goal'
import { localDayKey } from '../../domain/dates'
import { buttonSmall, fieldInput, fieldLabel } from '../../ui/styles'

/** The season's goal line on the Tree tab, with its editor (review I-G3). */
export function SeasonGoalEditor() {
  const generation = useTreeGrowthStore((s) => s.generation)
  const goal = useTreeGrowthStore((s) => s.seasonGoal)
  const setSeasonGoal = useTreeGrowthStore((s) => s.setSeasonGoal)
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState('')
  const [endDay, setEndDay] = useState('')
  const countdown = goalCountdown(goal, localDayKey(Date.now()))

  const open = () => {
    setName(goal?.name ?? '')
    setEndDay(goal?.endDay ?? '')
    setEditing(true)
  }

  return (
    <div className="mt-1 flex flex-wrap items-center justify-center gap-2 text-sm">
      <span className="text-stone-300">
        {seasonTitle(generation, goal)}
        {countdown && <span className="text-stone-400"> · {countdown}</span>}
      </span>
      <button type="button" onClick={open} className={buttonSmall}>
        {goal ? 'Edit goal' : 'Set a goal'}
      </button>
      {editing && (
        <ConfirmDialog
          title={`Season ${generation + 1} goal`}
          summary="Name this season after what it is for, and when it ends. It shows here, in the Grove and in Stats. Nothing ends on its own."
          confirmLabel="Save"
          onConfirm={() => {
            setSeasonGoal({ name, endDay: endDay || null })
            setEditing(false)
          }}
          onCancel={() => setEditing(false)}
        >
          <div className="space-y-3 text-left">
            <div>
              <label htmlFor="season-goal-name" className={fieldLabel}>
                Name
              </label>
              <input
                id="season-goal-name"
                type="text"
                value={name}
                maxLength={MAX_GOAL_NAME}
                placeholder="e.g. Exam block, Spring cleaning, Moving house"
                onChange={(e) => setName(e.target.value)}
                className={fieldInput}
              />
            </div>
            <div>
              <label htmlFor="season-goal-end" className={fieldLabel}>
                Ends on (optional)
              </label>
              <input id="season-goal-end" type="date" value={endDay} onChange={(e) => setEndDay(e.target.value)} className={fieldInput} />
            </div>
          </div>
        </ConfirmDialog>
      )}
    </div>
  )
}
