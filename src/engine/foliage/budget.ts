/** Shared paint-op budget for every foliage mark type. */
/**
 * Estimated Pixi draw ops for one foliage repaint (petiole + fill + midrib
 * per leaflet, cable + riders per vine/strand, multi-circle adornments).
 * The wind ticker repaints foliage every frame, so this bounds per-frame
 * cost. Pure for testing.
 */
export const FOLIAGE_OP_BUDGET = 6000

export function countFoliageOps(marks: {
  leaflets: number
  blobs: number
  vines: number
  strands: number
  adornments: number
  fruits: number
}): number {
  return (
    marks.leaflets * 3 +
    marks.blobs +
    marks.vines * 3 +
    marks.strands * 4 +
    marks.adornments * 3 +
    marks.fruits * 3
  )
}

/** Above this many leaflets the painter drops midribs (saves ~1 op each). */
export const DENSE_LEAFLET_THRESHOLD = 800
