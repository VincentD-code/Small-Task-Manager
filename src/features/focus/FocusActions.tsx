import { useState } from 'react'
import { nextRoundMinutes, type FocusProgress, type FocusSession } from '../../domain/focus-session'
import { hrefFor, isWebLink, linksForTask } from '../../domain/study-links'
import { estimateLabel } from '../../domain/task-dates'
import type { Task } from '../../domain/types'
import { completeTask } from '../../state/actions'
import { readFocusMinutes, startFocusSession, stopFocusSession } from '../../state/focus-session'
import { useTaskStore } from '../../state/taskStore'
import { buttonSmall, toggleSmall } from '../../ui/styles'
import { StudyLinksDialog } from '../tasks/StudyLinksDialog'

/** Pause / Task done / Stop, or what comes next once the time is up. */
export function FocusActions({ session, task, progress }: { session: FocusSession; task: Task; progress: FocusProgress }) {
  const startTimer = useTaskStore((s) => s.startTimer)
  const stopTimer = useTaskStore((s) => s.stopTimer)
  const { running } = progress
  const done = (
    <button type="button" onClick={() => completeTask(task.id)} className={toggleSmall(true)}>
      Task done
    </button>
  )
  if (session.finished) {
    const next = nextRoundMinutes(session, task, readFocusMinutes(), Date.now())
    return (
      <>
        {done}
        <button type="button" onClick={() => startFocusSession(task.id, Date.now(), next)} className={buttonSmall}>
          Another {estimateLabel(next)}
        </button>
        <button type="button" onClick={() => stopFocusSession()} className={buttonSmall}>
          Later
        </button>
      </>
    )
  }
  return (
    <>
      <button type="button" onClick={() => (running ? stopTimer(task.id) : startTimer(task.id))} className={buttonSmall}>
        {running ? 'Pause' : 'Resume'}
      </button>
      {done}
      <button type="button" onClick={() => stopFocusSession()} title="End the session; the time stays on the task" className={buttonSmall}>
        Stop
      </button>
    </>
  )
}

/** The task's "Study with" links as buttons, and the way to edit them. */
export function StudyLinkButtons({ task }: { task: Task }) {
  const categoryLinks = useTaskStore((s) => s.categoryLinks)
  const [editing, setEditing] = useState(false)
  return (
    <>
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
      <button type="button" onClick={() => setEditing(true)} className="px-1 py-1.5 text-xs text-stone-400 hover:text-stone-200">
        Study with…
      </button>
      {editing && <StudyLinksDialog task={task} onClose={() => setEditing(false)} />}
    </>
  )
}
