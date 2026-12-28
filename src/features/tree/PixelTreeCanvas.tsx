import { useEffect, useMemo, useRef, useState } from 'react'
import type { TaskFruit } from '../../domain/types'
import { pixelRecipeFor } from '../../engine/pixel/recipes'
import { generateSkeleton } from '../../engine/pixel/skeleton'
import { createPose, poseAt } from '../../engine/pixel/pose'
import { createWind, stepWind, WIND_DT } from '../../engine/pixel/wind'
import { createBuffer, fruitPoint, rasterTree, treeFrame, type PixelBuffer } from '../../engine/pixel/raster'
import { isFruitOfBud, pixelBud, pixelFruitAnchors, type PixelBud, type PixelFruit } from '../../engine/pixel/fruits'
import { growthPointsFor } from '../../engine/fruits'
import { pixelLayout } from '../../engine/pixel/still'
import { laySceneUnder, paintScene, sceneCover } from '../../engine/pixel/scenery'
import type { SkyPhase } from '../../domain/sky'
import { burstSparks, fruitMotions, kickBranch, popScale, shedLeaves, shedRate, stepFruits, stepParticles, type FruitMotion, type TreeParticle } from '../../engine/pixel/motion'
import { SeededRandom } from '../../engine/rng'
import { readParticlesFlag, readWindFlag } from '../../platform/flags'
import { prefersReducedMotion } from '../../platform/motion'

const INFUSE_MS = 2500
const GLOW_FADE_MS = 1800
const TAP_IMPULSE = 5
/** The wind steps at 60 Hz; faster screens skip the frames in between. */
const MIN_FRAME_MS = 1000 / 60 - 3
/** Behind other screens half that is plenty, and leaves room for typing. */
const CALM_FRAME_MS = 1000 / 30 - 3
/** How hard a rooting fruit bounces its branch. */
const ROOT_KICK = 1.6
/** Leaves a tap shakes loose. */
const TAP_LEAVES = 5

/**
 * Growth and fruits last shown per tree (seed), for this session: opening the
 * Tree tab after completing tasks elsewhere grows the tree from where you last
 * saw it, and the new fruits root then.
 */
const seenBySeed = new Map<number, { points: number; fruits: ReadonlySet<string> }>()

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

export interface FruitHit {
  id: string
  /** CSS px relative to the canvas, at the fruit's top. */
  x: number
  y: number
}

/**
 * The live pixel tree (docs/briefs/pixel-tree-brief.md). Draws at a whole
 * number of device pixels per tree pixel, sways in the wind, and grows
 * smoothly when `points` rises (a task was completed); new fruits then pop in
 * and bounce their branch. Settings can turn off the wind and the loose
 * leaves and sparks. Still under reduced motion: growth appears at once.
 * Paused while the tab is hidden.
 */
