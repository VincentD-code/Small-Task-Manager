import { describe, expect, it } from 'vitest'
import { difficultyHistogram, fruitsPerWeek, hardestTasks, seasonsFrom, seasonSummaries, totals, weekStart, type StatFruit } from './stats'

let n = 0
const fruit = (taskId: string, difficulty: number, iso: string, taskName = taskId): StatFruit => ({
  id: `f${n++}`,
  taskId,
  taskName,
  difficulty,
  completedAt: iso,
})
const local = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).getTime()
const iso = (y: number, m: number, d: number, h = 12) => new Date(local(y, m, d, h)).toISOString()

describe('weekStart', () => {
  it('snaps to local Monday midnight', () => {
    // 2026-12-06 is a Sunday → Monday 2026-11-30
    expect(weekStart(local(2026, 12, 6, 23))).toBe(new Date(2026, 10, 30).getTime())
    expect(weekStart(local(2026, 11, 30, 0))).toBe(new Date(2026, 10, 30).getTime())
    expect(weekStart(local(2026, 12, 7, 1))).toBe(new Date(2026, 11, 7).getTime())
  })
})

describe('fruitsPerWeek', () => {
  const now = local(2026, 12, 6)
  it('returns contiguous oldest-first weeks ending with the current week', () => {
    const w = fruitsPerWeek([], now, 4)
    expect(w).toHaveLength(4)
    expect(w[3].start).toBe(weekStart(now))
    expect(w.map((b) => new Date(b.start).getDay())).toEqual([1, 1, 1, 1])
  })

  it('buckets counts and points, ignoring out-of-range and invalid dates', () => {
    const fruits = [
      fruit('a', 3, iso(2026, 12, 1)),
      fruit('b', 7, iso(2026, 12, 6)),
      fruit('c', 5, iso(2026, 11, 24)),
      fruit('old', 9, iso(2025, 1, 1)),
      fruit('bad', 9, 'not a date'),
    ]
    const w = fruitsPerWeek(fruits, now, 3)
    expect(w.map((b) => [b.fruits, b.points])).toEqual([[0, 0], [1, 5], [2, 10]])
  })
})

describe('difficultyHistogram / hardestTasks', () => {
  it('counts per difficulty with clamping', () => {
    const h = difficultyHistogram([fruit('a', 1, iso(2026, 1, 1)), fruit('b', 10, iso(2026, 1, 1)), fruit('c', 99, iso(2026, 1, 1))])
    expect(h[0]).toBe(1)
    expect(h[9]).toBe(2)
    expect(h.reduce((a, b) => a + b)).toBe(3)
  })

  it('keeps one row per task, hardest then most recent', () => {
    const rows = hardestTasks([
      fruit('run', 6, iso(2026, 1, 1)),
      fruit('run', 6, iso(2026, 1, 5)),
      fruit('tax', 9, iso(2026, 1, 2)),
      fruit('mail', 2, iso(2026, 1, 3)),
    ], 2)
    expect(rows.map((r) => r.taskId)).toEqual(['tax', 'run'])
    expect(rows[1].completedAt).toBe(iso(2026, 1, 5))
  })
})

describe('seasons', () => {
  const archive = [
    { generation: 1, species: 'maple', finalGrowthStage: 10, archivedAt: 200, fruits: [fruit('x', 8, iso(2026, 2, 1)), fruit('y', 4, iso(2026, 2, 1))] },
    { generation: 0, species: 'grove', finalGrowthStage: 4, archivedAt: 100, fruits: [fruit('z', 2, iso(2026, 1, 1))] },
  ]
  const seasons = seasonsFrom(archive, { generation: 2, species: 'pine', stage: 1, fruits: [fruit('w', 5, iso(2026, 3, 1))] })

  it('orders oldest first with the current season last', () => {
    expect(seasons.map((s) => s.species)).toEqual(['grove', 'maple', 'pine'])
    expect(seasons[2].archivedAt).toBeNull()
  })

  it('summarizes each season', () => {
    const rows = seasonSummaries(seasons)
    expect(rows[1]).toMatchObject({ fruits: 2, points: 12, avgDifficulty: 6, current: false })
    expect(rows[1].hardest!.taskId).toBe('x')
    expect(rows[2].current).toBe(true)
    expect(seasonSummaries([{ generation: 0, species: 'grove', stage: 0, fruits: [], archivedAt: null }])[0].avgDifficulty).toBeNull()
  })

  it('totals across seasons', () => {
    const t = totals(seasons, 2)
    expect(t).toMatchObject({ fruits: 4, points: 19, seasons: 2, worldTrees: 1, activeDays: 3 })
    expect(t.avgDifficulty).toBeCloseTo(4.75)
  })
})
