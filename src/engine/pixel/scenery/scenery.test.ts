import { describe, expect, it } from 'vitest'
import type { SkyPhase } from '../../../domain/sky'
import { createBuffer, treeFrame } from '../raster'
import { laySceneUnder, paintScene, sceneCover, sceneFor, SCENE_IDS, scenePhase } from './index'

const PHASES: SkyPhase[] = ['dawn', 'day', 'dusk', 'night']
const frame = (w: number, h: number, sc = 1) => {
  const buf = createBuffer(w, h)
  return { width: buf.width, height: buf.height, ...treeFrame(buf, sc) }
}

describe('scenery', () => {
  it.each(SCENE_IDS)('paints %s at every hour: opaque, and the same each time', (id) => {
    for (const phase of PHASES) {
      const a = paintScene(id, frame(120, 118, 0.5), phase, 1)
      expect(a.every((v) => v >>> 24 === 255), phase).toBe(true)
      expect(new Set(a).size, phase).toBeGreaterThan(20)
      const again = paintScene(id, frame(120, 118, 0.5), phase, 1)
      expect(again.every((v, i) => v === a[i]), phase).toBe(true)
    }
  })

  it('copes with tiny, very wide and very tall views', () => {
    for (const id of SCENE_IDS) {
      for (const [w, h, sc] of [[16, 16, 0.07], [700, 60, 0.25], [80, 500, 0.33]]) {
        expect(paintScene(id, frame(w, h, sc), 'day', -1)).toHaveLength(w * h)
      }
    }
  })

  it('follows the hour outdoors, but caves and space keep their own light', () => {
    const at = (id: string, phase: SkyPhase) => paintScene(id, frame(100, 100, 0.42), phase, 1)
    expect(at('meadow', 'day')).not.toEqual(at('meadow', 'night'))
    expect(at('moon', 'day')).toEqual(at('moon', 'night'))
    expect(scenePhase('moon', 'day')).toBe('night')
    expect(scenePhase('meadow', 'dusk')).toBe('dusk')
    expect(sceneCover('moon', 'day')).toEqual(sceneCover('moon', 'night'))
  })

  it('falls back to the meadow for unknown ids', () => {
    expect(sceneFor('nowhere').id).toBe('meadow')
    expect(sceneFor(undefined).id).toBe('meadow')
  })

  it('the tree covers its scenery; see-through pixels mix with it', () => {
    const buf = createBuffer(16, 16)
    buf.data[0] = 0xff112233
    buf.data[1] = 0x80000000
    laySceneUnder(buf, new Uint32Array(256).fill(0xffc86432))
    expect(buf.data[0]).toBe(0xff112233)
    expect(buf.data[1]).toBe(0xff643219)
    expect(buf.data[2]).toBe(0xffc86432)
  })
})
