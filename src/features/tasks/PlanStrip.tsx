import { useMemo } from 'react'
import { useTaskStore } from '../../state/taskStore'
import { moveOverdueTo } from '../../state/actions'
import { planOf, plannedLabel, type PlanBucket } from '../../domain/plan'
import { addDays, localDayKey } from '../../domain/dates'
import { buttonSmall } from '../../ui/styles'

function Bucket({ title, b }: { title: string; b: PlanBucket }) {
  return (
    <p>
      <span className="font-medium text-stone-200">{title}:</span>{' '}
      {b.tasks === 0 ? (
        'nothing due'
      ) : (
        <>
          {b.tasks} task{b.tasks === 1 ? '' : 's'} · {plannedLabel(b)}
          {b.unestimated > 0 && b.minutes > 0 && <span className="text-stone-400"> (+{b.unestimated} without estimate)</span>}
        </>
      )}
    </p>
  )
}

/** "Today: 3 tasks · 3 h planned" and one-click moves for overdue work. */
export function PlanStrip({ now = Date.now() }: { now?: number }) {
  const tasks = useTaskStore((s) => s.tasks)
  const plan = useMemo(() => planOf(tasks, now), [tasks, now])
  if (plan.week.tasks === 0) return null
  const today = localDayKey(new Date(now))
  return (
    <section aria-label="Plan" className="flex flex-wrap items-center gap-x-6 gap-y-2 px-3 py-2 rounded-lg border border-stone-800 bg-stone-900/50 text-sm text-stone-300">
      <Bucket title="Today" b={plan.today} />
      <Bucket title="Next 7 days" b={plan.week} />
      {plan.overdue > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-red-300">{plan.overdue} overdue</span>
          <button type="button" className={buttonSmall} aria-label="Move all overdue tasks to today" onClick={() => moveOverdueTo(today, 'today', now)}>
            Move all to today
          </button>
          <button
            type="button"
            className={buttonSmall}
            aria-label="Move all overdue tasks to tomorrow"
            onClick={() => moveOverdueTo(addDays(today, 1), 'tomorrow', now)}
          >
            to tomorrow
          </button>
        </div>
      )}
    </section>
  )
}
