import { describe, expect, it } from 'vitest'
import { advanceTreeToStage, createNewTree } from '../tree-growth'
import { deriveFruitMarks } from '../fruits'
import { paintThumbnail, type ThumbnailContext, type ThumbnailTree } from './thumbnail'
import type { Difficulty } from '../../domain/types'

/** Records fill colours and the alpha each stroke/fill used. */
function fakeContext() {
  const log: { op: string; fill: string; alpha: number }[] = []
  const ctx = {
    globalAlpha: 1, lineCap: 'butt', lineJoin: 'miter', strokeStyle: '#000', fillStyle: '#000', lineWidth: 1,
    clearRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, quadraticCurveTo() {}, ellipse() {}, arc() {},
    stroke() { log.push({ op: 'stroke', fill: String(ctx.strokeStyle), alpha: ctx.globalAlpha }) },
    fill() { log.push({ op: 'fill', fill: String(ctx.fillStyle), alpha: ctx.globalAlpha }) },
  }
  return { ctx: ctx as unknown as ThumbnailContext, log }
}

function archived(species: string): ThumbnailTree {
  const grown = advanceTreeToStage(createNewTree(species, 7), 6, 5).state
  const fruits = ([3, 6, 9, 10] as Difficulty[]).map((difficulty, i) => ({ id: `f${i}`, difficulty }))
  return {
    species,
    seed: grown.seed,
    finalGrowthStage: grown.growthStage,
    nodes: grown.nodes.map((n) => ({ id: n.id, parentId: n.parentId, x: n.x, y: n.y, thickness: n.thickness, order: n.order })),
    fruits,
  }
}

describe('paintThumbnail (Grove parity)', () => {
  it('paints every fruit in its live colour, from the same derivation as the live view', () => {
    const entry = archived('grove')
    const { ctx, log } = fakeContext()
    paintThumbnail(ctx, 96, entry, { taskwood: false, lightSign: -1 })
    const leafNodes = entry.nodes.map((n) => ({ ...n, isTip: false }))
    const marks = deriveFruitMarks(leafNodes, entry.seed, entry.fruits!.map((f) => ({ id: f.id, difficulty: f.difficulty })))
    expect(marks.length).toBe(4)
    const fills = new Set(log.filter((l) => l.op === 'fill').map((l) => l.fill))
    for (const m of marks) expect(fills).toContain(`#${m.color.toString(16).padStart(6, '0')}`)
  })

  it('Taskwood ghosts the wood but keeps fruits full', () => {
    const { ctx, log } = fakeContext()
    paintThumbnail(ctx, 96, archived('grove'), { taskwood: true, lightSign: 1 })
    const woodStrokes = log.filter((l) => l.op === 'stroke' && l.alpha === 0.12)
    expect(woodStrokes.length).toBeGreaterThan(0)
    expect(log.some((l) => l.op === 'fill' && l.alpha === 0.95)).toBe(true)
  })

  it('paints every live species without throwing', () => {
    for (const sp of ['grove', 'maple', 'willow', 'pine', 'cherry_blossom', 'juniper', 'redwood', 'baobab', 'sakura', 'yggdrasil']) {
      const { ctx, log } = fakeContext()
      paintThumbnail(ctx, 96, archived(sp), { taskwood: false, lightSign: -1 })
      expect(log.length, sp).toBeGreaterThan(10)
    }
  })
})

describe('paintThumbnail seed frame (I-V6)', () => {
  it('a one-node tree paints the species seedling in its own colours', () => {
    const { ctx, log } = fakeContext()
    paintThumbnail(ctx, 96, { species: 'maple', seed: 1, finalGrowthStage: 0, nodes: [{ id: 0, parentId: null, x: 50, y: 88, thickness: 1 }] }, { taskwood: false, lightSign: 1 })
    const fills = log.filter((l) => l.op === 'fill').map((l) => l.fill)
    expect(fills).toContain('#d4722a') // maple's orange seed leaves
    expect(log.some((l) => l.op === 'stroke')).toBe(true)
  })
})

