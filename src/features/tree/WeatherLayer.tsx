import { useEffect, useMemo, useRef } from 'react'
import { hemisphereFor, seasonOf, weatherParticles, type Season, type WeatherPref } from '../../domain/weather'
import { prefersReducedMotion } from '../../platform/motion'

const COLOR: Record<Season, string> = { winter: '#f5f5f4', spring: '#f9a8d4', summer: '#fde047', autumn: '#ea8a3c' }
/** CSS px per weather pixel, about the size of the scenery's own. */
const PIXEL = 3
const FRAME_MS = 1000 / 30 - 3

type Particle = ReturnType<typeof weatherParticles>[number]

function draw(ctx: CanvasRenderingContext2D, particles: readonly Particle[], season: Season, bright: boolean, seconds: number | null): void {
  const { width, height } = ctx.canvas
  ctx.clearRect(0, 0, width, height)
  for (const p of particles) {
    // `delay` is negative: every particle is already under way.
    const k = seconds === null ? 0 : ((seconds - p.delay) / p.duration) % 1
    const wave = Math.sin(k * 2 * Math.PI)
    let x = (p.x / 100) * width
    let y = (p.y / 100) * height
    let alpha = 0.8
    if (season === 'summer') {
      // Fireflies hover and glow.
      alpha = seconds === null ? 0.7 : 0.55 + 0.4 * wave
      x += wave * 2
      y -= wave * 3
    } else if (seconds !== null) {
      y = (k * 1.08 - 0.04) * height
      x += wave * (season === 'winter' ? 2 : 6)
    }
    const size = Math.max(1, Math.round(p.size / PIXEL))
    ctx.globalAlpha = alpha
    if (bright && season === 'winter') {
      // Snow on a pale sky needs an edge.
      ctx.fillStyle = 'rgba(51, 65, 85, 0.35)'
      ctx.fillRect(Math.round(x), Math.round(y) + 1, size, size)
    }
    ctx.fillStyle = COLOR[season]
    ctx.fillRect(Math.round(x), Math.round(y), size, size)
  }
}

/**
 * Seasonal weather over the tree (review I-G9), cosmetic only. One small
 * canvas, not an element per flake: dozens of animated elements under the
 * glass panels cost most of the frame. Still under reduced motion.
 */
export function WeatherLayer({ pref, seed, now = Date.now(), bright = false }: { pref: WeatherPref; seed: number; now?: number; bright?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const month = new Date(now).getMonth()
  const found = pref === 'off' ? null : seasonOf(month, hemisphereFor(pref, new Intl.DateTimeFormat().resolvedOptions().timeZone ?? ''))
  // Fireflies only show against a dark sky.
  const season = bright && found === 'summer' ? null : found
  const particles = useMemo(() => (season ? weatherParticles(season, seed) : []), [season, seed])

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx || !season) return
    const still = prefersReducedMotion()
    const resize = () => {
      canvas.width = Math.max(1, Math.ceil(canvas.clientWidth / PIXEL))
      canvas.height = Math.max(1, Math.ceil(canvas.clientHeight / PIXEL))
      if (still) draw(ctx, particles, season, bright, null)
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(canvas)
    let raf = 0
    let last = 0
    const frame = (t: number) => {
      raf = requestAnimationFrame(frame)
      if (document.hidden || t - last < FRAME_MS) return
      last = t
      draw(ctx, particles, season, bright, t / 1000)
    }
    if (!still) raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
    }
  }, [season, particles, bright])

  if (!season) return null
  return <canvas ref={ref} aria-hidden="true" data-weather={season} className="pointer-events-none absolute inset-0 h-full w-full" style={{ imageRendering: 'pixelated' }} />
}
