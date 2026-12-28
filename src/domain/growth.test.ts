import { describe, expect, it } from 'vitest'
import { sanitizeFruit } from './sanitize'
import { fruitGrowth, timeFactor, workMinutes } from './growth'

const work = (over: object) => workMinutes({ trackedSeconds: 0, timerStartedAt: null, earlierSeconds: 0, estimatedTime: 0, ...over }, 0)

describe('growth by difficulty and time', () => {
  it('counts an hour once, more time for more, within limits', () => {
    expect([15, 60, 240, 540, 5000].map(timeFactor)).toEqual([0.5, 1, 2, 3, 3])
    expect([1, 0, -5, NaN, undefined].map((m) => timeFactor(m))).toEqual([0.5, 1, 1, 1, 1])
    expect([15, 60, 240].map((minutes) => fruitGrowth({ difficulty: 6, minutes }))).toEqual([3, 6, 12])
    // Every finished task grows the tree; without a time it is worth its difficulty, as before v20.
    expect(fruitGrowth({ difficulty: 1, minutes: 5 })).toBe(1)
    expect([1, 5, 10].map((difficulty) => fruitGrowth({ difficulty }))).toEqual([1, 5, 10])
  })

  it('harder and longer never grow less', () => {
    for (let d = 1; d <= 10; d++) {
      for (let m = 5; m < 700; m += 5) {
        expect(fruitGrowth({ difficulty: d, minutes: m + 5 })).toBeGreaterThanOrEqual(fruitGrowth({ difficulty: d, minutes: m }))
        if (d < 10) expect(fruitGrowth({ difficulty: d + 1, minutes: m })).toBeGreaterThanOrEqual(fruitGrowth({ difficulty: d, minutes: m }))
      }
    }
  })

  it('takes tracked time first, then the estimate, and only this round of a repeating task', () => {
    expect(work({ trackedSeconds: 5400, estimatedTime: 30 })).toBe(90)
    expect(work({ estimatedTime: 30 })).toBe(30)
    // A timer started by accident doesn't hide the estimate.
    expect(work({ trackedSeconds: 60, estimatedTime: 120 })).toBe(120)
    expect(work({ trackedSeconds: 36000, earlierSeconds: 34200, estimatedTime: 120 })).toBe(30)
    expect(work({ trackedSeconds: 36000, earlierSeconds: 36000 })).toBeUndefined()
    expect(work({})).toBeUndefined()
  })

  it('repairs a saved time', () => {
    const load = (minutes: unknown) => sanitizeFruit({ id: 'f', taskId: 't', difficulty: 3, completedAt: 'x', minutes })?.minutes
    expect([90.7, 99999, -1, 0, '60', null, undefined].map(load)).toEqual([90, 10080, undefined, undefined, undefined, undefined, undefined])
  })
})
