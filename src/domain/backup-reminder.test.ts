import { describe, expect, it } from 'vitest'
import { backupReminder, lastBackupLabel } from './backup-reminder'

const day = (d: number, h = 12) => new Date(2026, 11, d, h).getTime()

describe('backup reminder', () => {
  it('stays quiet without data, or while the data is new', () => {
    expect(backupReminder({ now: day(20), lastBackup: null, firstActivity: null, lastNudge: null })).toBeNull()
    expect(backupReminder({ now: day(20), lastBackup: null, firstActivity: day(10), lastNudge: null })).toBeNull()
  })

  it('reminds after 14 days without a backup, at most weekly', () => {
    expect(backupReminder({ now: day(20), lastBackup: null, firstActivity: day(6), lastNudge: null })).toMatch(/never downloaded/)
    expect(backupReminder({ now: day(20), lastBackup: day(5), firstActivity: day(1), lastNudge: null })).toBe(
      'Last Backup was 15 days ago. Download a new one to keep your tree safe.',
    )
    expect(backupReminder({ now: day(20), lastBackup: day(5), firstActivity: day(1), lastNudge: day(15) })).toBeNull()
    expect(backupReminder({ now: day(22), lastBackup: day(5), firstActivity: day(1), lastNudge: day(15) })).not.toBeNull()
    expect(backupReminder({ now: day(20), lastBackup: day(10), firstActivity: day(1), lastNudge: null })).toBeNull()
  })

  it('labels the last backup in local days', () => {
    expect(lastBackupLabel(day(20, 0), day(19, 23))).toBe('Last backup: yesterday')
    expect(lastBackupLabel(day(20), day(20, 1))).toBe('Last backup: today')
    expect(lastBackupLabel(day(20), null)).toBe('Last backup: never')
    expect(lastBackupLabel(day(20), day(15))).toBe('Last backup: 5 days ago')
  })
})
