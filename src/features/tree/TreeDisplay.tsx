import { useMemo, useRef, useEffect, useState } from 'react'
import { useFruitStore } from '../../state/fruitStore'
import { hasTree, useTreeGrowthStore, type ArchivedTree } from '../../state/treeGrowthStore'
import { fruitGrowth } from '../../domain/growth'
import { estimateLabel } from '../../domain/task-dates'
import { carryOver, minDifficultyForPoints, pointsToNextStage, stageForPoints } from '../../engine/fruits'
import { useSeasonPoints } from '../../state/hooks'
import { GROVE_SPECIES } from '../../engine/pixel/recipes'
import { PixelTreeCanvas, type FruitHit } from './PixelTreeCanvas'
import { FruitList } from './FruitList'
import { GroveTreeView } from './GroveTreeView'
import { SavePicture } from './SavePicture'
import { TimelapsePlayer } from './TimelapsePlayer'
import { localDayKey } from '../../domain/dates'
import { useFocusBud } from './use-focus-bud'
import { FocusBirds } from './FocusBirds'
import { WeatherLayer } from './WeatherLayer'
import { currentSkyPhase, readWeatherPref } from '../../platform/flags'
import { isBrightSky, SKY_BACKGROUND, type SkyPhase } from '../../domain/sky'
import { useTaskStore } from '../../state/taskStore'
import { isOverdue } from '../../domain/task-dates'
import { wiltLevel } from '../../domain/wilt'
import { SeasonName } from './SeasonName'
import { SeasonNameDialog, SeasonNameField } from './SeasonNameDialog'
import { seasonTitle } from '../../domain/season-goal'
import { subscribeIntents, takeSeasonDialog } from '../../platform/intents'
import { fullSpectrum, spectrumFor, stageName } from '../../domain/difficulty-spectrum'
import { readLightDir, readTaskwoodFlag, TASKWOOD_KEY } from '../../platform/flags'
import { speciesName } from '../../domain/species-unlocks'
import { SpeciesPanel } from './SpeciesPanel'
import { ScenePanel } from './ScenePanel'
import { sceneFor, scenePhase } from '../../engine/pixel/scenery'
import { sceneName } from '../../domain/scene-unlocks'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { safeStorage } from '../../platform/storage'
import { startSeason } from '../../state/actions'
import { paintPixelTree } from '../../platform/pixel-paint'
import { buttonSmall, toggleSmall } from '../../ui/styles'

/** Older seasons shown per press; each thumbnail grows and draws a whole tree. */
const OLDER_BATCH = 12

const panelHeading = 'mt-3 mb-2 pt-3 border-t border-stone-800 text-xs font-semibold text-stone-400'

function ArchiveThumb({ entry, taskwood, lightSign, phase }: { entry: ArchivedTree; taskwood: boolean; lightSign: 1 | -1; phase: SkyPhase }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    paintPixelTree(ctx, canvas.width, canvas.height, { ...entry, points: entry.finalPoints }, { taskwood, lightSign, phase })
  }, [entry, taskwood, lightSign, phase])

  return (
    <canvas
      ref={canvasRef}
      width={192}
      height={192}
      className="h-24 w-24 rounded-xl border border-stone-700"
    />
  )
}


