import { useEffect, useRef, useState } from 'react'
import { useTaskStore } from '../state/taskStore'
import { pendingReminders, REMINDER_POLL_MS } from '../domain/task-dates'
import { msUntilNextLocalMidnight } from '../domain/dates'

const REMINDER_MS = 8000

/**
 * App-wide task clock (mounted once in App, whatever tab is open):
 * - brings back repeating tasks on load, at every local midnight, when the
 *   window regains focus, and on each poll tick;
 * - fires due reminders as an alert banner. Web timers die with the tab, so
 *   reminders fire only while the app is open; stale (>24 h) ones never
 *   fire; each fires once per session (in-memory set, no schema change).
 */
export function TaskScheduler() {
  const [reminder, setReminder] = useState<string | null>(null)
  const fired = useRef<Set<string>>(new Set())
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    const tick = () => {
      useTaskStore.getState().checkRepeatingTasks()
      const due = pendingReminders(useTaskStore.getState().tasks, Date.now(), fired.current)
      if (due.length === 0) return
      for (const t of due) fired.current.add(t.id)
      setReminder(due.length === 1 ? due[0].name : `${due.length} tasks need you`)
      if (hideTimer.current) clearTimeout(hideTimer.current)
      hideTimer.current = setTimeout(() => setReminder(null), REMINDER_MS)
    }

    let midnight: ReturnType<typeof setTimeout>
    const armMidnight = () => {
      midnight = setTimeout(() => {
        tick()
        armMidnight()
      }, msUntilNextLocalMidnight(Date.now()) + 1000)
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick()
    }

    tick()
    armMidnight()
    const poll = setInterval(tick, REMINDER_POLL_MS)
    window.addEventListener('focus', tick)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(poll)
      clearTimeout(midnight)
      if (hideTimer.current) clearTimeout(hideTimer.current)
      window.removeEventListener('focus', tick)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  if (!reminder) return null
  return (
    <div
      role="alert"
      className="fixed bottom-4 left-4 right-4 sm:right-auto sm:max-w-sm z-50 rounded-lg border border-amber-700/60 bg-amber-950/95 px-4 py-3 text-amber-200 shadow-lg"
    >
      <div className="flex items-start gap-3">
        <span className="flex-1">Reminder: {reminder}</span>
        <button
          type="button"
          onClick={() => setReminder(null)}
          aria-label="Dismiss reminder"
          className="min-w-6 min-h-6 text-amber-400 hover:text-amber-100"
        >
          ×
        </button>
      </div>
      <span className="block text-xs text-amber-400/80">Reminders fire while the app is open.</span>
    </div>
  )
}
