import { useEffect, useState } from 'react'
import { clockLabel, focusProgress } from '../domain/focus-session'
import { hrefFor, isWebLink, linksForTask } from '../domain/study-links'
import { spectrumFor } from '../domain/difficulty-spectrum'
import { completeTask } from '../state/actions'
import { checkFocusSession, startFocusSession, stopFocusSession, useFocusSession, readFocusMinutes } from '../state/focus-session'
import { useTaskStore } from '../state/taskStore'
import { StudyLinksDialog } from '../features/tasks/StudyLinksDialog'
import { buttonSmall, toggleSmall } from '../ui/styles'

const TICK_MS = 1000

/**
 * The running focus session, under the tabs on every screen: what it is on,
 * the time left, and Pause / Done / Stop. Also its clock: it notices the end
 * (background tabs tick about once a minute, which is close enough).
 */
export function FocusSessionBar() {
  const session = useFocusSession()
  const task = useTaskStore((s) => (session ? s.tasks.find((t) => t.id === session.taskId) : undefined))
  const startTimer = useTaskStore((s) => s.startTimer)
  const stopTimer = useTaskStore((s) => s.stopTimer)
  const categoryLinks = useTaskStore((s) => s.categoryLinks)
  const [now, setNow] = useState(Date.now)
  const [editingLinks, setEditingLinks] = useState(false)

  useEffect(() => {
    if (!session) return
    const tick = () => {
      checkFocusSession()
      setNow(Date.now())
    }
    tick()
    const id = setInterval(tick, TICK_MS)
    return () => clearInterval(id)
  }, [session, task])

  if (!session || !task) return null
  const { share, secondsLeft, running } = focusProgress(session, task, now)
  const done = (
    <button type="button" onClick={() => completeTask(task.id)} className={toggleSmall(true)}>
      Task done
    </button>
  )
  return (
    <section aria-label="Focus session" className="relative border-b border-stone-800 bg-stone-900/60 px-6 py-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <span aria-hidden="true" className="inline-block h-3 w-3 flex-shrink-0 rounded-full" style={{ background: spectrumFor(task.difficulty).css, transform: `scale(${0.5 + share * 0.5})` }} />
        <span className="min-w-0 flex-1 truncate text-stone-200">
          <span className="text-stone-400">{session.finished ? 'Focus complete: ' : running ? 'Focus: ' : 'Paused: '}</span>
          {task.name}
        </span>
        {session.finished ? (
          <>
            <span className="text-stone-400">Its bud is ready to be a fruit.</span>
            {done}
            <button type="button" onClick={() => startFocusSession(task.id)} className={buttonSmall}>
              Another {readFocusMinutes()} min
            </button>
            <button type="button" onClick={() => stopFocusSession()} className={buttonSmall}>
              Later
            </button>
          </>
        ) : (
          <>
            <span role="timer" aria-label="Time left" className="font-semibold tabular-nums text-stone-100">
              {clockLabel(secondsLeft)}
            </span>
            <button type="button" onClick={() => (running ? stopTimer(task.id) : startTimer(task.id))} className={buttonSmall}>
              {running ? 'Pause' : 'Resume'}
            </button>
            {done}
            <button type="button" onClick={() => stopFocusSession()} title="End the session; the time stays on the task" className={buttonSmall}>
              Stop
            </button>
          </>
        )}
      </div>
      {!session.finished && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {linksForTask(task, categoryLinks).map((link) => (
            <a
              key={link.url}
              href={hrefFor(link, task.name)}
              {...(isWebLink(link) ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
              title={link.url}
              className={buttonSmall}
            >
              {link.label}
            </a>
          ))}
          <button type="button" onClick={() => setEditingLinks(true)} className="px-1 py-1.5 text-xs text-stone-400 hover:text-stone-200">
            Study with…
          </button>
        </div>
      )}
      {editingLinks && <StudyLinksDialog task={task} onClose={() => setEditingLinks(false)} />}
      <div aria-hidden="true" className="absolute bottom-0 left-0 h-0.5 bg-emerald-500" style={{ width: `${share * 100}%` }} />
    </section>
  )
}
