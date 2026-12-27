import { useEffect, useRef } from 'react'
import { useTaskStore } from '../state/taskStore'
import { pendingReminders, REMINDER_POLL_MS, reminderKey } from '../domain/task-dates'
import { msUntilNextLocalMidnight } from '../domain/dates'
import { toast } from '../ui/toast-store'
import { snapshotBackend } from '../platform/idb'
import { takeDailySnapshot } from '../platform/snapshots'
import { notifyReminder } from '../platform/notify'

/**
 * App-wide task clock (mounted once in App, whatever tab is open):
 * - brings back repeating tasks on load, at every local midnight, when the
 *   window regains focus, and on each poll tick;
 * - keeps the day's automatic snapshot (taken before the day's changes);
 * - fires due reminders as reminder toasts (assertive), plus a system
 *   notification when the app is hidden and the user allowed them
 *   (platform/notify.ts). Web timers die with the tab, so reminders fire
 *   only while the app is open (minimised counts); stale (>24 h) ones never
 *   fire; each fires once per session (in-memory set, no schema change),
 *   and again when it moves: a repeating task reminds on every occurrence.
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
      for (const t of due) fired.current.add(reminderKey(t))
      toast({ text: `Reminder: ${due.length === 1 ? due[0].name : `${due.length} tasks need you`}`, tone: 'reminder' })
      // Minimised or in a background tab: also a system notification (I-P2).
      void notifyReminder(due.map((t) => t.name))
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
