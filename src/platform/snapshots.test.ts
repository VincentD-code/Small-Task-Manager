import { beforeEach, describe, expect, it } from 'vitest'
import { getSnapshot, listSnapshots, memorySnapshots, resetSnapshotDay, takeDailySnapshot, takeSafetySnapshot, DAILY_SNAPSHOTS_KEPT } from './snapshots'
import { parseBackup } from './backup'

const stores = (n: number) => ({ 'task-store': JSON.stringify({ state: { tasks: Array.from({ length: n }, (_, i) => ({ id: `t${i}` })) }, version: 7 }) })

beforeEach(() => resetSnapshotDay())

describe('automatic snapshots', () => {
  it('takes one per local day, and only when there is data', async () => {
    const b = memorySnapshots()
    expect(await takeDailySnapshot(b, new Date(2026, 11, 20, 9), {})).toBe(false)
    resetSnapshotDay()
    expect(await takeDailySnapshot(b, new Date(2026, 11, 20, 9), stores(1))).toBe(true)
    expect(await takeDailySnapshot(b, new Date(2026, 11, 20, 18), stores(2))).toBe(false)
    resetSnapshotDay() // e.g. a reload later that day
    expect(await takeDailySnapshot(b, new Date(2026, 11, 20, 19), stores(2))).toBe(false)
    expect(await takeDailySnapshot(b, new Date(2026, 11, 21, 8), stores(3))).toBe(true)
    expect([...b.data.keys()].sort()).toEqual(['daily:2026-12-20', 'daily:2026-12-21'])
  })

  it(`keeps the last ${DAILY_SNAPSHOTS_KEPT} days and the last 3 safety copies`, async () => {
    const b = memorySnapshots()
    for (let d = 1; d <= 10; d++) {
      resetSnapshotDay()
      await takeDailySnapshot(b, new Date(2026, 11, d, 9), stores(d))
    }
    for (let i = 0; i < 5; i++) await takeSafetySnapshot(b, new Date(2026, 11, 10, 10, i), stores(1))
    const list = await listSnapshots(b)
    expect(list.filter((s) => s.kind === 'daily').map((s) => s.summary.tasks)).toEqual([10, 9, 8, 7, 6, 5, 4])
    expect(list.filter((s) => s.kind === 'safety')).toHaveLength(3)
    expect(list[0].kind).toBe('safety') // newest first
  })

  it('restores through the same checks as a backup file', async () => {
    const b = memorySnapshots()
    await takeDailySnapshot(b, new Date(2026, 11, 22, 9), stores(4))
    const file = await getSnapshot(b, 'daily:2026-12-22')
    const parsed = parseBackup(JSON.stringify(file))
    expect(parsed.ok && parsed.backup.summary.tasks).toBe(4)
    expect(await getSnapshot(b, 'daily:1999-01-01')).toBeNull()
  })
})
