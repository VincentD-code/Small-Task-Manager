import { describe, expect, it } from 'vitest'
import { framePoints, fruitsInOrder, MAX_TIMELAPSE_FRAMES, nodesByStage, planTimelapse } from './timelapse'
import { advanceTreeToStage, createNewTree } from './tree-growth'

const fruit = (id: string, difficulty: number, completedAt: string) => ({ id, difficulty: difficulty as 1, completedAt })

describe('planTimelapse', () => {
  it('opens on the seed and adds one frame per fruit in completion order', () => {
    const frames = planTimelapse([fruit('b', 10, '2026-12-02T00:00:00Z'), fruit('a', 1, '2026-12-01T00:00:00Z')], 10)
    expect(frames.map((f) => f.fruitCount)).toEqual([0, 1, 2])
    expect(frames[0]).toMatchObject({ stage: 0, at: null })
    expect(frames[1].at).toBe('2026-12-01T00:00:00Z')
    // Stages only grow, and the last frame shows the season as it ended.
    for (let i = 1; i < frames.length; i++) expect(frames[i].stage).toBeGreaterThanOrEqual(frames[i - 1].stage)
    expect(frames.at(-1)?.stage).toBe(10)
  })

  it('never shows more than the final stage, and starts from the carry', () => {
    const frames = planTimelapse([fruit('a', 10, '2026-12-01T00:00:00Z')], 3, 16)
    expect(frames[0].stage).toBe(3)
    expect(frames.every((f) => f.stage <= 3)).toBe(true)
  })

  it('caps long seasons but keeps every stage change and the ends', () => {
    const many = Array.from({ length: 400 }, (_, i) => fruit(`f${i}`, 1 + (i % 3), new Date(Date.UTC(2026, 0, 1) + i * 3_600_000).toISOString()))
    const frames = planTimelapse(many, 10)
    expect(frames.length).toBeLessThanOrEqual(MAX_TIMELAPSE_FRAMES)
    expect(frames[0].fruitCount).toBe(0)
    expect(frames.at(-1)?.fruitCount).toBe(400)
    const full = planTimelapse(many.slice(0, 119), 10)
    const stagesSeen = new Set(frames.map((f) => f.stage))
    for (const f of full) if (f.stage < 10) expect(stagesSeen.has(f.stage)).toBe(true)
  })

  it('orders equal completion times stably', () => {
    const t = '2026-12-01T00:00:00Z'
    expect(fruitsInOrder([fruit('x', 1, t), fruit('y', 1, t)]).map((f) => f.id)).toEqual(['x', 'y'])
  })
})

describe('nodesByStage', () => {
  it('regrows the same tree the store grew stage by stage', () => {
    const stages = nodesByStage('grove', 1234, 5)
    expect(stages).toHaveLength(6)
    expect(stages[0]).toHaveLength(1)
    // The store may jump several stages at once (e.g. a hard task): same result.
    const jumped = advanceTreeToStage(createNewTree('grove', 1234), 5).state
    expect(stages[5]).toEqual(jumped.nodes)
  })

  it('gives each frame the points reached so far, ending on the final points', () => {
    const ordered = [
      { id: 'a', difficulty: 4 as const, completedAt: '2026-12-01T10:00:00Z' },
      { id: 'b', difficulty: 4 as const, completedAt: '2026-12-02T10:00:00Z' },
    ]
    const frames = planTimelapse(ordered, 3)
    const pts = framePoints(frames, ordered, 9)
    expect(pts[0]).toBe(0)
    expect(pts[1]).toBeGreaterThan(0)
    expect(pts[1]).toBeLessThanOrEqual(9)
    expect(pts[pts.length - 1]).toBe(9)
    for (let i = 1; i < pts.length; i++) expect(pts[i]).toBeGreaterThanOrEqual(pts[i - 1])
  })
})
