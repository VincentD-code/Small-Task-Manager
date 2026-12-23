import type { BackupSummary } from '../platform/backup'

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

/** "12 tasks, 30 fruits this season, 2 Grove seasons, 5 achievements · saved 3 Dec 2026, 14:05" */
export function describeBackup(b: { exportedAt: string | null; summary: BackupSummary }): string {
  const { tasks, fruits, seasons, achievements } = b.summary
  const parts = [plural(tasks, 'task'), `${plural(fruits, 'fruit')} this season`, plural(seasons, 'Grove season'), plural(achievements, 'achievement')].join(', ')
  const when = b.exportedAt ? new Date(b.exportedAt) : null
  return when && !Number.isNaN(when.getTime())
    ? `${parts} · saved ${when.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}`
    : parts
}
