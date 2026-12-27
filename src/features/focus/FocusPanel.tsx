import { useId, useMemo, useState } from 'react'
import { categoriesOf } from '../../domain/categories'
import { localDayKey } from '../../domain/dates'
import { spectrumFor } from '../../domain/difficulty-spectrum'
import { focusIds } from '../../domain/focus'
import { clockLabel, estimateWith, FOCUS_LENGTHS, focusMinutesFor, MAX_FOCUS_MINUTES, minutesToFinish, type FocusProgress, type FocusSession } from '../../domain/focus-session'
import { parseQuickAdd, quickTaskInput } from '../../domain/quick-parse'
import { dateGroup, estimateLabel, sortByDue } from '../../domain/task-dates'
import { elapsedSeconds, trackedLabel } from '../../domain/time-tracking'
import type { Task } from '../../domain/types'
import { addAndFocusTask } from '../../state/actions'
import { useFocus } from '../../state/focus'
import { readFocusMinutes, startFocusSession, useFocusClock } from '../../state/focus-session'
import { useTaskStore } from '../../state/taskStore'
import { buttonPrimary, buttonSmall, fieldInput, fieldLabel, toggleSmall } from '../../ui/styles'
import { FocusActions, StudyLinkButtons } from './FocusActions'

const NEW_TASK = 'new'
const RADIUS = 90
const ROUND = 2 * Math.PI * RADIUS

/** Focus tab: pick a task and a time, then a large clock while it runs. */
export function FocusPanel() {
  const clock = useFocusClock()
  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold text-stone-100">Focus</h2>
      {clock ? <RunningSession {...clock} /> : <SessionSetup />}
    </div>
  )
}

function RunningSession({ session, task, progress }: { session: FocusSession; task: Task; progress: FocusProgress }) {
  const { share, secondsLeft, running } = progress
  return (
    <section aria-label="Focus session" className="flex flex-col items-center gap-5 rounded-lg border border-stone-700 bg-stone-800/30 px-4 py-8">
      <p className="max-w-full break-words text-center text-lg text-stone-100">{task.name}</p>
      <div className="relative w-full max-w-64">
        <svg viewBox="0 0 200 200" aria-hidden="true" className="block w-full -rotate-90">
          <circle cx="100" cy="100" r={RADIUS} fill="none" stroke="currentColor" strokeWidth="8" className="text-stone-700" />
          <circle cx="100" cy="100" r={RADIUS} fill="none" stroke={spectrumFor(task.difficulty).css} strokeWidth="8" strokeDasharray={ROUND} strokeDashoffset={ROUND * (1 - share)} />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span role="timer" aria-label="Time left" className="text-5xl font-semibold tabular-nums text-stone-100">
            {clockLabel(secondsLeft)}
          </span>
          <span className="mt-1 text-sm text-stone-400">
            {session.finished ? 'Focus complete' : running ? `of ${estimateLabel(session.minutes)}` : 'Paused'}
          </span>
        </div>
      </div>
      <p className="text-center text-sm text-stone-400">
        {session.finished && 'Its bud is ready to be a fruit. '}
        Time on this task: {trackedLabel(elapsedSeconds(task), task.estimatedTime)}
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <FocusActions session={session} task={task} progress={progress} />
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <StudyLinkButtons task={task} />
      </div>
    </section>
  )
}

/** Active tasks for the picker: today's focus first, then by due date. */
function useTaskChoices(): { title: string; tasks: Task[] }[] {
  const tasks = useTaskStore((s) => s.tasks)
  const focus = useFocus()
  return useMemo(() => {
    const picks = focusIds(focus, localDayKey(Date.now()))
    const active = sortByDue(tasks.filter((t) => !t.isCompleted))
    const rest = active.filter((t) => !picks.includes(t.id))
    const isDue = (t: Task) => ['overdue', 'today'].includes(dateGroup(t))
    return [
      { title: "Today's focus", tasks: active.filter((t) => picks.includes(t.id)) },
      { title: 'Due today or overdue', tasks: rest.filter(isDue) },
      { title: 'Other tasks', tasks: rest.filter((t) => !isDue(t)) },
    ].filter((g) => g.tasks.length > 0)
  }, [tasks, focus])
}

