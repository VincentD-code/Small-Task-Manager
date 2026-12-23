/**
 * Save a tree as a PNG (review I-V5). Painted off screen by the pixel tree's
 * still renderer (same generator and raster as the live view), enlarged in
 * whole pixels, so it works at any size and stays within the strict CSP.
 */
import type { PixelTreeSpec } from '../engine/pixel/still'
import { paintPixelTree } from './pixel-paint'
import { clampPictureSize, pictureLayout } from '../engine/render/picture-layout'
import { downloadBlob } from './download'

export interface TreePictureOptions {
  width: number
  height: number
  taskwood: boolean
  lightSign: 1 | -1
  /** Small text in the bottom-right corner, e.g. "Season 2 · Maple · 14 fruits". */
  caption: string
}

const BACKDROP = '#0c0a09'

/** Paint the picture into a new canvas (null if 2D canvas is unavailable). */
export function paintTreePicture(tree: PixelTreeSpec, opts: TreePictureOptions): HTMLCanvasElement | null {
  const { width, height } = clampPictureSize(opts.width, opts.height)
  const layout = pictureLayout(width, height)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.fillStyle = BACKDROP
  ctx.fillRect(0, 0, width, height)

  const square = document.createElement('canvas')
  square.width = layout.treeSize
  square.height = layout.treeSize
  const sctx = square.getContext('2d')
  if (!sctx) return null
  paintPixelTree(sctx, 0, 0, layout.treeSize, layout.treeSize, tree, { taskwood: opts.taskwood, lightSign: opts.lightSign })
  ctx.drawImage(square, layout.x, layout.y)

  if (layout.captionPx > 0 && opts.caption) {
    ctx.font = `${layout.captionPx}px system-ui, sans-serif`
    ctx.textAlign = 'right'
    ctx.fillStyle = 'rgba(168, 162, 158, 0.85)'
    ctx.fillText(opts.caption, layout.captionX, layout.captionY)
  }
  return canvas
}

/** Paint and download; resolves false if the browser could not make the PNG. */
export function saveTreePicture(fileName: string, tree: PixelTreeSpec, opts: TreePictureOptions): Promise<boolean> {
  const canvas = paintTreePicture(tree, opts)
  if (!canvas) return Promise.resolve(false)
  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      if (!blob) return resolve(false)
      downloadBlob(fileName, blob)
      resolve(true)
    }, 'image/png')
  })
}

/** Wallpaper size for this screen in device pixels (capped at 4K). */
export function screenWallpaperSize(): { width: number; height: number } {
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1
  const w = typeof screen !== 'undefined' ? screen.width * dpr : 1920
  const h = typeof screen !== 'undefined' ? screen.height * dpr : 1080
  return clampPictureSize(w, h)
}
