/**
 * Pooled Pixi particle layer for the task tree: ambient motes, a
 * completion burst (hard tasks), and a seasonal shimmer. Presentational
 * only — the growth sim stays deterministic (separate LCG, never touches
 * rngCursor).
 *
 * Zero per-frame allocation: fixed pool, in-place integration, one Graphics
 * redraw per tick. Respects `prefers-reduced-motion` (static glow frame) and
 * the `task-tree-particles` opt-out flag.
 */
import { Graphics } from 'pixi.js'
import type { Container, Application } from 'pixi.js'
import { readFlag } from '../platform/flags'

export const PARTICLE_FLAG_KEY = 'task-tree-particles'
/** Pre-rebrand key; read once as fallback, then migrated away. */
const LEGACY_PARTICLE_FLAG_KEY = 'spirit-bonsai-particles'
export const COMPLETION_BURST_EVENT = 'task-tree:completion-burst'
/** @deprecated Pre-pivot name for COMPLETION_BURST_EVENT. */
export const BREAKTHROUGH_EVENT = COMPLETION_BURST_EVENT
export const MAX_PARTICLES = 220

export function areParticlesEnabled(): boolean {
  try {
    return readFlag(PARTICLE_FLAG_KEY, LEGACY_PARTICLE_FLAG_KEY) !== 'off'
  } catch {
    // ignore storage issues: default on
    return true
  }
}

export function prefersReducedMotion(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

function makeLcg(seed: number): () => number {
  let h = (seed >>> 0) || 0x9e3779b9
  return () => {
    h = (Math.imul(h ^ (h >>> 16), 0x21f0aaad) >>> 0)
    h = (Math.imul(h ^ (h >>> 15), 0x735a2d97) >>> 0)
    h ^= h >>> 15
    return (h >>> 0) / 4294967296
  }
}

export interface ParticlePalette {
  glow: number
  leaf: number
}

interface PooledParticle {
  alive: boolean
  x: number
  y: number
  vx: number
  vy: number
  life: number
  maxLife: number
  size: number
  color: number
  alpha: number
  /** Falling leaves drift down with sway; ambient motes float up. */
  falling?: boolean
  phase?: number
}

export interface ParticleLayerOptions {
  width: number
  height: number
  growthStage: number
  palette: ParticlePalette
  seed?: number
  /** Shimmer once on mount (e.g. a new season just started). */
  initialBurst?: boolean
}

export class ParticleLayer {
  private pool: PooledParticle[] = []
  private rng: () => number
  private acc = 0
  private leafAcc = 0
  private slowFrames = 0
  private degraded = false
  private opts: ParticleLayerOptions
  readonly g = new Graphics()

  constructor(opts: ParticleLayerOptions) {
    this.opts = { ...opts }
    this.rng = makeLcg(opts.seed ?? 1234567)
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.pool.push({ alive: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 1, color: 0xffffff, alpha: 0.5 })
    }
  }

  get spawnRate(): number {
    // Ambient motes scale with growth; stage 0 seed gets a whisper.
    const base = 2 + this.opts.growthStage * 2.2
    return this.degraded ? base * 0.5 : base
  }

  aliveCount(): number {
    let n = 0
    for (const p of this.pool) if (p.alive) n++
    return n
  }

  isDegraded(): boolean {
    return this.degraded
  }

  setPalette(palette: ParticlePalette): void {
    this.opts.palette = palette
  }

  setGrowthStage(stage: number): void {
    this.opts.growthStage = stage
  }

  resize(width: number, height: number): void {
    this.opts.width = width
    this.opts.height = height
  }

  /** One-shot radial burst in screen px (hard-task completion shimmer). */
  burst(x: number, y: number, count: number, colors: number[], speed = 90): void {
    let spawned = 0
    for (const p of this.pool) {
      if (spawned >= count) break
      if (p.alive) continue
      const a = this.rng() * Math.PI * 2
      const v = speed * (0.35 + this.rng() * 0.85)
      p.alive = true
      p.x = x
      p.y = y
      p.vx = Math.cos(a) * v
      p.vy = Math.sin(a) * v - speed * 0.35
      p.maxLife = 0.7 + this.rng() * 0.5
      p.life = p.maxLife
      p.size = 1.2 + this.rng() * 2.2
      p.color = colors[Math.floor(this.rng() * colors.length)] ?? colors[0] ?? 0xffffff
      p.alpha = 0.9
      p.falling = false
      spawned++
    }
  }

  /** Falling leaf drizzle from the canopy (Godot falling-leaves style). */
  shedLeaves(count: number, color: number): void {
    let spawned = 0
    for (const p of this.pool) {
      if (spawned >= count) break
      if (p.alive) continue
      const { width, height } = this.opts
      p.alive = true
      p.x = width * (0.2 + this.rng() * 0.6)
      p.y = height * (0.1 + this.rng() * 0.3)
      p.vx = (this.rng() - 0.5) * 22
      p.vy = 22 + this.rng() * 26
      p.maxLife = 3 + this.rng() * 2
      p.life = p.maxLife
      p.size = 1.5 + this.rng() * 1.2
      p.color = color
      p.alpha = 0.75
      p.falling = true
      p.phase = this.rng() * Math.PI * 2
      spawned++
    }
  }

  private spawnAmbient(): void {
    for (const p of this.pool) {
      if (p.alive) continue
      const { width, height, palette } = this.opts
      p.alive = true
      p.x = this.rng() * width
      p.y = height * (0.35 + this.rng() * 0.6)
      p.vx = (this.rng() - 0.5) * 12
      p.vy = -(8 + this.rng() * 18)
      p.maxLife = 2.5 + this.rng() * 2.5
      p.life = p.maxLife * (0.4 + this.rng() * 0.6)
      p.size = 0.8 + this.rng() * 1.6
      p.color = this.rng() < 0.7 ? palette.glow : palette.leaf
      p.alpha = 0.35 + this.rng() * 0.3
      p.falling = false
      return
    }
  }

  /** Advance simulation by dt seconds; draws into the owned Graphics. */
  update(dt: number): void {
    // Slow-frame tripwire (dt is seconds here: 60fps ≈ 0.0167, so anything
    // past 0.05 is a real hitch). Sustained hitches halve the spawn rate.
    if (dt > 0.05) {
      this.slowFrames++
      if (this.slowFrames >= 60 && !this.degraded) this.degraded = true
    } else {
      this.slowFrames = 0
    }
    const clamped = Math.min(0.1, Math.max(0, dt))
    this.acc += this.spawnRate * clamped
    while (this.acc >= 1) {
      this.acc -= 1
      this.spawnAmbient()
    }
    // Canopy leaf-fall drizzle once the crown exists (stage 4+).
    if (this.opts.growthStage >= 4 && !this.degraded) {
      this.leafAcc += clamped * 0.8
      if (this.leafAcc >= 1) {
        this.leafAcc = 0
        this.shedLeaves(1, this.opts.palette.leaf)
      }
    }
    const g = this.g
    g.clear()
    let time = 0
    for (const p of this.pool) {
      if (!p.alive) continue
      p.life -= clamped
      if (p.life <= 0) {
        p.alive = false
        p.falling = false
        continue
      }
      time += 0.0001
      p.x += p.vx * clamped + (p.falling ? Math.sin(p.life * 4 + (p.phase ?? 0)) * 14 * clamped : 0)
      p.y += p.vy * clamped
      p.vy += (p.falling ? 6 : -4) * clamped // leaves settle down, motes float
      const t = p.life / p.maxLife
      if (p.falling) {
        g.ellipse(p.x, p.y, p.size * 0.62, p.size).fill({ color: p.color, alpha: p.alpha * t })
      } else {
        g.circle(p.x, p.y, p.size).fill({ color: p.color, alpha: p.alpha * t })
      }
    }
  }

  /** Reduced-motion frame: a single static glow, no simulation. */
  paintStatic(x: number, y: number, color: number): void {
    const g = this.g
    g.clear()
    g.circle(x, y, 26).fill({ color, alpha: 0.1 })
    g.circle(x, y, 12).fill({ color, alpha: 0.14 })
  }

  destroy(): void {
    this.g.destroy({ children: true })
  }
}

