/**
 * When to remind about downloading a Backup (review I-D3). Pure: the
 * caller passes the times it read from storage.
 */
import { dayDiff, localDayKey } from './dates'

export const BACKUP_REMIND_AFTER_DAYS = 14
/** Remind at most this often. */
export const BACKUP_NUDGE_EVERY_DAYS = 7

export interface BackupTimes {
  now: number
  /** Last Backup download (ms), null if never. */
  lastBackup: number | null
  /** Oldest task or fruit (ms), null if there is no data. */
  firstActivity: number | null
  /** Last time this reminder was shown (ms). */
  lastNudge: number | null
}

const daysBetween = (a: number, b: number) => dayDiff(localDayKey(new Date(a)), localDayKey(new Date(b)))

/** The reminder text, or null when none is due. */
export function backupReminder({ now, lastBackup, firstActivity, lastNudge }: BackupTimes): string | null {
  if (firstActivity === null) return null
  if (lastNudge !== null && daysBetween(lastNudge, now) < BACKUP_NUDGE_EVERY_DAYS) return null
  if (lastBackup === null) {
    return daysBetween(firstActivity, now) >= BACKUP_REMIND_AFTER_DAYS
      ? 'You have never downloaded a Backup. It keeps a copy of your tree outside this browser.'
      : null
  }
  const days = daysBetween(lastBackup, now)
  return days >= BACKUP_REMIND_AFTER_DAYS ? `Last Backup was ${days} days ago. Download a new one to keep your tree safe.` : null
}

/** "Last backup: today / yesterday / 5 days ago / never". */
export function lastBackupLabel(now: number, lastBackup: number | null): string {
  if (lastBackup === null) return 'Last backup: never'
  const d = daysBetween(lastBackup, now)
  return `Last backup: ${d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`}`
}
