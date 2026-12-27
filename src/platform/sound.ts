/**
 * Opt-in sound (off by default, persisted under `task-tree-sound`).
 * Tones are synthesized with the Web Audio API: no asset files, nothing for
 * the CSP to block, nothing plays before the player turns sound on (that
 * click is the user gesture that unlocks the AudioContext).
 */

import { safeStorage } from './storage'

export const SOUND_KEY = 'task-tree-sound'

export function readSoundFlag(): boolean {
  return safeStorage.get(SOUND_KEY) === 'on'
}

export function writeSoundFlag(on: boolean): void {
  safeStorage.set(SOUND_KEY, on ? 'on' : 'off')
}

export interface Note {
  /** Hz */
  freq: number
  /** Start offset, seconds. */
  at: number
  /** Seconds. */
  dur: number
  gain: number
  type: OscillatorType
}

const PENTATONIC = [0, 2, 4, 7, 9] // major pentatonic: never sour
const midiToHz = (m: number) => 440 * 2 ** ((m - 69) / 12)

/**
 * Completion chime: harder tasks climb higher and ring with more notes
 * (D1 = a single soft pluck, D10 = a bright four-note arpeggio). Pure.
 */
export function completionNotes(difficulty: number): Note[] {
  const d = Math.min(10, Math.max(1, Math.round(Number.isFinite(difficulty) ? difficulty : 1)))
  const root = 64 + PENTATONIC[(d - 1) % 5] + (d > 5 ? 12 : 0) // E4 … E6 region
  const count = d <= 3 ? 1 : d <= 6 ? 2 : d <= 8 ? 3 : 4
  const steps = [0, 4, 7, 12]
  return Array.from({ length: count }, (_, i) => ({
    freq: midiToHz(root + steps[i]),
    at: i * 0.07,
    dur: 0.35 + i * 0.05 + (d >= 9 ? 0.25 : 0),
    gain: 0.12 - i * 0.015,
    type: (d >= 9 ? 'triangle' : 'sine') as OscillatorType,
  }))
}

/** Achievement / species unlock fanfare (starts after a completion chime). */
export function fanfareNotes(): Note[] {
  return [60, 64, 67, 72, 76].map((m, i) => ({ freq: midiToHz(m), at: 0.35 + i * 0.09, dur: i === 4 ? 0.7 : 0.25, gain: 0.1, type: 'triangle' as OscillatorType }))
}

/** End of a focus session: two calm bells. */
export function focusNotes(): Note[] {
  return [72, 79].map((m, i) => ({ freq: midiToHz(m), at: i * 0.35, dur: 1.2, gain: 0.1, type: 'sine' as OscillatorType }))
}

/** New-season swell: a low open fifth. */
export function seasonNotes(): Note[] {
  return [
    { freq: midiToHz(48), at: 0, dur: 1.2, gain: 0.1, type: 'sine' },
    { freq: midiToHz(55), at: 0.15, dur: 1.1, gain: 0.08, type: 'sine' },
    { freq: midiToHz(64), at: 0.3, dur: 1.0, gain: 0.06, type: 'sine' },
  ]
}

type AudioCtor = new () => AudioContext
let ctx: AudioContext | null = null

function audioContext(): AudioContext | null {
  if (ctx) return ctx
  const g = globalThis as unknown as { AudioContext?: AudioCtor; webkitAudioContext?: AudioCtor }
  const Ctor = g.AudioContext ?? g.webkitAudioContext
  if (!Ctor) return null
  try {
    ctx = new Ctor()
  } catch {
    ctx = null
  }
  return ctx
}

/** Play notes if sound is on. Never throws (audio is decoration). */
export function play(notes: readonly Note[], force = false): void {
  if (!force && !readSoundFlag()) return
  try {
    const ac = audioContext()
    if (!ac) return
    if (ac.state === 'suspended') void ac.resume()
    const t0 = ac.currentTime + 0.02
    for (const n of notes) {
      const osc = ac.createOscillator()
      const amp = ac.createGain()
      osc.type = n.type
      osc.frequency.value = n.freq
      // Short attack, exponential release: plucky, click-free.
      amp.gain.setValueAtTime(0.0001, t0 + n.at)
      amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, n.gain), t0 + n.at + 0.015)
      amp.gain.exponentialRampToValueAtTime(0.0001, t0 + n.at + n.dur)
      osc.connect(amp).connect(ac.destination)
      osc.start(t0 + n.at)
      osc.stop(t0 + n.at + n.dur + 0.05)
    }
  } catch {
    // ignore: no audio device, autoplay policy, etc.
  }
}

/** Test hook: drop the cached context. */
export function resetAudioForTests(): void {
  ctx = null
}
