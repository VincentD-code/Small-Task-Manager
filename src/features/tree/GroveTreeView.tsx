import { useEffect, useRef, useState } from 'react'
import type { ArchivedTree } from '../../state/treeGrowthStore'
import { paintThumbnail } from '../../engine/render/thumbnail'
import { seasonTitle } from '../../domain/season-goal'
import { speciesName } from '../../domain/species-unlocks'
import { stageName } from '../../domain/difficulty-spectrum'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { FruitList } from './FruitList'
import { TimelapsePlayer } from './TimelapsePlayer'
import { saveTreePicture } from '../../platform/tree-picture'
import { toast } from '../../ui/toast-store'
import { buttonSmall } from '../../ui/styles'

/** CSS size of the full-size view; the backing store follows devicePixelRatio. */
const VIEW_PX = 520

/**
 * A past season full size (review I-V1), read-only. Painted by the Grove's
 * own Canvas 2D painter at a large size, so it matches the thumbnail exactly
 * (same derivations, parity-tested) and never shows live-only effects such
 * as wilt, weather or focus birds.
 */
export function GroveTreeView({
  entry,
  taskwood,
  lightSign,
  onClose,
}: {
  entry: ArchivedTree
  taskwood: boolean
  lightSign: 1 | -1
  onClose: () => void
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [replay, setReplay] = useState(false)

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    paintThumbnail(ctx, canvas.width, entry, { taskwood, lightSign })
  }, [entry, taskwood, lightSign, replay])

  const dpr = Math.min(3, Math.max(1, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1))
  const backing = Math.round(VIEW_PX * dpr)
  const fruits = entry.fruits ?? []
  const ended = new Date(entry.archivedAt)

  return (
    <ConfirmDialog
      title={seasonTitle(entry.generation, entry.goal)}
      summary={
        <>
          {speciesName(entry.species)} · stage {entry.finalGrowthStage} ({stageName(entry.finalGrowthStage)}) ·{' '}
          {fruits.length} {fruits.length === 1 ? 'fruit' : 'fruits'}
          {Number.isNaN(ended.getTime()) ? '' : ` · ended ${ended.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}`}
        </>
      }
      confirmLabel=""
      hideConfirm
      cancelLabel="Close"
      size="wide"
      onConfirm={onClose}
      onCancel={onClose}
    >
      {replay ? (
        <TimelapsePlayer
          species={entry.species}
          seed={entry.seed}
          finalStage={entry.finalGrowthStage}
          fruits={fruits}
          taskwood={taskwood}
          lightSign={lightSign}
        />
      ) : (
      <canvas
        ref={canvasRef}
        width={backing}
        height={backing}
        role="img"
        aria-label={`${speciesName(entry.species)} tree at stage ${entry.finalGrowthStage} with ${fruits.length} fruits`}
        className="mx-auto block aspect-square w-full max-w-[520px] rounded-lg border border-stone-700 bg-[#1c1917]"
      />
      )}
      <div className="flex justify-center gap-2">
        {fruits.length > 0 && (
          <button type="button" className={buttonSmall} aria-pressed={replay} onClick={() => setReplay((r) => !r)}>
            {replay ? 'Back to the tree' : 'Time-lapse'}
          </button>
        )}
        <button
          type="button"
          className={buttonSmall}
          onClick={() => {
            const title = seasonTitle(entry.generation, entry.goal)
            void saveTreePicture(`task-tree-season-${entry.generation + 1}-square.png`, entry, {
              width: 1200,
              height: 1200,
              taskwood,
              lightSign,
              caption: `Task Tree · ${title} · ${speciesName(entry.species)} · ${fruits.length} ${fruits.length === 1 ? 'fruit' : 'fruits'}`,
            }).then((ok) =>
              toast(ok ? { text: 'Picture saved to your downloads.', tone: 'success' } : { text: "Couldn't make the picture in this browser.", tone: 'error' }),
            )
          }}
        >
          Save picture
        </button>
      </div>
      <FruitList fruits={fruits} />
    </ConfirmDialog>
  )
}
