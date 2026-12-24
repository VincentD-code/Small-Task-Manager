import { useEffect, useMemo, useRef, useState } from 'react'
import { PIXEL_RECIPES, pixelRecipeFor } from '../../engine/pixel/recipes'
import { generateSkeleton } from '../../engine/pixel/skeleton'
import { createPose, poseAt } from '../../engine/pixel/pose'
import { createWind, stepWind, WIND_DT } from '../../engine/pixel/wind'
import { createBuffer, rasterTree, treeFrame } from '../../engine/pixel/raster'
import { DEFAULT_SCENE, laySceneUnder, paintScene, sceneCover, SCENE_IDS } from '../../engine/pixel/scenery'
import { FIT_HEIGHT } from '../../engine/pixel/still'
import type { SkyPhase } from '../../domain/sky'
import { buttonSmall, toggleSmall } from '../../ui/styles'

const BUFFER_W = 320
const PHASES: readonly SkyPhase[] = ['dawn', 'day', 'dusk', 'night']
const INFUSE_MS = 2500
const GLOW_FADE_MS = 1800

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

/**
 * Pixel-tree lab: any species, seed, growth, wind and background through the real
 * generator, springs and rasterizer. Dev tab only; the real tree is untouched.
 */
export function PixelTreeLab() {
  const [species, setSpecies] = useState('grove')
  const [seed, setSeed] = useState(1234)
  const [points, setPoints] = useState(40)
  const [wind, setWind] = useState(1)
  const [scale, setScale] = useState(3)
  const [scene, setScene] = useState(DEFAULT_SCENE)
  const [phase, setPhase] = useState<SkyPhase>('day')
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const recipe = pixelRecipeFor(species)
  const skel = useMemo(() => generateSkeleton(recipe, seed), [recipe, seed])

  // Live values the animation loop reads without re-subscribing.
  const live = useRef({ points, wind, anim: null as null | { from: number; to: number; start: number }, glow: null as null | { from: number; to: number; end: number }, tap: 0 })
  live.current.points = live.current.anim ? live.current.points : points
  live.current.wind = wind

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const buf = createBuffer(BUFFER_W, FIT_HEIGHT)
    const backdrop = paintScene(scene, { width: buf.width, height: buf.height, ...treeFrame(buf, 1) }, phase, 1)
    const cover = sceneCover(scene, phase)
    const image = ctx.createImageData(buf.width, buf.height)
    const bytes = new Uint8ClampedArray(buf.data.buffer)
    const pose = createPose(skel)
    const windState = createWind(skel)
    let raf = 0
    let last = performance.now()
    let acc = 0
    const frame = (now: number) => {
      const L = live.current
      if (L.anim) {
        const k = Math.min(1, (now - L.anim.start) / INFUSE_MS)
        L.points = L.anim.from + (L.anim.to - L.anim.from) * ease(k)
        if (k >= 1) {
          L.glow = { from: L.anim.from, to: L.anim.to, end: now + GLOW_FADE_MS }
          L.anim = null
          setPoints(Math.round(L.points * 10) / 10)
        }
      }
      acc = Math.min(acc + (now - last) / 1000, WIND_DT * 4)
      last = now
      poseAt(skel, recipe, L.points, pose, windState.theta)
      while (acc >= WIND_DT) {
        stepWind(windState, skel, pose, recipe, L.wind, L.tap)
        L.tap = 0
        acc -= WIND_DT
      }
      poseAt(skel, recipe, L.points, pose, windState.theta)
      const glow = L.anim
        ? { from: L.anim.from, to: L.points, strength: 0.6 }
        : L.glow && now < L.glow.end
          ? { from: L.glow.from, to: L.glow.to, strength: 0.6 * ((L.glow.end - now) / GLOW_FADE_MS) }
          : undefined
      rasterTree(buf, skel, pose, recipe, { lightSign: 1, t: windState.t, wind: L.wind, glow, treeScale: 1, cover })
      laySceneUnder(buf, backdrop)
      image.data.set(bytes)
      ctx.putImageData(image, 0, 0)
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [skel, recipe, scene, phase])

  const infuse = () => {
    const L = live.current
    if (L.anim) return
    const to = Math.min(100, L.points + 10)
    L.anim = { from: L.points, to, start: performance.now() }
  }

  return (
    <div className="w-full min-w-0 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {Object.keys(PIXEL_RECIPES).map((id) => (
          <button key={id} type="button" aria-pressed={species === id} className={toggleSmall(species === id)} onClick={() => setSpecies(id)}>
            {id}
          </button>
        ))}
        <button type="button" className={buttonSmall} onClick={() => setSeed((s) => (Math.imul(s, 1103515245) + 12345) >>> 0)}>
          New seed
        </button>
        <button type="button" className={buttonSmall} onClick={infuse}>
          Infuse +10
        </button>
        <button type="button" className={buttonSmall} onClick={() => (live.current.tap = 6)}>
          Shake
        </button>
        <span className="text-xs text-stone-400">
          seed {seed} · {skel.segments.length} segments · {skel.clumps.length} clumps
        </span>
      </div>
      <div className="grid gap-2 sm:grid-cols-3 text-xs text-stone-300">
        <label className="flex items-center gap-2">
          Growth {points.toFixed(1)}
          <input aria-label="Growth points" type="range" min={0} max={100} step={0.5} value={points} onChange={(e) => setPoints(Number(e.target.value))} className="flex-1" />
        </label>
        <label className="flex items-center gap-2">
          Wind {wind.toFixed(1)}
          <input aria-label="Wind" type="range" min={0} max={3} step={0.1} value={wind} onChange={(e) => setWind(Number(e.target.value))} className="flex-1" />
        </label>
        <label className="flex items-center gap-2">
          Pixel scale {scale}×
          <input aria-label="Pixel scale" type="range" min={1} max={5} step={1} value={scale} onChange={(e) => setScale(Number(e.target.value))} className="flex-1" />
        </label>
      </div>
      <div className="flex flex-wrap gap-2 text-xs text-stone-300">
        <label className="flex items-center gap-2">
          Background
          <select value={scene} onChange={(e) => setScene(e.target.value)} className="bg-stone-800 border border-stone-700 rounded px-1.5 py-1">
            {SCENE_IDS.map((id) => (
              <option key={id}>{id}</option>
            ))}
          </select>
        </label>
        {PHASES.map((ph) => (
          <button key={ph} type="button" aria-pressed={phase === ph} className={toggleSmall(phase === ph)} onClick={() => setPhase(ph)}>
            {ph}
          </button>
        ))}
      </div>
      <div className="overflow-auto rounded-lg border border-stone-700">
        <canvas
          ref={canvasRef}
          width={BUFFER_W}
          height={FIT_HEIGHT}
          aria-label="Pixel tree lab"
          role="img"
          style={{ width: BUFFER_W * scale, height: FIT_HEIGHT * scale, imageRendering: 'pixelated' }}
          className="block mx-auto"
        />
      </div>
    </div>
  )
}
