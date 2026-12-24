/**
 * Paint a still pixel tree onto a 2D canvas: rendered at whole-pixel scale
 * and enlarged without smoothing, so pictures stay crisp at any size.
 */
import type { SkyPhase } from '../domain/sky'
import type { PixelBuffer } from '../engine/pixel/raster'
import { pixelLayout, renderPixelStill, renderScenePreview, type PixelTreeSpec } from '../engine/pixel/still'

function blit(ctx: CanvasRenderingContext2D, buf: PixelBuffer, scale: number): void {
  const tmp = document.createElement('canvas')
  tmp.width = buf.width
  tmp.height = buf.height
  const tctx = tmp.getContext('2d')
  if (!tctx) return
  const image = tctx.createImageData(buf.width, buf.height)
  image.data.set(new Uint8ClampedArray(buf.data.buffer))
  tctx.putImageData(image, 0, 0)
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(tmp, 0, 0, buf.width, buf.height, 0, 0, buf.width * scale, buf.height * scale)
}

/** Fill a `width` × `height` canvas with the tree in its scenery. */
export function paintPixelTree(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  spec: PixelTreeSpec,
  opts: { taskwood?: boolean; lightSign?: 1 | -1; phase?: SkyPhase } = {},
): void {
  const { scale, bufW, bufH, treeScale } = pixelLayout(width, height)
  blit(ctx, renderPixelStill(spec, bufW, bufH, { ...opts, treeScale }), scale)
}

/** Fill a small canvas with a background only. */
export function paintScenePreview(ctx: CanvasRenderingContext2D, width: number, height: number, scene: string, phase: SkyPhase, lightSign: 1 | -1): void {
  blit(ctx, renderScenePreview(scene, width, height, phase, lightSign), 1)
}
