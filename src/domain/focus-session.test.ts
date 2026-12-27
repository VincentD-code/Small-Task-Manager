import { describe, expect, it } from 'vitest'
import { budShare, clockLabel, focusProgress, newFocusSession, parseFocusMinutes, parseFocusSession } from './focus-session'

const T0 = Date.UTC(2026, 11, 27, 9)
const at = (min: number) => T0 + min * 60_000
const timer = (trackedSeconds: number, startMin: number | null) => ({ trackedSeconds, timerStartedAt: startMin === null ? null : new Date(at(startMin)).toISOString() })

describe('focus session', () => {
  it('counts from where the task timer stood, and waits while it is paused', () => {
    const s = newFocusSession({ id: 't', ...timer(600, null) }, 25, T0, 'bud')
    expect(focusProgress(s, timer(600, 0), at(5))).toEqual({ share: 0.2, secondsLeft: 1200, running: true, overrun: 0 })
    // Paused after 10 minutes: an hour later nothing has moved.
    expect(focusProgress(s, timer(1200, null), at(70))).toEqual({ share: 0.4, secondsLeft: 900, running: false, overrun: 0 })
  })

  it('stops at the full time and says by how much the timer ran over', () => {
    const s = newFocusSession({ id: 't', ...timer(0, null) }, 15, T0, 'bud')
    expect(focusProgress(s, timer(0, 0), at(20))).toMatchObject({ share: 1, secondsLeft: 0, overrun: 300 })
    expect(focusProgress({ ...s, finished: true }, timer(0, null), at(20))).toMatchObject({ share: 1, running: false })
  })

  it('round-trips through storage and drops anything malformed', () => {
    const s = newFocusSession({ id: 't', ...timer(0, null) }, 45, T0, 'bud')
    expect(parseFocusSession(JSON.stringify(s))).toEqual(s)
    for (const bad of [null, '', 'null', '{', '[]', '{"taskId":"t"}', '{"taskId":"t","budId":"b","baseSeconds":-1}']) expect(parseFocusSession(bad)).toBeNull()
    expect(parseFocusMinutes('7')).toBe(25)
    expect(parseFocusMinutes('45')).toBe(45)
  })

  it('another round on the same task keeps its ripe bud', () => {
    const first = { ...newFocusSession({ id: 't', ...timer(0, null) }, 25, T0, 'bud'), finished: true }
    const second = newFocusSession({ id: 't', ...timer(1500, null) }, 25, at(30), 'new', first)
    expect(second).toMatchObject({ budId: first.budId, rounds: 1, finished: false })
    expect(budShare(second, focusProgress(second, timer(1500, 30), at(31)))).toBe(1)
    expect(newFocusSession({ id: 'other', ...timer(0, null) }, 25, at(30), 'new', first)).toMatchObject({ rounds: 0 })
  })

  it('reads like a clock', () => {
    expect([clockLabel(1500), clockLabel(61), clockLabel(0)]).toEqual(['25:00', '1:01', '0:00'])
  })
})
