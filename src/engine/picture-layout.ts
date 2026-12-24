/**
 * Layout for a saved tree picture (review I-V5): its largest size, and how
 * big the caption is and where it goes (the tree and its background fill it).
 * Pure; the DOM side lives in `platform/tree-picture.ts`.
 */

export interface PictureLayout {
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
  const captionPx = short >= 300 ? Math.round(Math.max(12, short * 0.022)) : 0
  return {
    captionPx,
    captionX: width - Math.round(captionPx * 1.2),
    captionY: height - Math.round(captionPx * 1.2),
  }
}
