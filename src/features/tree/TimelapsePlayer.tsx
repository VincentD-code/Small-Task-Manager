import { useEffect, useMemo, useState } from 'react'
import type { SkyPhase } from '../../domain/sky'
import type { TaskFruit } from '../../domain/types'
import { framePoints, fruitsInOrder, planTimelapse } from '../../engine/timelapse'
import { stageForPoints } from '../../engine/fruits'
import { prefersReducedMotion } from '../../platform/motion'
import { PixelTreeCanvas } from './PixelTreeCanvas'
import { buttonSmall } from '../../ui/styles'

/** Whole replay lasts about this long, whatever the number of frames. */
const TARGET_MS = 9000

const fmt = (iso: string | null) => {
  if (!iso) return 'Seed'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

/**
 * Time-lapse of one season (review I-V2): the pixel tree grown from its
 * seed, fruit by fruit in completion order, growing smoothly between frames
 * while it plays. Plays by itself unless the system asks for reduced motion;
 * the slider and step buttons always work.
 */
export function TimelapsePlayer({
  species,
  seed,
  finalPoints,
  fruits,
  carry = 0,
  taskwood,
  lightSign,
  scene,
  phase,
}: {
  species: string
  seed: number
  finalPoints: number
  fruits: readonly TaskFruit[]
  carry?: number
  taskwood: boolean
  lightSign: 1 | -1
  scene: string
  phase: SkyPhase
}) {
  const ordered = useMemo(() => fruitsInOrder(fruits), [fruits])
  const finalStage = stageForPoints(finalPoints)
  const frames = useMemo(() => planTimelapse(ordered, finalStage, carry), [ordered, finalStage, carry])
  const points = useMemo(() => framePoints(frames, ordered, finalPoints, carry), [frames, ordered, finalPoints, carry])
  const reduced = useMemo(() => prefersReducedMotion(), [])
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(!reduced && frames.length > 1)

  const frame = frames[Math.min(index, frames.length - 1)]
  const last = frames.length - 1

  const delay = Math.max(90, Math.min(700, TARGET_MS / Math.max(1, frames.length)))
  useEffect(() => {
    if (!playing) return
    const id = setInterval(() => setIndex((i) => Math.min(last, i + 1)), delay)
    return () => clearInterval(id)
  }, [playing, delay, last])

  // Stop on the last frame (Play then offers Replay).
  useEffect(() => {
    if (playing && index >= last) setPlaying(false)
  }, [playing, index, last])

  const shown = points[Math.min(index, points.length - 1)] ?? 0
  const label = `${fmt(frame.at)} · ${frame.fruitCount} of ${ordered.length} ${ordered.length === 1 ? 'fruit' : 'fruits'} · stage ${stageForPoints(shown)}`
  const frameFruits = useMemo(() => ordered.slice(0, frame.fruitCount), [ordered, frame.fruitCount])

  return (
    <div className="space-y-3">
      <div className="relative mx-auto aspect-square w-full max-w-[520px] overflow-hidden rounded-lg border border-stone-700">
        <PixelTreeCanvas
          species={species}
          seed={seed}
          points={shown}
          fruits={frameFruits}
          carry={carry}
          taskwood={taskwood}
          lightSign={lightSign}
          wilt={0}
          scene={scene}
          phase={phase}
          infuseMs={playing ? delay : 0}
          label={`Time-lapse frame: ${label}`}
        />
      </div>
      <p className="text-center text-sm text-stone-300" aria-live="off">{label}</p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          className={buttonSmall}
          onClick={() => {
            if (!playing && index >= last) setIndex(0)
            setPlaying((p) => !p)
          }}
          disabled={frames.length < 2}
        >
          {playing ? 'Pause' : index >= last ? 'Replay' : 'Play'}
        </button>
        <button type="button" className={buttonSmall} aria-label="Previous frame" onClick={() => { setPlaying(false); setIndex((i) => Math.max(0, i - 1)) }}>
          ‹
        </button>
        <input
          type="range"
          min={0}
          max={last}
          value={index}
          aria-label="Time-lapse position"
          aria-valuetext={label}
          onChange={(e) => {
            setPlaying(false)
            setIndex(Number(e.target.value))
          }}
          className="flex-1 accent-emerald-500"
        />
        <button type="button" className={buttonSmall} aria-label="Next frame" onClick={() => { setPlaying(false); setIndex((i) => Math.min(last, i + 1)) }}>
          ›
        </button>
      </div>
    </div>
  )
}
