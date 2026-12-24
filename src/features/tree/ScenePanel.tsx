import { useEffect, useMemo, useRef, useState } from 'react'
import { achievementContextFrom } from '../../domain/achievements'
import { sceneName, sceneStatuses } from '../../domain/scene-unlocks'
import type { SkyPhase } from '../../domain/sky'
import { SPECIES_LADDER } from '../../domain/species-unlocks'
import { paintScenePreview } from '../../platform/pixel-paint'
import { useHistory } from '../../state/hooks'
import { useTreeGrowthStore } from '../../state/treeGrowthStore'

function Preview({ scene, phase, lightSign, locked }: { scene: string; phase: SkyPhase; lightSign: 1 | -1; locked: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (canvas && ctx) paintScenePreview(ctx, canvas.width, canvas.height, scene, phase, lightSign)
  }, [scene, phase, lightSign])
  return (
    <canvas
      ref={ref}
      width={240}
      height={135}
      aria-hidden="true"
      className={`block aspect-video w-full rounded-t ${locked ? 'opacity-40 blur-[1.5px] grayscale' : ''}`}
      style={{ imageRendering: 'pixelated' }}
    />
  )
}

/**
 * The background picker: every scene with a small preview, the locked ones
 * with their milestone and progress. A choice applies at once and moves to
 * the Grove with the season. (Unlocks are recorded and announced app-wide by
 * UnlockWatcher.)
 */
export function ScenePanel({ phase, lightSign }: { phase: SkyPhase; lightSign: 1 | -1 }) {
  const { fruits, seasons, generation, stage, unlockedSpecies } = useHistory()
  const scene = useTreeGrowthStore((s) => s.scene)
  const unlockedScenes = useTreeGrowthStore((s) => s.unlockedScenes)
  const [open, setOpen] = useState(false)

  const statuses = useMemo(() => {
    const ctx = achievementContextFrom({
      currentFruits: fruits,
      archive: seasons,
      generation,
      currentStage: stage,
      tasks: [],
      speciesUnlocked: unlockedSpecies.length,
      speciesTotal: SPECIES_LADDER.length,
    })
    return sceneStatuses(ctx, new Set(unlockedScenes))
  }, [fruits, seasons, generation, stage, unlockedSpecies, unlockedScenes])

  return (
    <div className="mt-2 text-xs text-stone-400">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <span>
          Background: <span className="text-stone-200">{sceneName(scene)}</span>
        </span>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls="scene-list"
          className="px-2 py-1 rounded border border-stone-700 bg-stone-800 hover:bg-stone-700 text-stone-300"
        >
          Backgrounds {statuses.filter((s) => s.unlocked).length}/{statuses.length} {open ? '▴' : '▾'}
        </button>
      </div>
      {open && (
        <ul id="scene-list" className="mt-2 mx-auto max-w-3xl grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 text-left" aria-label="Backgrounds and their milestones">
          {statuses.map((s) => (
            <li key={s.scene}>
              <button
                type="button"
                disabled={!s.unlocked}
                aria-pressed={scene === s.scene}
                onClick={() => useTreeGrowthStore.getState().setScene(s.scene)}
                className={`flex h-full w-full flex-col overflow-hidden rounded border text-left ${
                  scene === s.scene
                    ? 'border-emerald-500 ring-1 ring-emerald-500 text-stone-200'
                    : s.unlocked
                      ? 'border-stone-700 hover:border-stone-500 text-stone-200'
                      : 'border-stone-800 text-stone-400 cursor-not-allowed'
                } bg-stone-900/60`}
              >
                <Preview scene={s.scene} phase={phase} lightSign={lightSign} locked={!s.unlocked} />
                <span className="block px-2 py-1.5">
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-medium">{s.unlocked ? s.name : `🔒 ${s.name}`}</span>
                    {scene === s.scene && <span aria-hidden="true" className="text-emerald-400">✓</span>}
                    {!s.unlocked && (
                      <span className="tabular-nums" aria-label={`progress ${s.value} of ${s.goal}`}>
                        {s.value}/{s.goal}
                      </span>
                    )}
                  </span>
                  <span className="block leading-snug text-stone-400">{s.milestone}</span>
                  {!s.unlocked && (
                    <span className="mt-1 block h-1 rounded bg-stone-800" aria-hidden="true">
                      <span className="block h-1 rounded bg-amber-500/70" style={{ width: `${(s.value / s.goal) * 100}%` }} />
                    </span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
