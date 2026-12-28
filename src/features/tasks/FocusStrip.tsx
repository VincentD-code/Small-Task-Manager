import { useTaskStore } from '../../state/taskStore'
import { useFruitStore } from '../../state/fruitStore'
import { useFocus } from '../../state/focus'
import { focusStatus, MAX_FOCUS } from '../../domain/focus'
import { localDayKey } from '../../domain/dates'

/** Today's focus (up to three tasks, picked from a row's ⋯ menu). */
export function FocusStrip() {
  const focus = useFocus()
  const tasks = useTaskStore((s) => s.tasks)
  const fruits = useFruitStore((s) => s.fruits)
  const { items, complete } = focusStatus(focus, tasks, fruits, localDayKey(Date.now()))
  if (items.length === 0) return null
  const done = items.filter((i) => i.done).length
  return (
    <section
      aria-label="Today's focus"
      className={`glass px-4 py-2.5 rounded-2xl text-sm ${complete ? 'ring-1 ring-amber-600' : ''}`}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-semibold text-stone-200">
          <span aria-hidden="true">☀ </span>Today's focus{' '}
          <span className="font-normal text-stone-400">
            {done}/{items.length}
            {items.length < MAX_FOCUS && ` · add up to ${MAX_FOCUS} from a task's ⋯ menu`}
          </span>
        </span>
        <ul className="flex flex-wrap gap-2">
          {items.map((i) => (
            <li key={i.id} className={i.done ? 'text-stone-400 line-through' : 'text-stone-200'}>
              <span aria-hidden="true">{i.done ? '✓ ' : '○ '}</span>
              {i.name}
              <span className="sr-only">{i.done ? ' (done)' : ' (to do)'}</span>
            </li>
          ))}
        </ul>
      </div>
      {complete && (
        <p role="status" className="mt-1 text-xs text-amber-300">
          Focus complete. Birds have come to your tree for the rest of the day.
        </p>
      )}
    </section>
  )
}
