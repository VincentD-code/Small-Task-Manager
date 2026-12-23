import { useEffect, useMemo, useRef } from 'react'
import type { TaskFruit } from '../../domain/types'
import { pixelRecipeFor } from '../../engine/pixel/recipes'
import { generateSkeleton } from '../../engine/pixel/skeleton'
import { createPose, poseAt } from '../../engine/pixel/pose'
import { createWind, stepWind, WIND_DT } from '../../engine/pixel/wind'
import { createBuffer, fruitPoint, rasterTree, treeFrame, type PixelBuffer } from '../../engine/pixel/raster'
import { pixelFruitAnchors } from '../../engine/pixel/fruits'
import { FIT_HEIGHT, pixelLayout } from '../../engine/pixel/still'
import { prefersReducedMotion } from '../../platform/motion'

const INFUSE_MS = 2500
const GLOW_FADE_MS = 1800
const TAP_IMPULSE = 5
const ROOT_IMPULSE = 3

/**
 * Growth last shown per tree (seed), for this session: opening the Tree tab
 * after completing tasks elsewhere grows the tree from where you last saw it.
 */
const shownBySeed = new Map<number, number>()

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
 * smoothly when `points` rises (a task was completed). Still under reduced
 * motion: no wind, growth appears at once. Paused while the tab is hidden.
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
  onFruitTap,
  onFruitHover,
  infuseMs = INFUSE_MS,
  remember = false,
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
  onFruitTap?: (id: string | null) => void
  onFruitHover?: (hit: FruitHit | null) => void
  /** How long a rise in points takes to grow in. */
  infuseMs?: number
  /** Live tree only: grow from where it was last seen this session. */
  remember?: boolean
  /** Accessible name; without one the canvas is decorative. */
  label?: string
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const recipe = pixelRecipeFor(species)
  const skel = useMemo(() => generateSkeleton(recipe, seed), [recipe, seed])
  const anchors = useMemo(() => pixelFruitAnchors(skel, fruits, carry), [skel, fruits, carry])

  // Everything the frame loop reads, updated on every render.
  const startAt = remember ? Math.min(points, shownBySeed.get(seed) ?? points) : points
  const live = useRef({
    target: startAt,
    shown: startAt,
    anim: null as null | { from: number; to: number; start: number; ms: number },
    glow: null as null | { from: number; to: number; end: number },
    impulse: 0,
    anchors,
    taskwood,
    lightSign,
    wilt,
    dirty: true,
    fruitCount: fruits.length,
    size: { scale: 1, dpr: 1 },
    pose: null as null | ReturnType<typeof createPose>,
    buf: null as null | PixelBuffer,
    hover: null as null | { x: number; y: number },
  })
  const L = live.current
  const reduced = useMemo(() => prefersReducedMotion(), [])

  // Growth: animate up (a completed task), jump down (undo, new season).
  if (points !== L.target) {
    if (points > L.target && !reduced) {
      L.anim = { from: L.shown, to: points, start: performance.now(), ms: infuseMs }
    } else {
      L.anim = null
      L.shown = points
    }
    L.target = points
    L.dirty = true
  }
  if (fruits.length > L.fruitCount && !reduced) L.impulse = ROOT_IMPULSE
  L.fruitCount = fruits.length
  if (L.anchors !== anchors || L.taskwood !== taskwood || L.lightSign !== lightSign || L.wilt !== wilt) L.dirty = true
  L.anchors = anchors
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
      const { scale, bufW: w, bufH: h } = pixelLayout(cssW * dpr, cssH * dpr)
      if (L.buf && L.buf.width === w && L.buf.height === h) return
      L.buf = createBuffer(w, h)
      L.size = { scale, dpr }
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
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      const buf = L.buf
      if (!buf || !image || !bytes || document.hidden) {
        last = now
        return
      }
      if (L.anim) {
        const k = Math.min(1, (now - L.anim.start) / L.anim.ms)
        L.shown = L.anim.from + (L.anim.to - L.anim.from) * ease(k)
        if (k >= 1) {
          L.glow = { from: L.anim.from, to: L.anim.to, end: now + GLOW_FADE_MS }
          L.anim = null
        }
        L.dirty = true
      }
      const glowing = L.glow && now < L.glow.end
      if (reduced && !L.dirty && !glowing) return
      const treeScale = Math.min(1, buf.height / FIT_HEIGHT)
      const strength = reduced ? 0 : 1
      if (!reduced) {
        acc = Math.min(acc + (now - last) / 1000, WIND_DT * 4)
        poseAt(skel, recipe, L.shown, pose, wind.theta, L.wilt)
        while (acc >= WIND_DT) {
          stepWind(wind, skel, pose, recipe, strength, L.impulse)
          L.impulse = 0
          acc -= WIND_DT
        }
      }
      last = now
      poseAt(skel, recipe, L.shown, pose, reduced ? undefined : wind.theta, L.wilt)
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
        fruits: L.anchors,
        taskwood: L.taskwood,
        wilt: L.wilt,
      })
      image.data.set(bytes)
      ctx.putImageData(image, 0, 0)
      L.dirty = false
      if (remember) shownBySeed.set(seed, L.anim ? L.shown : L.target)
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
  }, [skel, reduced])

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
    if (!buf || !pose || L.anchors.length === 0) return null
    const k = size.dpr / size.scale
    const bx = cssX * k
    const by = cssY * k
    const { sc, cx, groundY } = treeFrame(buf, Math.min(1, buf.height / FIT_HEIGHT))
    let best: FruitHit | null = null
    let bestD = Infinity
    for (const f of L.anchors) {
      if (pose.grown[f.seg] === 0) continue
      const p = fruitPoint(pose, f)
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