export function TreeDisplay() {
  const fruits = useFruitStore((s) => s.fruits)
  const archive = useTreeGrowthStore((s) => s.archive)
  const pastSeasons = useTreeGrowthStore((s) => s.pastSeasons)
  const olderTrees = useMemo(() => pastSeasons.filter(hasTree), [pastSeasons])
  const [olderShown, setOlderShown] = useState(0)
  const olderLeft = Math.max(0, olderTrees.length - olderShown)
  const [openSeason, setOpenSeason] = useState<ArchivedTree | null>(null)
  const [renaming, setRenaming] = useState<ArchivedTree | null>(null)
  const renameSeason = useTreeGrowthStore((s) => s.renameSeason)
  /** Typed in the new-season dialog; null = not touched. */
  const [endingName, setEndingName] = useState<string | null>(null)
  const [nextName, setNextName] = useState('')
  const [timelapse, setTimelapse] = useState(false)
  // Sky phase: re-checked every minute (Auto follows the clock).
  const [phase, setPhase] = useState<SkyPhase>(currentSkyPhase)
  useEffect(() => {
    const id = setInterval(() => setPhase(currentSkyPhase()), 60_000)
    return () => clearInterval(id)
  }, [])
  const scene = useTreeGrowthStore((s) => s.scene)
  // Caves and space have their own light, and no weather.
  const bright = isBrightSky(scenePhase(scene, phase))
  const outdoors = sceneFor(scene).always === undefined
  const generation = useTreeGrowthStore((s) => s.generation)
  const seasonGoal = useTreeGrowthStore((s) => s.seasonGoal)
  const canvasRef = useRef<HTMLDivElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const seasonTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [seasonDone, setSeasonDone] = useState<string | null>(null)
  const [confirmSeason, setConfirmSeason] = useState(false)
  // "Plant next season" from the World Tree toast opens the dialog here.
  useEffect(() => {
    const check = () => {
      if (takeSeasonDialog()) setConfirmSeason(true)
    }
    check()
    return subscribeIntents(check)
  }, [])
  const [inspectedId, setInspectedId] = useState<string | null>(null)
  const [taskwood, setTaskwood] = useState(readTaskwoodFlag)
  // Light direction is a Settings pref; the tab remounts this view, so read once.
  const [lightRight] = useState(() => readLightDir() === 'right')
  // Settings pref; the tab remounts this view, so read once.
  const [weatherPref] = useState(readWeatherPref)
  const [nextSpecies, setNextSpecies] = useState(() => useTreeGrowthStore.getState().tree?.species ?? GROVE_SPECIES)

  const carry = useTreeGrowthStore((s) => s.carryPoints)
  // Overdue tasks droop the leaves a little (I-G7); done or moved, they recover.
  const overdueCount = useTaskStore((s) => s.tasks.filter((t) => isOverdue(t)).length)
  const wilt = wiltLevel(overdueCount)
  const { points, fromSteps } = useSeasonPoints()
  const tree = useTreeGrowthStore((s) => s.tree)
  // What the tree shows: it never shrinks, even when a task is un-completed.
  const shownPoints = Math.min(100, Math.max(points, tree?.grownPoints ?? 0))
  const bud = useFocusBud()
  const canopyStage = stageForPoints(shownPoints)
  const targetStage = stageForPoints(points)
  const deficit = pointsToNextStage(points)
  const finisher = targetStage >= 10 ? null : minDifficultyForPoints(deficit)

  // Catch-up: plant the first seed, and grow to what the fruits earn.
  useEffect(() => {
    useTreeGrowthStore.getState().grow(points)
  }, [points])

  useEffect(() => {
    return () => {
      if (seasonTimerRef.current) {
        clearTimeout(seasonTimerRef.current)
        seasonTimerRef.current = null
      }
    }
  }, [])

  // Drop inspection when its fruit is gone (un-complete / new season).
  useEffect(() => {
    if (inspectedId && !fruits.some((f) => f.id === inspectedId)) setInspectedId(null)
  }, [fruits, inspectedId])

  const handleTaskwoodToggle = () => {
    const next = !taskwood
    setTaskwood(next)
    safeStorage.set(TASKWOOD_KEY, next ? 'on' : 'off')
  }

  const closeSeasonDialog = () => {
    setConfirmSeason(false)
    setEndingName(null)
    setNextName('')
  }

  const handleNewSeason = () => {
    closeSeasonDialog()
    try {
      const planted = startSeason(nextSpecies, { ending: endingName ?? undefined, next: nextName })
      setSeasonDone(`${seasonTitle(generation, { name: (endingName ?? seasonGoal?.name ?? '').trim(), endDay: null })} archived to the Grove. A ${speciesName(planted)} seed is planted.`)
      if (seasonTimerRef.current) clearTimeout(seasonTimerRef.current)
      seasonTimerRef.current = setTimeout(() => setSeasonDone(null), 4000)
    } catch {
      // archiving must never break the UI
    }
  }

  const recentFruits = useMemo(() => [...fruits].slice(-8).reverse(), [fruits])
  const inspected = inspectedId ? (fruits.find((f) => f.id === inspectedId) ?? null) : null

  // Hover labels (mouse only; touch keeps tap-to-inspect). The canvas
  // reports a fruit only when it changes or moves.
  const [hovered, setHovered] = useState<(FruitHit & { width: number }) | null>(null)
  const handleHover = (hit: FruitHit | null) => setHovered(hit ? { ...hit, width: canvasRef.current?.clientWidth ?? 400 } : null)
  const hoveredFruit = hovered ? (fruits.find((f) => f.id === hovered.id) ?? null) : null

  return (
    <div ref={containerRef} className="w-full flex flex-col">
      {/* The canvas paints the chosen background in the light of the hour
          (Auto follows the clock, or Day/Night), the same in both themes;
          the CSS sky only shows until its first frame.
          The tree canvas: tap a fruit to inspect it, Escape dismisses. The
          recent-fruit chips below are the keyboard path to the same info. */}
      <div className="sticky top-0 h-dvh min-h-[380px] shrink-0">
      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
      <div
        ref={canvasRef}
        className={`absolute inset-0 overflow-hidden ${fruits.length > 0 ? 'cursor-pointer' : ''}`}
        style={{ background: SKY_BACKGROUND[phase] }}
        data-sky={phase}
        data-scene={scene}
        role="img"
        aria-label={`Task tree${taskwood ? ' (Taskwood view)' : ''}, canopy stage ${canopyStage}, ${points} growth points, ${fruits.length} fruits rooted, background ${sceneName(scene)}${fruits.length > 0 ? '. Tap a fruit to inspect it, or open the fruit list below' : ''}`}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setInspectedId(null)
        }}
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
      >
        {tree && (
          <PixelTreeCanvas
            species={tree.species}
            seed={tree.seed}
            points={shownPoints}
            fruits={fruits}
            carry={carry}
            taskwood={taskwood}
            lightSign={lightRight ? 1 : -1}
            wilt={wilt}
            scene={scene}
            phase={phase}
            bud={bud}
            onFruitTap={setInspectedId}
            onFruitHover={handleHover}
            remember
          />
        )}
      </div>
        {hovered && hoveredFruit && (
          <div
            aria-hidden="true"
            data-testid="fruit-hover-label"
            className="pointer-events-none absolute z-10 max-w-[14rem] rounded-md border border-stone-700 bg-stone-900/95 px-2 py-1 text-xs text-stone-200 shadow-lg"
            style={{
              left: Math.min(Math.max(hovered.x, 90), hovered.width - 90),
              top: hovered.y,
              transform: 'translate(-50%, calc(-100% - 10px))',
            }}
          >
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2 w-2 flex-shrink-0 rounded-full" style={{ background: spectrumFor(hoveredFruit.difficulty).css }} />
              <span className="truncate font-medium">{hoveredFruit.taskName}</span>
              <span className="flex-shrink-0 text-stone-400">D{hoveredFruit.difficulty}</span>
            </span>
          </div>
        )}
        <WeatherLayer pref={outdoors ? weatherPref : 'off'} seed={tree?.seed ?? 1} bright={bright} />
        <FocusBirds bright={bright} />
      </div>
      <div className="glass panel-in relative z-10 mx-auto -mt-20 mb-6 w-[min(56rem,calc(100%-2rem))] rounded-3xl px-5 py-4 text-center">
        <p className="text-2xl font-semibold tracking-tight text-stone-50">{stageName(canopyStage)}</p>
        <p className="text-xs text-stone-400">
          Canopy {canopyStage} · {points} pts{carry > 0 ? ` (${carry} carried from last season)` : ''}{fromSteps > 0 ? ` (${fromSteps} from finished steps)` : ''} · {fruits.length} {fruits.length === 1 ? 'fruit' : 'fruits'}
        </p>
        <SeasonName />
        {overdueCount > 0 && (
          <p className="mt-1 text-xs text-amber-300">
            {overdueCount} overdue {overdueCount === 1 ? 'task' : 'tasks'}: the leaves droop a little until {overdueCount === 1 ? "it's" : "they're"} done or moved. Nothing is lost.
          </p>
        )}
        <p className="text-sm text-stone-400">
          {targetStage >= 10
            ? 'World Tree — fully grown. Plant a new season whenever you like; this tree moves to your Grove.'
            : `${deficit} ${deficit === 1 ? 'pt' : 'pts'} to stage ${targetStage + 1}${finisher === null ? ' — hardest tasks finish it' : ` — a D${finisher} of about an hour finishes it`}`}
        </p>

        {inspected && (
          <div role="status" className="mt-2 mx-auto max-w-sm rounded-lg border border-stone-700 bg-stone-800/70 px-3 py-2 text-left">
            <div className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="inline-block w-3 h-3 rounded-full flex-shrink-0"
                style={{ background: spectrumFor(inspected.difficulty).css }}
              />
              <span className="font-medium text-stone-200 truncate">{inspected.taskName}</span>
              <button
                onClick={() => setInspectedId(null)}
                aria-label="Dismiss fruit details"
                className="ml-auto text-stone-400 hover:text-stone-300 text-sm px-1"
              >
                <span aria-hidden="true">✕</span>
              </button>
            </div>
            <p className="mt-0.5 text-xs text-stone-400">
              D{inspected.difficulty} · {spectrumFor(inspected.difficulty).name} ·{' '}
              {new Date(inspected.completedAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}
              {' '}· +{fruitGrowth(inspected)} growth{inspected.minutes ? ` for ${estimateLabel(inspected.minutes)}` : ''}
            </p>
          </div>
        )}

        {recentFruits.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5 justify-center">
            {recentFruits.map((f) => (
              <button
                key={f.id}
                onClick={() => setInspectedId((prev) => (prev === f.id ? null : f.id))}
                aria-pressed={inspectedId === f.id}
                aria-label={`Inspect fruit: ${f.taskName}, difficulty ${f.difficulty}`}
                className={`inline-flex items-center gap-1 text-xs px-2 py-1 sm:py-0.5 rounded-full border transition-colors ${
                  inspectedId === f.id
                    ? 'bg-stone-600 text-stone-100 border-stone-500'
                    : 'bg-stone-700 text-stone-300 border-transparent hover:border-stone-500'
                }`}
                title={`${f.taskName} · D${f.difficulty}`}
              >
                <span aria-hidden="true" className="inline-block w-2 h-2 rounded-full" style={{ background: fullSpectrum()[f.difficulty - 1].css }} />
                {f.taskName}
              </button>
            ))}
          </div>
        )}
        <div className="mt-2 flex gap-1 flex-wrap justify-center gap-x-2" aria-label="Difficulty spectrum legend">
          {fullSpectrum().map((s) => (
            <span key={s.difficulty} className="inline-flex items-center gap-1 text-xs text-stone-400">
              <span aria-hidden="true" className="inline-block w-2 h-2 rounded-full" style={{ background: s.css }} />
              {s.difficulty}
            </span>
          ))}
        </div>
        <FruitList fruits={fruits} />

        <h3 className={panelHeading}>View</h3>
        <div className="flex flex-wrap gap-2 justify-center">
          <button
            onClick={handleTaskwoodToggle}
            aria-pressed={taskwood}
            aria-label="Toggle Taskwood view: fade the bark so fruits carry the tree"
            title="Taskwood: bark fades to a ghost, fruits carry the tree"
            className={toggleSmall(taskwood)}
          >
            {taskwood ? 'Taskwood ✓' : 'Taskwood'}
          </button>
          {fruits.length > 0 && tree && (
            <button type="button" onClick={() => setTimelapse(true)} className={buttonSmall}>
              Time-lapse
            </button>
          )}
          <SavePicture
            tree={tree ? { species: tree.species, seed: tree.seed, points: shownPoints, fruits, carry, scene } : null}
            caption={`Hourwood · ${seasonTitle(generation, seasonGoal)} · ${speciesName(tree?.species ?? GROVE_SPECIES)} · ${fruits.length} ${fruits.length === 1 ? 'fruit' : 'fruits'}`}
            fileBase={`hourwood-season-${generation + 1}-${localDayKey(new Date())}`}
            taskwood={taskwood}
            lightSign={lightRight ? 1 : -1}
            phase={phase}
          />
        </div>
        <ScenePanel phase={phase} lightSign={lightRight ? 1 : -1} />
        <h3 className={panelHeading}>Season</h3>
        <SpeciesPanel nextSpecies={nextSpecies} onNextSpeciesChange={setNextSpecies} />
        <button type="button" onClick={() => setConfirmSeason(true)} className={`mt-2 ${buttonSmall}`}>
          Start new season (archive to Grove)
        </button>
        {confirmSeason && (
          <ConfirmDialog
            title={`Start season ${generation + 2}?`}
            summary={
              <>
                Season {generation + 1} ({fruits.length} {fruits.length === 1 ? 'fruit' : 'fruits'}, stage {canopyStage})
                moves to the Grove and a {speciesName(nextSpecies)} seed is planted.
                {carryOver(points) > 0 && ` It starts with ${carryOver(points)} points carried over from this season's overflow.`}
              </>
            }
            confirmLabel="Archive and plant"
            onConfirm={handleNewSeason}
            onCancel={closeSeasonDialog}
          >
            <SeasonNameField id="ending-season-name" label={`Name of season ${generation + 1}, which ends (optional)`} value={endingName ?? seasonGoal?.name ?? ''} onChange={setEndingName} />
            <SeasonNameField id="next-season-name" label={`Name of season ${generation + 2}, which begins (optional)`} value={nextName} onChange={setNextName} placeholder="You can also name it later" />
            <p className="text-xs text-stone-400">
              Your tasks are not changed. The archived tree can't be brought back.
            </p>
          </ConfirmDialog>
        )}
        {seasonDone && (
          <p role="status" className="mt-1 text-xs text-emerald-400">{seasonDone}</p>
        )}
        {fruits.length === 0 && (
          <p className="mt-1 text-xs text-stone-400">
            {taskwood
              ? 'Complete tasks to grow fruits — Taskwood shows the fruit structure.'
              : 'Your seed is planted. Tick off a task on the Tasks tab and its fruit roots here.'}
          </p>
        )}
      </div>

      {archive.length > 0 && (
        <div className="glass relative z-10 mx-auto mb-28 w-[min(56rem,calc(100%-2rem))] rounded-3xl px-5 py-4">
          <p className="text-xs font-semibold text-stone-400 mb-2">Grove — past seasons <span className="font-normal">(open one to see it full size)</span></p>
          <div className="flex gap-3 overflow-x-auto pb-1">
            {[...archive, ...olderTrees.slice(0, olderShown)].map((entry) => (
              <div key={`${entry.seed}-${entry.archivedAt}`} className="flex-shrink-0 w-24">
                <button
                  type="button"
                  onClick={() => setOpenSeason(entry)}
                  aria-label={`Open ${seasonTitle(entry.generation, entry.goal)} full size`}
                  className="block rounded hover:ring-2 hover:ring-emerald-500/60 focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  <ArchiveThumb entry={entry} taskwood={taskwood} lightSign={lightRight ? 1 : -1} phase={phase} />
                </button>
                <div className="mt-1 text-xs text-stone-400 text-center leading-tight">
                  <div className="truncate" title={seasonTitle(entry.generation, entry.goal)}>
                    {entry.goal?.name || `Season ${entry.generation + 1}`}
                  </div>
                  <div>{entry.goal?.name ? `Season ${entry.generation + 1} · ` : ''}{speciesName(entry.species)}</div>
                  <div>Stage {entry.finalGrowthStage} · {(entry.fruits ?? []).length} fruits</div>
                </div>
              </div>
            ))}
            {olderLeft > 0 && (
              <button type="button" className={`${buttonSmall} h-24 w-24 flex-shrink-0`} onClick={() => setOlderShown((n) => n + OLDER_BATCH)}>
                Show {Math.min(OLDER_BATCH, olderLeft)} older
              </button>
            )}
          </div>
        </div>
      )}
      {timelapse && tree && (
        <ConfirmDialog
          title={`Time-lapse · ${seasonTitle(generation, seasonGoal)}`}
          summary="This season regrown from its seed, fruit by fruit in the order you finished them."
          confirmLabel=""
          hideConfirm
          cancelLabel="Close"
          size="wide"
          onConfirm={() => setTimelapse(false)}
          onCancel={() => setTimelapse(false)}
        >
          <TimelapsePlayer
            species={tree.species}
            seed={tree.seed}
            finalPoints={shownPoints}
            fruits={fruits}
            carry={carry}
            taskwood={taskwood}
            lightSign={lightRight ? 1 : -1}
            scene={scene}
            phase={phase}
          />
        </ConfirmDialog>
      )}
      {openSeason && (
        <GroveTreeView
          entry={openSeason}
          taskwood={taskwood}
          lightSign={lightRight ? 1 : -1}
          phase={phase}
          onRename={() => {
            setRenaming(openSeason)
            setOpenSeason(null)
          }}
          onClose={() => setOpenSeason(null)}
        />
      )}
      {renaming && <SeasonNameDialog generation={renaming.generation} goal={renaming.goal} past onSave={({ name }) => renameSeason(renaming, name)} onClose={() => setRenaming(null)} />}
    </div>
  )
}
