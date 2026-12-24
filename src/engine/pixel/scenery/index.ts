/** Scenery behind the tree: paint a scene once, then lay the tree over it every frame. */
import type { SkyPhase } from '../../../domain/sky'
import { abgr, type GroundCover, type PixelBuffer } from '../raster'
import { inLight, Painter, type Frame } from './painter'
import { DEFAULT_SCENE, SCENES, type Scene } from './scenes'

export { DEFAULT_SCENE }
export type { Frame }

const BY_ID: ReadonlyMap<string, Scene> = new Map(SCENES.map((s) => [s.id, s]))
export const SCENE_IDS: readonly string[] = SCENES.map((s) => s.id)

export function sceneFor(id: string | undefined): Scene {
  return (id !== undefined && BY_ID.get(id)) || SCENES[0]
}

/** The light a scene is drawn in: its own if it never changes, else the sky's. */
export function scenePhase(id: string | undefined, phase: SkyPhase): SkyPhase {
  return sceneFor(id).always ?? phase
}

/** Paint a scene (ABGR words, opaque) for a buffer with the tree at `frame`. */
export function paintScene(id: string | undefined, frame: Frame, phase: SkyPhase, lightSign: 1 | -1): Uint32Array {
  const scene = sceneFor(id)
  const p = new Painter(frame, scene.always ?? phase, lightSign, scene.sky, scene.lamp)
  p.fillSky()
  if (!scene.always) p.stars()
  scene.paint(p, () => p.ground(scene.ground, scene.id.length * 97 + scene.id.charCodeAt(0)))
  const out = p.px
  for (let i = 0; i < out.length; i++) out[i] = abgr(out[i])
  return out
}

/** What grows over the trunk's foot in this scene and light. */
export function sceneCover(id: string | undefined, phase: SkyPhase): GroundCover {
  const { ground, always, lamp } = sceneFor(id)
  const lit = (c: number) => inLight(c, always ?? phase, lamp)
  return { kind: ground.kind, dark: lit(ground.dark), mid: lit(ground.near), light: lit(ground.light) }
}

/** Lay the drawn tree over its scenery, in place. */
export function laySceneUnder(buf: PixelBuffer, scene: Uint32Array): void {
  const { data } = buf
  for (let i = 0; i < data.length; i++) {
    const v = data[i]
    const a = v >>> 24
    if (a === 255) continue
    const under = scene[i]
    if (a === 0) {
      data[i] = under
      continue
    }
    const b = 255 - a
    const ch = (s: number) => Math.round((((v >>> s) & 255) * a + ((under >>> s) & 255) * b) / 255) << s
    data[i] = (0xff000000 | ch(16) | ch(8) | ch(0)) >>> 0
  }
}
