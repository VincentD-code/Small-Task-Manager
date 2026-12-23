import { useEffect, useMemo, useRef, useState } from 'react'
import type { TaskFruit } from '../../domain/types'
import { fruitsInOrder, nodesByStage, planTimelapse } from '../../engine/timelapse'
import { paintThumbnail } from '../../engine/render/thumbnail'
import { prefersReducedMotion } from '../../engine/render/particles'
import { buttonSmall } from '../../ui/styles'

const VIEW_PX = 520
/** Whole replay lasts about this long, whatever the number of frames. */
const TARGET_MS = 9000

const fmt = (iso: string | null) => {
  if (!iso) return 'Seed'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

/**
 * Time-lapse of one season (review I-V2): the tree regrown from its seed,
 * fruit by fruit in completion order. Plays by itself unless the system asks
 * for reduced motion; the slider and step buttons always work.
 */
export function TimelapsePlayer({
  species,
  seed,
  finalStage,
  fruits,
  carry = 0,
  taskwood,
  lightSign,
}: {
  species: string
  seed: number
  finalStage: number
  fruits: readonly TaskFruit[]
  carry?: number
  taskwood: boolean
  lightSign: 1 | -1
}) {
  const ordered = useMemo(() => fruitsInOrder(fruits), [fruits])
  const frames = useMemo(() => planTimelapse(ordered, finalStage, carry), [ordered, finalStage, carry])
  const stages = useMemo(() => nodesByStage(species, seed, finalStage), [species, seed, finalStage])
  const reduced = useMemo(() => prefersReducedMotion(), [])
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(!reduced && frames.length > 1)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  const frame = frames[Math.min(index, frames.length - 1)]
  const last = frames.length - 1

  useEffect(() => {
    if (!playing) return
    const delay = Math.max(90, Math.min(700, TARGET_MS / Math.max(1, frames.length)))
    const id = setInterval(() => setIndex((i) => Math.min(last, i + 1)), delay)
    return () => clearInterval(id)
  }, [playing, frames.length, last])

  // Stop on the last frame (Play then offers Replay).
  useEffect(() => {
    if (playing && index >= last) setPlaying(false)
  }, [playing, index, last])

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx || !frame) return
    paintThumbnail(
      ctx,
      canvas.width,
      { species, seed, finalGrowthStage: frame.stage, nodes: stages[frame.stage] ?? stages[0], fruits: ordered.slice(0, frame.fruitCount) },
      { taskwood, lightSign },
    )
  }, [frame, species, seed, stages, ordered, taskwood, lightSign])

  const dpr = Math.min(3, Math.max(1, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1))
  const backing = Math.round(VIEW_PX * dpr)
  const label = `${fmt(frame.at)} · ${frame.fruitCount} of ${ordered.length} ${ordered.length === 1 ? 'fruit' : 'fruits'} · stage ${frame.stage}`

  return (
    <div className="space-y-3">
      <canvas
        ref={canvasRef}
        width={backing}
        height={backing}
        role="img"
        aria-label={`Time-lapse frame: ${label}`}
        className="mx-auto block aspect-square w-full max-w-[520px] rounded-lg border border-stone-700 bg-[#1c1917]"
      />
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
