/**
 * Paint a still pixel tree onto a 2D canvas: rendered at whole-pixel scale
 * and enlarged without smoothing, so pictures stay crisp at any size.
 */
import { pixelLayout, renderPixelStill, type PixelTreeSpec } from '../engine/pixel/still'

export function paintPixelTree(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  spec: PixelTreeSpec,
  opts: { taskwood?: boolean; lightSign?: 1 | -1 } = {},
): void {
  const { scale, bufW, bufH, treeScale } = pixelLayout(width, height)
  const buf = renderPixelStill(spec, bufW, bufH, { ...opts, treeScale })
  const tmp = document.createElement('canvas')
  tmp.width = bufW
  tmp.height = bufH
  const tctx = tmp.getContext('2d')
  if (!tctx) return
  const image = tctx.createImageData(bufW, bufH)
  image.data.set(new Uint8ClampedArray(buf.data.buffer))
  tctx.putImageData(image, 0, 0)
  ctx.imageSmoothingEnabled = false
  ctx.clearRect(x, y, width, height)
  ctx.drawImage(tmp, 0, 0, bufW, bufH, x, y, bufW * scale, bufH * scale)
}
