import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { completionNotes, fanfareNotes, play, readSoundFlag, resetAudioForTests, seasonNotes, SOUND_KEY, writeSoundFlag } from './sound'

describe('sound notes', () => {
  it('harder tasks ring higher and with more notes', () => {
    const d1 = completionNotes(1)
    const d10 = completionNotes(10)
    expect(d1).toHaveLength(1)
    expect(d10).toHaveLength(4)
    expect(Math.max(...d10.map((n) => n.freq))).toBeGreaterThan(Math.max(...d1.map((n) => n.freq)))
    for (let d = 1; d <= 10; d++) {
      const counts = completionNotes(d).length
      expect(counts).toBeGreaterThanOrEqual(completionNotes(Math.max(1, d - 1)).length)
    }
  })

  it('clamps bad difficulty input and keeps every note sane', () => {
    for (const notes of [completionNotes(NaN), completionNotes(-5), completionNotes(99), fanfareNotes(), seasonNotes()]) {
      expect(notes.length).toBeGreaterThan(0)
      for (const n of notes) {
        expect(n.freq).toBeGreaterThan(50)
        expect(n.freq).toBeLessThan(5000)
        expect(n.gain).toBeGreaterThan(0)
        expect(n.gain).toBeLessThanOrEqual(0.15)
        expect(n.dur).toBeGreaterThan(0)
      }
    }
    expect(Math.min(...fanfareNotes().map((n) => n.at))).toBeGreaterThan(0.3)
  })
})

describe('sound playback', () => {
  const started: number[] = []
  class FakeCtx {
    state = 'running'
    currentTime = 0
    destination = {}
    resume = vi.fn()
    createOscillator() {
      return { type: 'sine', frequency: { value: 0 }, connect: (x: unknown) => x, start: (t: number) => started.push(t), stop: () => {} }
    }
    createGain() {
      return { gain: { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} }, connect: (x: unknown) => x }
    }
  }

  beforeEach(() => {
    started.length = 0
    localStorage.clear()
    resetAudioForTests()
    vi.stubGlobal('AudioContext', FakeCtx)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('is opt-in: silent until the flag is on', () => {
    expect(readSoundFlag()).toBe(false)
    play(completionNotes(5))
    expect(started).toHaveLength(0)
    writeSoundFlag(true)
    expect(localStorage.getItem(SOUND_KEY)).toBe('on')
    play(completionNotes(5))
    expect(started).toHaveLength(2)
  })

  it('force plays the preview even before the flag is stored', () => {
    play(completionNotes(1), true)
    expect(started).toHaveLength(1)
  })

  it('never throws without Web Audio', () => {
    vi.stubGlobal('AudioContext', undefined)
    resetAudioForTests()
    writeSoundFlag(true)
    expect(() => play(fanfareNotes())).not.toThrow()
  })
})
