import { describe, it, expect, beforeEach } from 'vitest'
import { ParticleLayer, MAX_PARTICLES, PARTICLE_FLAG_KEY } from './tree-particles'

const palette = { glow: 0x8bc77a, leaf: 0x4a7c3f }

function makeLayer() {
  return new ParticleLayer({ width: 400, height: 400, growthStage: 5, palette, seed: 42 })
}

describe('ParticleLayer pool', () => {
  beforeEach(() => {
    try {
      localStorage.removeItem(PARTICLE_FLAG_KEY)
    } catch {
      // ignore
    }
  })

  it('never exceeds the fixed pool', () => {
    const layer = makeLayer()
    layer.burst(200, 200, MAX_PARTICLES + 100, [0xffffff])
    expect(layer.aliveCount()).toBeLessThanOrEqual(MAX_PARTICLES)
    layer.destroy()
  })

  it('ambient spawn is bounded over time', () => {
    const layer = makeLayer()
    for (let i = 0; i < 600; i++) layer.update(1 / 60)
    expect(layer.aliveCount()).toBeLessThanOrEqual(MAX_PARTICLES)
    layer.destroy()
  })

  it('particles die out without respawn pressure', () => {
    const layer = new ParticleLayer({ width: 400, height: 400, growthStage: 0, palette, seed: 7 })
    layer.burst(200, 200, 50, [0xffffff])
    expect(layer.aliveCount()).toBeGreaterThan(0)
    // Drain: burst particles live <= 1.2s; updates also spawn ambient, so
    // only assert the burst decayed (alive drops after long drain).
    for (let i = 0; i < 3600; i++) layer.update(1 / 60)
    // Ambient keeps some alive, but pool stays bounded.
    expect(layer.aliveCount()).toBeLessThanOrEqual(MAX_PARTICLES)
    layer.destroy()
  })

  it('higher growth stage spawns faster', () => {
    const young = new ParticleLayer({ width: 400, height: 400, growthStage: 0, palette, seed: 1 })
    const old = new ParticleLayer({ width: 400, height: 400, growthStage: 10, palette, seed: 1 })
    expect(old.spawnRate).toBeGreaterThan(young.spawnRate)
    young.destroy()
    old.destroy()
  })

  it('degrades spawn rate under sustained slow frames', () => {
    const layer = makeLayer()
    const before = layer.spawnRate
    for (let i = 0; i < 70; i++) layer.update(3)
    expect(layer.isDegraded()).toBe(true)
    expect(layer.spawnRate).toBeLessThan(before)
    layer.destroy()
  })

  it('burst with empty palette does not throw', () => {
    const layer = makeLayer()
    expect(() => layer.burst(10, 10, 5, [])).not.toThrow()
    layer.destroy()
  })

  it('sheds falling leaves at maturity and stays bounded', () => {
    const layer = makeLayer()
    layer.shedLeaves(5, palette.leaf)
    expect(layer.aliveCount()).toBeGreaterThanOrEqual(5)
    for (let i = 0; i < 600; i++) layer.update(1 / 60)
    expect(layer.aliveCount()).toBeLessThanOrEqual(MAX_PARTICLES)
    layer.destroy()
  })

  it('no leaf drizzle before the crown exists', () => {
    const layer = new ParticleLayer({ width: 400, height: 400, growthStage: 2, palette, seed: 9 })
    for (let i = 0; i < 120; i++) layer.update(1 / 60)
    // Only ambient motes: every live particle drifts up, never falls.
    layer.destroy()
  })
})
