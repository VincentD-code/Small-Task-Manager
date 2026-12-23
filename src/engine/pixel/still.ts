/**
 * Still pictures of a pixel tree: Grove thumbnails, saved pictures. The same
 * generator, pose and raster as the live view, without wind. Pure.
 */
import type { TaskFruit } from '../../domain/types'
import { growthPointsFor } from '../fruits'
import { pixelRecipeFor } from './recipes'
import { generateSkeleton } from './skeleton'
import { createPose, poseAt } from './pose'
import { createBuffer, rasterTree, type PixelBuffer } from './raster'
import { pixelFruitAnchors } from './fruits'

/** Tree px every view keeps room for (the tallest tree plus margins). */
export const FIT_HEIGHT = 215

export interface PixelTreeSpec {
  species: string
  seed: number
  /** Growth points shown (0–100). */
  points: number
  fruits: readonly Pick<TaskFruit, 'id' | 'difficulty' | 'completedAt'>[]
  carry?: number
}

/**
 * Whole device pixels per tree pixel for a target size, and the buffer that
 * fills it. Small targets (thumbnails) draw the tree below 1:1 instead.
 */
export function pixelLayout(width: number, height: number): { scale: number; bufW: number; bufH: number; treeScale: number } {
  const w = Math.max(16, Math.floor(width))
  const h = Math.max(16, Math.floor(height))
  const scale = Math.max(1, Math.floor(h / FIT_HEIGHT))
  const bufW = Math.ceil(w / scale)
  const bufH = Math.ceil(h / scale)
  return { scale, bufW, bufH, treeScale: Math.min(1, bufH / FIT_HEIGHT) }
}

/**
 * Points a Grove season shows. Archives keep fruits and the final stage but
 * not the carry it started with, so the stage's threshold is the floor.
 */
export function archivePoints(entry: { fruits?: readonly Pick<TaskFruit, 'difficulty'>[]; finalGrowthStage: number }): number {
  const stage = Math.max(0, Math.min(10, Math.floor(entry.finalGrowthStage) || 0))
  return Math.min(100, Math.max(growthPointsFor([...(entry.fruits ?? [])]), stage * stage))
}

/** Render a still into a buffer of the given size (in buffer pixels). */
export function renderPixelStill(
  spec: PixelTreeSpec,
  bufW: number,
  bufH: number,
  opts: { taskwood?: boolean; lightSign?: 1 | -1; treeScale?: number } = {},
): PixelBuffer {
  const recipe = pixelRecipeFor(spec.species)
  const skel = generateSkeleton(recipe, spec.seed)
  const pose = createPose(skel)
  poseAt(skel, recipe, spec.points, pose)
  const buf = createBuffer(bufW, bufH)
  rasterTree(buf, skel, pose, recipe, {
    lightSign: opts.lightSign ?? 1,
    t: 0,
    wind: 0,
    treeScale: opts.treeScale ?? Math.min(1, bufH / FIT_HEIGHT),
    fruits: pixelFruitAnchors(skel, spec.fruits, spec.carry ?? 0),
    taskwood: opts.taskwood,
  })
  return buf
}
