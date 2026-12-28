import { clockLabel } from '../domain/focus-session'
import { spectrumFor } from '../domain/difficulty-spectrum'
import { useFocusClock } from '../state/focus-session'
import { FocusActions, StudyLinkButtons } from '../features/focus/FocusActions'

/**
 * The running focus session, under the tabs on every screen but the Focus
 * tab (which shows it larger): what it is on, the time left, and Pause /
 * Done / Stop.
 */
export function FocusSessionBar() {
  const clock = useFocusClock()
  if (!clock) return null
  const { session, task, progress } = clock
  const { share, secondsLeft, running } = progress
  return (
    <section aria-label="Focus session" className="glass panel-in relative mx-4 overflow-hidden rounded-2xl px-4 py-2 lg:ml-[max(2.5rem,calc(7vw+1rem))] lg:max-w-[40rem]">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <span aria-hidden="true" className="inline-block h-3 w-3 flex-shrink-0 rounded-full" style={{ background: spectrumFor(task.difficulty).css, transform: `scale(${0.5 + share * 0.5})` }} />
        <span className="min-w-0 flex-1 basis-3/4 truncate sm:basis-0 text-stone-200">
          <span className="text-stone-400">{session.finished ? 'Focus complete: ' : running ? 'Focus: ' : 'Paused: '}</span>
          {task.name}
        </span>
        {session.finished ? (
          <span className="sr-only">Its bud is ready to be a fruit.</span>
        ) : (
          <span role="timer" aria-label="Time left" className="font-semibold tabular-nums text-stone-100">
            {clockLabel(secondsLeft)}
          </span>
        )}
        <FocusActions session={session} task={task} progress={progress} />
      </div>
      {!session.finished && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <StudyLinkButtons task={task} />
        </div>
      )}
      <div aria-hidden="true" className="absolute bottom-0 left-0 h-0.5 bg-emerald-500" style={{ width: `${share * 100}%` }} />
    </section>
  )
}
