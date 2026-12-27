/**
 * System notifications for reminders (review I-P2). Reminders are still
 * timed by the open app (TaskScheduler); when it is minimised or in a
 * background tab, a due reminder also appears as a system notification.
 * Browsers offer no dependable way for a closed web app to schedule one
 * (Notification Triggers never shipped; periodic sync runs about twice a
 * day at best), and the Settings text says so.
 */
import { estimateLabel } from '../domain/task-dates'
import { safeStorage } from './storage'

/** 'off' turns system notifications off even when the browser allows them. */
export const NOTIFY_KEY = 'task-tree-notify'

export type NotifySupport = 'unsupported' | 'default' | 'granted' | 'denied'

export function notificationSupport(): NotifySupport {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported'
  return Notification.permission
}

export function notificationsEnabled(): boolean {
  return safeStorage.get(NOTIFY_KEY) !== 'off'
}

export function setNotificationsEnabled(on: boolean): void {
  if (on) safeStorage.remove(NOTIFY_KEY)
  else safeStorage.set(NOTIFY_KEY, 'off')
}

/** Ask the browser (only ever from a click). Resolves to the new state. */
export async function requestNotifications(): Promise<NotifySupport> {
  if (notificationSupport() === 'unsupported') return 'unsupported'
  try {
    return await Notification.requestPermission()
  } catch {
    return notificationSupport()
  }
}

/** Pure rule: a visible app shows its own toast; otherwise notify if allowed and on. */
export function shouldNotify(support: NotifySupport, enabled: boolean, visible: boolean): boolean {
  return support === 'granted' && enabled && !visible
}

/** Reminder text: one task by name, or a count with the first few names. */
export function reminderText(names: readonly string[]): { title: string; body: string } {
  if (names.length === 1) return { title: 'Reminder', body: names[0] }
  const shown = names.slice(0, 3).join(', ')
  return { title: `${names.length} reminders`, body: names.length > 3 ? `${shown} and ${names.length - 3} more` : shown }
}

/**
 * Show a reminder as a system notification if the rule allows. Uses the
 * service worker when there is one (needed for installed apps and so a click
 * can focus the app), else a page Notification. Never throws.
 */
export async function notifyReminder(names: readonly string[]): Promise<boolean> {
  if (names.length === 0) return false
  const { title, body } = reminderText(names)
  return notify(title, body, 'task-tree-reminder')
}

/** A focus session has ended. Same rule: only while the app is hidden. */
export const notifyFocusDone = (taskName: string, minutes: number): Promise<boolean> =>
  notify('Focus complete', `${estimateLabel(minutes)} on ${taskName}. Time for a short break.`, 'focus-done')

async function notify(title: string, body: string, tag: string): Promise<boolean> {
  const visible = typeof document !== 'undefined' && document.visibilityState === 'visible'
  if (!shouldNotify(notificationSupport(), notificationsEnabled(), visible)) return false
  const options: NotificationOptions = { body, tag, icon: './icon-192.png' }
  try {
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined
    if (reg) await reg.showNotification(title, options)
    else {
      const shown = new Notification(title, options)
      shown.onclick = () => window.focus()
    }
    return true
  } catch {
    return false
  }
}
