import { useEffect } from 'react'
import { toast } from '../ui/toast-store'
import { safeStorage } from '../platform/storage'
import { BACKUP_NUDGE_KEY, LAST_BACKUP_KEY, downloadBackup, readTime } from '../platform/backup'
import { backupReminder } from '../domain/backup-reminder'
import { useTaskStore } from '../state/taskStore'
import { useFruitStore } from '../state/fruitStore'

/** Once per start: remind (at most weekly) when the last Backup is two weeks old. */
export function BackupReminder() {
  useEffect(() => {
    const times = [
      ...useTaskStore.getState().tasks.map((t) => Date.parse(t.createdAt)),
      ...useFruitStore.getState().fruits.map((f) => Date.parse(f.completedAt)),
    ].filter(Number.isFinite)
    const now = Date.now()
    const text = backupReminder({
      now,
      lastBackup: readTime(LAST_BACKUP_KEY),
      firstActivity: times.length > 0 ? Math.min(...times) : null,
      lastNudge: readTime(BACKUP_NUDGE_KEY),
    })
    if (!text) return
    safeStorage.set(BACKUP_NUDGE_KEY, String(now))
    toast({
      text,
      tone: 'info',
      ms: 15000,
      action: {
        label: 'Backup now',
        run: () => {
          try {
            downloadBackup()
          } catch {
            toast({ text: 'Backup failed (storage unreadable?)', tone: 'error' })
          }
        },
      },
    })
  }, [])
  return null
}