export function PixelTreeCanvas({
  species,
  seed,
  points,
  fruits,
  carry,
  taskwood,
  lightSign,
  wilt,
  scene,
  phase,
  onFruitTap,
  onFruitHover,
  bud = null,
  infuseMs = INFUSE_MS,
  remember = false,
  calm = false,
  label,
}: {
  species: string
  seed: number
  points: number
  fruits: readonly TaskFruit[]
  carry: number
  taskwood: boolean
  lightSign: 1 | -1
  wilt: number
  /** Background, and the time of day it is drawn in. */
  scene: string
  phase: SkyPhase
  onFruitTap?: (id: string | null) => void
  onFruitHover?: (hit: FruitHit | null) => void
  /** The running focus session's bud. */
  bud?: PixelBud | null
  /** How long a rise in points takes to grow in. */
  infuseMs?: number
  /** Live tree only: grow from where it was last seen this session. */
  remember?: boolean
  /** Draw at 30 frames a second (the backdrop). */
  calm?: boolean
  /** Accessible name; without one the canvas is decorative. */
  label?: string
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const recipe = pixelRecipeFor(species)
  const skel = useMemo(() => generateSkeleton(recipe, seed), [recipe, seed])
  const anchors = useMemo(() => pixelFruitAnchors(skel, fruits, carry), [skel, fruits, carry])

  const budFruit = useMemo(
    () => (bud && points > 0 ? pixelBud(skel, bud, growthPointsFor(fruits, carry), points) : null),
    [skel, bud, fruits, carry, points],
  )

  // Everything the frame loop reads, updated on every render.
  const seen = remember ? seenBySeed.get(seed) : undefined
  const startAt = Math.min(points, seen?.points ?? points)
  const live = useRef({
    target: startAt,
    shown: startAt,
    anim: null as null | { from: number; to: number; start: number; ms: number },
    glow: null as null | { from: number; to: number; end: number },
    impulse: 0,
    anchors: null as null | typeof anchors,
    motion: [] as FruitMotion[],
    seenFruits: new Set<string>() as ReadonlySet<string>,
    bud: null as null | PixelFruit,
    taskwood,
    lightSign,
    wilt,
    dirty: true,
    size: { scale: 1, dpr: 1, treeScale: 1 },
    scene,
    phase,
    // The painted background; null = paint it on the next frame.
    backdrop: null as null | Uint32Array,
    pose: null as null | ReturnType<typeof createPose>,
    buf: null as null | PixelBuffer,
    hover: null as null | { x: number; y: number },
  })
  const L = live.current
  const reduced = useMemo(() => prefersReducedMotion(), [])
  // Settings prefs; the Tree tab remounts this view, so read once.
  const [windOn] = useState(() => readWindFlag())
  const [particlesOn] = useState(() => readParticlesFlag())

  // Growth: animate up (a completed task), jump down (undo, new season).
  if (points !== L.target) {
    if (points > L.target && !reduced && infuseMs > 0) {
      L.anim = { from: L.shown, to: points, start: performance.now(), ms: infuseMs }
    } else {
      L.anim = null
      L.shown = points
    }
    L.target = points
    L.dirty = true
  }
  if (L.anchors !== anchors) {
    // Fruits that joined since the last look root once their branch has grown.
    const first = L.anchors === null
    const known = (id: string) => reduced || infuseMs === 0 || (L.bud !== null && isFruitOfBud(id, L.bud.fruitId)) || (first && (seen ? seen.fruits.has(id) : true))
    L.motion = fruitMotions(anchors, L.motion, known, L.anim ? (L.anim.ms * 0.85) / 1000 : 0.2)
    L.seenFruits = new Set(anchors.map((a) => a.fruitId))
    L.anchors = anchors
    L.dirty = true
  }
  if (L.bud !== budFruit || L.taskwood !== taskwood || L.lightSign !== lightSign || L.wilt !== wilt) L.dirty = true
  if (L.scene !== scene || L.phase !== phase || L.lightSign !== lightSign) {
    L.backdrop = null
    L.dirty = true
  }
  L.scene = scene
  L.phase = phase
  L.bud = budFruit
  L.taskwood = taskwood
  L.lightSign = lightSign
  L.wilt = wilt

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const pose = createPose(skel)
    const wind = createWind(skel)
    L.pose = pose
    L.dirty = true
    // Fresh buffer per run (a remount must not reuse the last run's size check).
    L.buf = null
    let image: ImageData | null = null
    let bytes: Uint8ClampedArray | null = null

    const resize = () => {
      const cssW = Math.max(100, canvas.clientWidth || 400)
      const cssH = Math.max(100, canvas.clientHeight || 400)
      const dpr = Math.min(3, window.devicePixelRatio || 1)
      const { scale, bufW: w, bufH: h, treeScale } = pixelLayout(cssW * dpr, cssH * dpr)
      if (L.buf && L.buf.width === w && L.buf.height === h && L.size.scale === scale) return
      L.buf = createBuffer(w, h)
      L.backdrop = null
      L.size = { scale, dpr, treeScale }
      canvas.width = L.buf.width
      canvas.height = L.buf.height
      image = ctx.createImageData(L.buf.width, L.buf.height)
      bytes = new Uint8ClampedArray(L.buf.data.buffer)
      L.dirty = true
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(canvas)

    let raf = 0
    let last = performance.now()
    let acc = 0
    const rng = new SeededRandom(seed)
    const particles: TreeParticle[] = []
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      const buf = L.buf
      if (!buf || !image || !bytes || document.hidden) {
        last = now
        return
      }
      if (now - last < (calm ? CALM_FRAME_MS : MIN_FRAME_MS)) return
      if (L.anim) {
        const k = Math.max(0, Math.min(1, (now - L.anim.start) / L.anim.ms))
        L.shown = L.anim.from + (L.anim.to - L.anim.from) * ease(k)
        if (k >= 1) {
          L.glow = { from: L.anim.from, to: L.anim.to, end: now + GLOW_FADE_MS }
          L.anim = null
        }
        L.dirty = true
      }
      const glowing = L.glow && now < L.glow.end
      if (reduced && !L.dirty && !glowing) return
      const { treeScale } = L.size
      const strength = reduced || !windOn ? 0 : 1
      const anchorsNow = L.anchors ?? []
      let dt = 0
      if (!reduced) {
        acc = Math.min(acc + (now - last) / 1000, WIND_DT * 4)
        poseAt(skel, recipe, L.shown, pose, wind.theta, L.wilt)
        if (L.impulse > 0 && particlesOn) shedLeaves(particles, skel, pose, recipe, rng, TAP_LEAVES)
        while (acc >= WIND_DT) {
          stepWind(wind, skel, pose, recipe, strength, L.impulse)
          L.impulse = 0
          acc -= WIND_DT
          dt += WIND_DT
        }
      }
      last = now
      poseAt(skel, recipe, L.shown, pose, reduced ? undefined : wind.theta, L.wilt)
      if (dt > 0) {
        for (const i of stepFruits(L.motion, anchorsNow, pose, wind.t, strength, dt)) {
          const a = anchorsNow[i]
          kickBranch(wind, skel, a.seg, ROOT_KICK)
          // Hard tasks burst in their own colour; a World Tree always celebrates.
          if (particlesOn && (a.difficulty >= 9 || L.target >= 100)) {
            const p = fruitPoint(pose, a)
            burstSparks(particles, p.x, p.y, [a.color, 0xffffff], rng)
          }
        }
        if (particlesOn && rng.next() < shedRate(recipe, wind.t, strength) * dt) shedLeaves(particles, skel, pose, recipe, rng, 1)
        stepParticles(particles, wind.t, strength, dt)
      }
      const glow = L.anim
        ? { from: L.anim.from, to: L.shown, strength: 0.6 }
        : glowing
          ? { from: L.glow!.from, to: L.glow!.to, strength: 0.6 * ((L.glow!.end - now) / GLOW_FADE_MS) }
          : undefined
      rasterTree(buf, skel, pose, recipe, {
        lightSign: L.lightSign,
        t: wind.t,
        wind: strength,
        glow,
        treeScale,
        // The bud comes last: it has no motion of its own.
        fruits: L.bud ? [...anchorsNow, L.bud] : anchorsNow,
        fruitMotion: L.motion,
        particles,
        taskwood: L.taskwood,
        wilt: L.wilt,
        cover: sceneCover(L.scene, L.phase),
      })
      L.backdrop ??= paintScene(L.scene, { width: buf.width, height: buf.height, ...treeFrame(buf, treeScale) }, L.phase, L.lightSign)
      laySceneUnder(buf, L.backdrop)
      image.data.set(bytes)
      ctx.putImageData(image, 0, 0)
      L.dirty = false
      if (remember) seenBySeed.set(seed, { points: L.anim ? L.shown : L.target, fruits: L.seenFruits })
      // Hover follows swaying fruit (reported only when it changes).
      if (L.hover) reportHover(hitAt(L.hover.x, L.hover.y))
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      L.pose = null
    }
    // L is a stable ref object; recipe follows skel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [skel, reduced, calm])

  const onHoverRef = useRef(onFruitHover)
  onHoverRef.current = onFruitHover
  const lastHover = useRef<FruitHit | null>(null)
  const reportHover = (hit: FruitHit | null) => {
    const prev = lastHover.current
    const same = prev === hit || (prev && hit && prev.id === hit.id && Math.abs(prev.x - hit.x) < 2 && Math.abs(prev.y - hit.y) < 2)
    if (same) return
    lastHover.current = hit
    onHoverRef.current?.(hit)
  }

  /** Fruit under a CSS-px point on the canvas, with its CSS-px anchor. */
  const hitAt = (cssX: number, cssY: number): FruitHit | null => {
    const { buf, pose, size } = L
    if (!buf || !pose || !L.anchors?.length) return null
    const k = size.dpr / size.scale
    const bx = cssX * k
    const by = cssY * k
    const { sc, cx, groundY } = treeFrame(buf, size.treeScale)
    let best: FruitHit | null = null
    let bestD = Infinity
    for (let i = 0; i < L.anchors.length; i++) {
      const f = L.anchors[i]
      if (pose.grown[f.seg] === 0 || popScale(L.motion[i].age) <= 0) continue
      const p = fruitPoint(pose, f, L.motion[i].swing)
      const fx = cx + p.x * sc
      const fy = groundY - p.y * sc
      const r = f.size * sc + 2.5
      const d = Math.hypot(fx - bx, fy - by)
      if (d <= r && d < bestD) {
        bestD = d
        best = { id: f.fruitId, x: fx / k, y: (fy - f.size * sc) / k }
      }
    }
    return best
  }

  return (
    <canvas
      ref={canvasRef}
      aria-hidden={label ? undefined : true}
      role={label ? 'img' : undefined}
      aria-label={label}
      className="absolute inset-0 h-full w-full"
      style={{ imageRendering: 'pixelated' }}
      onPointerDown={(e) => {
        const rect = e.currentTarget.getBoundingClientRect()
        const hit = hitAt(e.clientX - rect.left, e.clientY - rect.top)
        if (!reduced) L.impulse = TAP_IMPULSE
        onFruitTap?.(hit ? hit.id : null)
      }}
      onPointerMove={(e) => {
        if (e.pointerType !== 'mouse') return
        const rect = e.currentTarget.getBoundingClientRect()
        L.hover = { x: e.clientX - rect.left, y: e.clientY - rect.top }
        if (reduced) reportHover(hitAt(L.hover.x, L.hover.y))
      }}
      onPointerLeave={() => {
        L.hover = null
        reportHover(null)
      }}
    />
  )
}
