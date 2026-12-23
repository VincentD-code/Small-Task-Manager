import { useState } from 'react'
import type { StatFruit } from '../../domain/stats'
import { weeklyReview, MAX_REFLECTION_CHARS } from '../../domain/weekly'
import { spectrumFor } from '../../domain/difficulty-spectrum'
import { useTaskStore } from '../../state/taskStore'
import { useTreeGrowthStore } from '../../state/treeGrowthStore'
import { fieldInput } from '../../ui/styles'

/** This week at a glance plus a one-line reflection (review I-G6). */
export function WeeklyReviewCard({ fruits, now }: { fruits: readonly StatFruit[]; now: number }) {
  const tasks = useTaskStore((s) => s.tasks)
  const reflections = useTreeGrowthStore((s) => s.reflections)
  const setReflection = useTreeGrowthStore((s) => s.setReflection)
  const r = weeklyReview(fruits, tasks, now)
  const saved = reflections[r.weekKey] ?? ''
  const [draft, setDraft] = useState(saved)
  const lastWeek = reflections[r.lastWeekKey]
  const trend = r.fruits - r.lastWeekFruits

  return (
    <section aria-labelledby="week-heading" className="p-4 rounded-lg border border-emerald-900/60 bg-emerald-950/20 space-y-3">
      <h3 id="week-heading" className="font-semibold text-stone-100">
        This week
      </h3>
      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-sm text-stone-300">
        <li>
          <strong className="text-stone-100">{r.fruits}</strong> {r.fruits === 1 ? 'fruit' : 'fruits'} · {r.points} growth points
          <span className="text-stone-400">
            {' '}
            ({trend === 0 ? 'same as' : trend > 0 ? `${trend} more than` : `${-trend} fewer than`} last week)
          </span>
        </li>
        <li>
          Active on <strong className="text-stone-100">{r.activeDays}</strong> {r.activeDays === 1 ? 'day' : 'days'}
        </li>
        <li>
          Hardest:{' '}
          {r.hardest ? (
            <>
              <span aria-hidden="true" className="inline-block w-2 h-2 rounded-full mr-1" style={{ background: spectrumFor(r.hardest.difficulty).css }} />
              {r.hardest.taskName} <span className="text-stone-400">(D{r.hardest.difficulty})</span>
            </>
          ) : (
            <span className="text-stone-400">nothing yet</span>
          )}
        </li>
        <li>
          Streaks kept: <strong className="text-stone-100">{r.streaksKept}</strong>
          {r.bestStreak && (
            <span className="text-stone-400">
              {' '}
              · best {r.bestStreak.taskName}, {r.bestStreak.days} days
            </span>
          )}
        </li>
      </ul>
      <div>
        <label htmlFor="week-reflection" className="block text-xs text-stone-400 mb-1">
          One line about this week (saved when you leave the field)
        </label>
        <input
          id="week-reflection"
          type="text"
          value={draft}
          maxLength={MAX_REFLECTION_CHARS}
          placeholder="e.g. Kept up with the laundry; next week, start the taxes earlier."
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => {
            if (draft.trim() !== saved) setReflection(r.weekKey, draft)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
          className={`${fieldInput} w-full`}
        />
        {lastWeek && <p className="mt-1 text-xs text-stone-400">Last week you wrote: “{lastWeek}”</p>}
      </div>
    </section>
  )
}
