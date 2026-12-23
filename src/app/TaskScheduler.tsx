import { useEffect, useRef } from 'react'
import { useTaskStore } from '../state/taskStore'
import { pendingReminders, REMINDER_POLL_MS } from '../domain/task-dates'
import { msUntilNextLocalMidnight } from '../domain/dates'
import { toast } from '../ui/toast-store'
import { snapshotBackend } from '../platform/idb'
import { takeDailySnapshot } from '../platform/snapshots'

/**
 * App-wide task clock (mounted once in App, whatever tab is open):
 * - brings back repeating tasks on load, at every local midnight, when the
 *   window regains focus, and on each poll tick;
 * - keeps the day's automatic snapshot (taken before the day's changes);
 * - fires due reminders as reminder toasts (assertive). Web timers die with the tab, so
 *   reminders fire only while the app is open; stale (>24 h) ones never
 *   fire; each fires once per session (in-memory set, no schema change).
 */
export function TaskScheduler() {
  const fired = useRef<Set<string>>(new Set())

  useEffect(() => {
    const snapshots = snapshotBackend()
    const tick = () => {
      if (snapshots) void takeDailySnapshot(snapshots).catch(() => undefined)
      useTaskStore.getState().checkRepeatingTasks()
      const due = pendingReminders(useTaskStore.getState().tasks, Date.now(), fired.current)
      if (due.length === 0) return
      for (const t of due) fired.current.add(t.id)
      toast({ text: `Reminder: ${due.length === 1 ? due[0].name : `${due.length} tasks need you`}`, tone: 'reminder' })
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
      window.removeEventListener('focus', tick)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  return null
}
