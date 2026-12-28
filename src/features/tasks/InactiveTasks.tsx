import { returnLabel } from '../../domain/recurrence'
import { spectrumFor } from '../../domain/difficulty-spectrum'
import type { Task } from '../../domain/types'
import { deleteTask, setTaskPaused, startAgain, toggleTaskCompletion } from '../../state/actions'
import { buttonSmall } from '../../ui/styles'
import { withTransition } from '../../ui/transition'

/** Tasks that are not to do now: set aside by the user, or repeating and done until their next round. */
export function InactiveTasks({ tasks }: { tasks: readonly Task[] }) {
  if (tasks.length === 0) return null
  return (
    <details className="glass relative rounded-2xl px-4 py-2.5 text-stone-300">
      <summary className="cursor-pointer text-sm">Inactive ({tasks.length})</summary>
      <ul aria-label="Inactive tasks" className="mt-2 divide-y divide-stone-700/50">
        {tasks.map((t) => {
          const steps = t.subtasks.length
          return (
            <li key={t.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
              <span aria-hidden="true" className="inline-block h-2.5 w-2.5 flex-shrink-0 rounded-full" style={{ background: spectrumFor(t.difficulty).css }} />
              <span className="min-w-0 break-words text-stone-200">{t.name}</span>
              <span className="text-xs text-stone-400">
                {t.isCompleted ? `Done, ${returnLabel(t)}` : 'Set aside'}
                {steps > 0 && ` · ${steps} step${steps === 1 ? '' : 's'}`}
              </span>
              <span className="ml-auto flex flex-wrap gap-1.5">
                {t.isCompleted ? (
                  <>
                    <button type="button" className={buttonSmall} aria-label={`Start ${t.name} now`} title="Start the next round early, with fresh steps" onClick={() => withTransition(() => startAgain(t.id))}>
                      Start now
                    </button>
                    <button type="button" className={buttonSmall} aria-label={`Un-complete task: ${t.name}`} title="It wasn't done after all (removes its fruit)" onClick={() => withTransition(() => toggleTaskCompletion(t.id))}>
                      Not done
                    </button>
                  </>
                ) : (
                  <button type="button" className={buttonSmall} aria-label={`Make ${t.name} active`} onClick={() => withTransition(() => setTaskPaused(t.id, false))}>
                    Make active
                  </button>
                )}
                <button type="button" className={buttonSmall} aria-label={`Delete ${t.name}`} onClick={() => deleteTask(t.id)}>
                  Delete
                </button>
              </span>
            </li>
          )
        })}
      </ul>
    </details>
  )
}
