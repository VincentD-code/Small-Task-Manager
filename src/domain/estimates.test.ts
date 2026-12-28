import { describe, expect, it } from 'vitest'
import { similarKey, suggestEstimate } from './estimates'
import { sanitizeTask } from '../state/taskStore'

const minutes = (name: string) => suggestEstimate(name, [])?.minutes ?? null
const past = (name: string, over: object = {}) => sanitizeTask({ id: name, name, createdAt: '2026-12-01T10:00:00Z', ...over })

describe('estimate suggestions', () => {
  it('knows typical times, the specific one first', () => {
    expect(minutes('Do the laundry')).toBe(120)
    expect(minutes('Put clothes in the dryer')).toBe(150)
    expect(minutes('Quick wash for the gym clothes')).toBe(30)
    expect(minutes('Empty the dishwasher')).toBe(10)
    expect(minutes('Write essay on Kant')).toBe(240)
    expect(suggestEstimate('Laundry', [])?.steps).toHaveLength(3)
  })

  it('stays quiet when it has no idea', () => {
    for (const name of ['', 'GEE', 'Buy a birthday present', 'Recall the theorem', 'Fix the runtime error']) expect(minutes(name)).toBeNull()
  })

  it('counts pages', () => {
    expect(minutes('Read 30 pages of Griffiths')).toBe(150)
    expect(minutes('NV pages 20-31')).toBe(60)
    expect(minutes('Read 5000 pages')).toBe(600)
  })

  it("prefers the user's own times: tracked, then the newest estimate", () => {
    const tasks = [
      past('GEE ch. 1', { estimatedTime: 60 }),
      past('GEE ch. 2', { estimatedTime: 90, createdAt: '2026-12-05T10:00:00Z' }),
      past('Laundry', { isCompleted: true, trackedSeconds: 47 * 60 }),
      past('Laundry ', { isCompleted: true, trackedSeconds: 52 * 60 }),
      past('Stretch', { isCompleted: true, repeatType: 'daily', trackedSeconds: 90_000 }),
    ]
    expect(suggestEstimate('GEE ch. 3', tasks)).toMatchObject({ minutes: 90, source: 'yours' })
    expect(suggestEstimate('laundry', tasks)).toMatchObject({ minutes: 50, source: 'tracked' })
    expect(suggestEstimate('Stretch', tasks)).toMatchObject({ minutes: 20, source: 'typical' })
    expect(similarKey('GEE ch. 3')).toBe('gee ch')
  })
})