export interface ParticleHandle {
  layer: ParticleLayer
  burst: (x: number, y: number, count: number, colors: number[]) => void
}

/**
 * Attach a particle layer to a Pixi container, driven by the app ticker.
 * Listens for COMPLETION_BURST_EVENT bursts. Returns cleanup.
 */
export function startParticleLayer(
  app: Application,
  container: Container,
  opts: ParticleLayerOptions,
): () => void {
  const layer = new ParticleLayer(opts)
  container.addChild(layer.g)
  const reduced = prefersReducedMotion()
  const enabled = areParticlesEnabled()

  if (reduced || !enabled) {
    layer.paintStatic(opts.width / 2, opts.height * 0.4, opts.palette.glow)
    return () => {
      try {
        if (container.children.includes(layer.g as never)) container.removeChild(layer.g)
      } catch {
        // already torn down
      }
      layer.destroy()
    }
  }

  const onCompletionBurst = (e: Event) => {
    const detail = (e as CustomEvent).detail as { colors?: number[] } | undefined
    const colors = Array.isArray(detail?.colors) && detail.colors.length > 0
      ? detail.colors
      : [opts.palette.glow, opts.palette.leaf, 0xffffff]
    layer.burst(opts.width / 2, opts.height * 0.4, 80, colors)
  }
  window.addEventListener(COMPLETION_BURST_EVENT, onCompletionBurst)

  if (opts.initialBurst) {
    layer.burst(opts.width / 2, opts.height * 0.45, 24, [opts.palette.glow, opts.palette.leaf], 55)
  }

  const tick = (ticker: { deltaTime?: number }) => {
    const dt = Math.min(4, Math.max(0.1, ticker?.deltaTime ?? 1)) / 60
    layer.update(dt)
  }
  app.ticker.add(tick)

  return () => {
    window.removeEventListener(COMPLETION_BURST_EVENT, onCompletionBurst)
    try {
      app.ticker?.remove(tick)
    } catch {
      // ticker already destroyed
    }
    try {
      if (container.children.includes(layer.g as never)) container.removeChild(layer.g)
    } catch {
      // container already destroyed
    }
    layer.destroy()
  }
}

export function dispatchCompletionBurst(colors?: number[]): void {
  try {
    window.dispatchEvent(new CustomEvent(COMPLETION_BURST_EVENT, { detail: colors ? { colors } : undefined }))
  } catch {
    // non-DOM environment (tests): ignore
  }
}

/** @deprecated Pre-pivot name for dispatchCompletionBurst. */
export const dispatchBreakthroughBurst = dispatchCompletionBurst
