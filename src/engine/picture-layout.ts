/**
 * Layout for a saved tree picture (review I-V5): where the square tree
 * painting sits inside a picture of any size, and how big the caption is.
 * Pure; the DOM side lives in `platform/tree-picture.ts`.
 */

export interface PictureLayout {
  /** Side of the square tree painting, px. */
  treeSize: number
  /** Top-left of the tree painting, px. */
  x: number
  y: number
  /** Caption font size, px (0 = no caption, picture too small). */
  captionPx: number
  /** Caption baseline, px from the top (bottom-right aligned). */
  captionY: number
  captionX: number
}

/** Largest picture we will paint (4K), so an odd screen size can't exhaust memory. */
export const MAX_PICTURE_SIDE = 3840

export function clampPictureSize(width: number, height: number): { width: number; height: number } {
  const w = Number.isFinite(width) && width > 0 ? width : 1920
  const h = Number.isFinite(height) && height > 0 ? height : 1080
  const k = Math.min(1, MAX_PICTURE_SIDE / Math.max(w, h))
  return { width: Math.max(200, Math.round(w * k)), height: Math.max(200, Math.round(h * k)) }
}

export function pictureLayout(width: number, height: number): PictureLayout {
  const short = Math.min(width, height)
  // Leave room for the caption; the tree fills most of the short side.
  const treeSize = Math.round(short * 0.88)
  const captionPx = short >= 300 ? Math.round(Math.max(12, short * 0.022)) : 0
  return {
    treeSize,
    x: Math.round((width - treeSize) / 2),
    y: Math.round((height - treeSize) / 2),
    captionPx,
    captionX: width - Math.round(captionPx * 1.2),
    captionY: height - Math.round(captionPx * 1.2),
  }
}
