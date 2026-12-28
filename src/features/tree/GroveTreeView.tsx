import { useState } from 'react'
import type { SkyPhase } from '../../domain/sky'
import type { ArchivedTree } from '../../state/treeGrowthStore'
import { PixelTreeCanvas } from './PixelTreeCanvas'
import { seasonTitle } from '../../domain/season-goal'
import { speciesName } from '../../domain/species-unlocks'
import { stageName } from '../../domain/difficulty-spectrum'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { FruitList } from './FruitList'
import { TimelapsePlayer } from './TimelapsePlayer'
import { saveTreePicture } from '../../platform/tree-picture'
import { toast } from '../../ui/toast-store'
import { buttonSmall } from '../../ui/styles'

/**
 * A past season full size (review I-V1), read-only: the same pixel tree as
 * its Grove thumbnail, swaying in the wind, without live-only effects such
 * as wilt, weather or focus birds.
 */
export function GroveTreeView({
  entry,
  taskwood,
  lightSign,
  phase,
  onRename,
  onClose,
}: {
  entry: ArchivedTree
  taskwood: boolean
  lightSign: 1 | -1
  /** Time of day of the background. */
  phase: SkyPhase
  onRename: () => void
  onClose: () => void
}) {
  const [replay, setReplay] = useState(false)
  const fruits = entry.fruits ?? []
  const points = entry.finalPoints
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
          finalPoints={points}
          fruits={fruits}
          carry={entry.carry}
          taskwood={taskwood}
          lightSign={lightSign}
          scene={entry.scene}
          phase={phase}
        />
      ) : (
      <div className="relative mx-auto aspect-square w-full max-w-[520px] overflow-hidden rounded-lg border border-stone-700">
        <PixelTreeCanvas
          species={entry.species}
          seed={entry.seed}
          points={points}
          fruits={fruits}
          carry={entry.carry}
          taskwood={taskwood}
          lightSign={lightSign}
          wilt={0}
          scene={entry.scene}
          phase={phase}
          label={`${speciesName(entry.species)} tree at stage ${entry.finalGrowthStage} with ${fruits.length} fruits`}
        />
      </div>
      )}
      <div className="flex flex-wrap justify-center gap-2">
        <button type="button" className={buttonSmall} onClick={onRename}>
          {entry.goal?.name ? 'Rename season' : 'Name this season'}
        </button>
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
            void saveTreePicture(`hourwood-season-${entry.generation + 1}-square.png`, { species: entry.species, seed: entry.seed, points, fruits, carry: entry.carry, scene: entry.scene }, {
              width: 1200,
              height: 1200,
              taskwood,
              lightSign,
              phase,
              caption: `Hourwood · ${title} · ${speciesName(entry.species)} · ${fruits.length} ${fruits.length === 1 ? 'fruit' : 'fruits'}`,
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
