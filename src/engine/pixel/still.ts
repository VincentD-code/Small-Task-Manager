/**
 * Still pictures of a pixel tree in its scenery: Grove thumbnails, saved pictures. The same
 * generator, pose and raster as the live view, without wind. Pure.
 */
import type { TaskFruit } from '../../domain/types'
import type { SkyPhase } from '../../domain/sky'
import { pixelRecipeFor } from './recipes'
import { generateSkeleton } from './skeleton'
import { createPose, poseAt } from './pose'
import { createBuffer, rasterTree, treeFrame, type PixelBuffer } from './raster'
import { laySceneUnder, paintScene, sceneCover } from './scenery'
import { pixelFruitAnchors } from './fruits'

/** Tree px every view keeps room for: the tallest tree with its ground, and a wide crown. */
export const FIT_HEIGHT = 236
export const FIT_WIDTH = 240
/** Past this much empty room, pixels get one step bigger and the tree is drawn a little smaller. */
const MAX_SLACK = 1.35

export interface PixelTreeSpec {
  species: string
  seed: number
  /** Growth points shown (0–100). */
  points: number
  fruits: readonly Pick<TaskFruit, 'id' | 'difficulty' | 'completedAt' | 'minutes' | 'grownEarlier'>[]
  carry?: number
  /** Background (scenery/scenes.ts); the meadow when absent. */
  scene?: string
}

/**
 * Whole device pixels per tree pixel for a target size, and the buffer that
 * fills it. When no whole step fits well (thumbnails, small windows), the
 * tree is drawn a little below 1:1 instead of being lost in the view.
 */
export function pixelLayout(width: number, height: number): { scale: number; bufW: number; bufH: number; treeScale: number } {
  const w = Math.max(16, Math.floor(width))
  const h = Math.max(16, Math.floor(height))
  const fit = Math.min(h / FIT_HEIGHT, w / FIT_WIDTH)
  let scale = Math.max(1, Math.floor(fit))
  if (fit / scale > MAX_SLACK) scale++
  return { scale, bufW: Math.ceil(w / scale), bufH: Math.ceil(h / scale), treeScale: Math.min(1, fit / scale) }
}

/** Render a still, scenery included, into a buffer of the given size (in buffer pixels). */
export function renderPixelStill(
  spec: PixelTreeSpec,
  bufW: number,
  bufH: number,
  opts: { taskwood?: boolean; lightSign?: 1 | -1; treeScale?: number; phase?: SkyPhase } = {},
): PixelBuffer {
  const recipe = pixelRecipeFor(spec.species)
  const skel = generateSkeleton(recipe, spec.seed)
  const pose = createPose(skel)
  poseAt(skel, recipe, spec.points, pose)
  const buf = createBuffer(bufW, bufH)
  const phase = opts.phase ?? 'day'
  const lightSign = opts.lightSign ?? 1
  const treeScale = opts.treeScale ?? Math.min(1, bufH / FIT_HEIGHT, bufW / FIT_WIDTH)
  rasterTree(buf, skel, pose, recipe, {
    lightSign,
    t: 0,
    wind: 0,
    treeScale,
    fruits: pixelFruitAnchors(skel, spec.fruits, spec.carry ?? 0),
    taskwood: opts.taskwood,
    cover: sceneCover(spec.scene, phase),
  })
  laySceneUnder(buf, paintScene(spec.scene, { width: buf.width, height: buf.height, ...treeFrame(buf, treeScale) }, phase, lightSign))
  return buf
}

/** A scene without a tree, for the background picker. */
export function renderScenePreview(scene: string, bufW: number, bufH: number, phase: SkyPhase, lightSign: 1 | -1): PixelBuffer {
  const buf = createBuffer(bufW, bufH)
  // Wide previews keep the land in view and trim the sky.
  const treeScale = Math.min(1, bufH / 170)
  laySceneUnder(buf, paintScene(scene, { width: buf.width, height: buf.height, ...treeFrame(buf, treeScale) }, phase, lightSign))
  return buf
}