function SessionSetup() {
  const id = useId()
  const groups = useTaskChoices()
  const tasks = useTaskStore((s) => s.tasks)
  const updateTask = useTaskStore((s) => s.updateTask)
  const known = useMemo(() => categoriesOf(tasks).map((c) => c.name), [tasks])
  const [choice, setChoice] = useState<string | null>(null)
  const [name, setName] = useState('')
  /** The time as typed or picked; null follows the task. */
  const [typed, setTyped] = useState<string | null>(null)

  const choices = groups.flatMap((g) => g.tasks)
  const task = choice === NEW_TASK ? undefined : (choices.find((t) => t.id === choice) ?? choices[0])
  const parsed = parseQuickAdd(name, new Date(), known)

  const now = Date.now()
  const usual = readFocusMinutes()
  const newEstimate = parsed.estimatedTime ?? 0
  const needs = task ? minutesToFinish(task, now) : newEstimate || null
  const own = task ? focusMinutesFor(task, usual, now) : Math.min(MAX_FOCUS_MINUTES, newEstimate || usual)
  const text = typed ?? String(own)
  const minutes = Number(text)
  const valid = Number.isInteger(minutes) && minutes >= 1 && minutes <= MAX_FOCUS_MINUTES
  const step = (by: number) => setTyped(String(Math.max(1, Math.min(MAX_FOCUS_MINUTES, (valid ? minutes : own) + by))))

  const estimate = task && valid ? estimateWith(task, minutes, now) : 0
  const canSaveEstimate = !!task && valid && estimate !== task.estimatedTime

  const start = () => {
    if (!valid) return
    if (task) startFocusSession(task.id, Date.now(), minutes)
    else if (parsed.name) addAndFocusTask(quickTaskInput(parsed, 5, minutes), minutes)
  }

  return (
    <form
      aria-label="Start a focus session"
      className="space-y-5 rounded-lg border border-stone-700 bg-stone-800/30 p-4 sm:p-6"
      onSubmit={(e) => {
        e.preventDefault()
        start()
      }}
    >
      <div>
        <label htmlFor={`${id}-task`} className={fieldLabel}>
          Task
        </label>
        <select
          id={`${id}-task`}
          value={task?.id ?? NEW_TASK}
          onChange={(e) => {
            setChoice(e.target.value)
            setTyped(null)
          }}
          className={fieldInput}
        >
          <option value={NEW_TASK}>New task…</option>
          {groups.map((g) => (
            <optgroup key={g.title} label={g.title}>
              {g.tasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                  {t.estimatedTime > 0 && ` (${estimateLabel(t.estimatedTime)})`}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        {task ? (
          <p className="mt-2 text-sm text-stone-400">{timeSummary(task, needs, now)}</p>
        ) : (
          <div className="mt-3">
            <label htmlFor={`${id}-name`} className={fieldLabel}>
              What will you work on?
            </label>
            <input id={`${id}-name`} type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Read chapter 3 45min d4" className={fieldInput} />
            <p className="mt-2 text-sm text-stone-400">It joins your task list. The time below becomes its estimate unless you type one.</p>
          </div>
        )}
      </div>

      <fieldset className="space-y-3">
        <legend className={fieldLabel}>Time</legend>
        <div className="flex items-center justify-center gap-3">
          <button type="button" onClick={() => step(-5)} aria-label="5 minutes less" className={buttonSmall}>
            −5
          </button>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_FOCUS_MINUTES}
            step={1}
            value={text}
            onChange={(e) => setTyped(e.target.value)}
            aria-label="Minutes"
            aria-invalid={!valid}
            className="w-32 rounded border border-stone-600 bg-stone-900 px-2 py-2 text-center text-4xl font-semibold tabular-nums text-stone-100"
          />
          <span aria-hidden="true" className="text-stone-400">min</span>
          <button type="button" onClick={() => step(5)} aria-label="5 minutes more" className={buttonSmall}>
            +5
          </button>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          {needs !== null && (
            <button type="button" aria-pressed={valid && minutes === own} onClick={() => setTyped(null)} className={toggleSmall(valid && minutes === own)}>
              {needs > MAX_FOCUS_MINUTES ? 'Longest' : 'Whole task'}: {estimateLabel(own)}
            </button>
          )}
          {FOCUS_LENGTHS.filter((m) => needs === null || m !== own).map((m) => (
            <button key={m} type="button" aria-pressed={minutes === m} onClick={() => setTyped(String(m))} className={toggleSmall(minutes === m)}>
              {estimateLabel(m)}
            </button>
          ))}
        </div>
        {!valid && (
          <p role="alert" className="text-center text-sm text-amber-300">
            Choose 1 to {MAX_FOCUS_MINUTES} whole minutes.
          </p>
        )}
        {needs !== null && needs > MAX_FOCUS_MINUTES && (
          <p className="text-center text-sm text-stone-400">One session lasts {estimateLabel(MAX_FOCUS_MINUTES)} at most, so this task takes several.</p>
        )}
      </fieldset>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <button type="submit" disabled={!valid || (!task && !parsed.name)} className={`${buttonPrimary} disabled:cursor-not-allowed disabled:opacity-40`}>
          Start focus
        </button>
        {task && canSaveEstimate && (
          <button type="button" onClick={() => updateTask(task.id, { estimatedTime: estimate })} title="Tracked time plus this session" className={buttonSmall}>
            Set task estimate to {estimateLabel(estimate)}
          </button>
        )}
      </div>
    </form>
  )
}

/** "1 h 35 min left of 2 h.", and why when the estimate can't say. */
function timeSummary(task: Task, needs: number | null, nowMs: number): string {
  const estimate = estimateLabel(task.estimatedTime)
  if (!estimate) return 'No time estimate yet, so this is your usual session length.'
  if (task.repeatType !== 'none') return `Estimated at ${estimate} each time.`
  if (needs === null) return `The estimate of ${estimate} is used up (${trackedLabel(elapsedSeconds(task, nowMs), 0)} so far).`
  return needs === task.estimatedTime ? `Estimated at ${estimate}.` : `${estimateLabel(needs)} left of ${estimate}.`
}
