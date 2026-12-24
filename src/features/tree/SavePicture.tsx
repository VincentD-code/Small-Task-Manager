import { useState } from 'react'
import type { SkyPhase } from '../../domain/sky'
import type { PixelTreeSpec } from '../../engine/pixel/still'
import { saveTreePicture, screenWallpaperSize } from '../../platform/tree-picture'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { buttonSmall } from '../../ui/styles'
import { toast } from '../../ui/toast-store'

const SQUARE = 1200

/**
 * "Save picture" (review I-V5): a PNG of the tree, square or at this
 * screen's wallpaper size. Painted off screen, so the view doesn't change.
 */
export function SavePicture({
  tree,
  caption,
  fileBase,
  taskwood,
  lightSign,
  phase,
}: {
  tree: PixelTreeSpec | null
  caption: string
  fileBase: string
  taskwood: boolean
  lightSign: 1 | -1
  phase: SkyPhase
}) {
  const [open, setOpen] = useState(false)
  const [shape, setShape] = useState<'square' | 'wallpaper'>('square')
  const wall = screenWallpaperSize()
  // A fresh seed has nothing to draw yet.
  if (!tree || tree.points <= 0) return null

  const save = async () => {
    setOpen(false)
    const size = shape === 'square' ? { width: SQUARE, height: SQUARE } : wall
    const ok = await saveTreePicture(`${fileBase}-${shape}.png`, tree, { ...size, taskwood, lightSign, phase, caption })
    toast(ok ? { text: 'Picture saved to your downloads.', tone: 'success' } : { text: "Couldn't make the picture in this browser.", tone: 'error' })
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={buttonSmall}>
        Save picture
      </button>
      {open && (
        <ConfirmDialog
          title="Save a picture of this tree"
          summary="A PNG of the tree and its background goes to your downloads. Live effects (wind, weather, wilt) are left out."
          confirmLabel="Save PNG"
          onConfirm={() => void save()}
          onCancel={() => setOpen(false)}
        >
          <fieldset className="space-y-2 text-sm text-stone-300">
            <legend className="sr-only">Picture size</legend>
            <label className="flex items-center gap-2">
              <input type="radio" name="picture-shape" checked={shape === 'square'} onChange={() => setShape('square')} />
              Square ({SQUARE} × {SQUARE})
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" name="picture-shape" checked={shape === 'wallpaper'} onChange={() => setShape('wallpaper')} />
              Wallpaper ({wall.width} × {wall.height}, your screen)
            </label>
          </fieldset>
        </ConfirmDialog>
      )}
    </>
  )
}
