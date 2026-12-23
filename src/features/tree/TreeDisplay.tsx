// Eval-free Pixi path: required under the app's strict CSP
// (script-src 'self', no unsafe-eval). Must run before any pixi.js import.
import 'pixi.js/unsafe-eval'
import { useMemo, useRef, useEffect, useState } from 'react'
import { Application, Container } from 'pixi.js'
import { useFruitStore } from '../../state/fruitStore'
import { useTreeGrowthStore, type ArchivedTree } from '../../state/treeGrowthStore'
import { carryOver, deriveFruitMarks, fruitAtScreenPoint, growthPointsFor, minDifficultyForPoints, pointsToNextStage, targetStageForFruits } from '../../engine/fruits'
import { GROVE_SPECIES, GROUND_Y, TRUNK_X } from '../../engine/tree-growth'
import { drawWindTree, FULL_STYLE, getTreeColors, startTreeAnimation, TASKWOOD_STYLE, viewTransform } from '../../engine/tree-renderer'
import { prefersReducedMotion } from '../../engine/render/particles'
import { FruitList } from './FruitList'
import { GroveTreeView } from './GroveTreeView'
import { SavePicture } from './SavePicture'
import { TimelapsePlayer } from './TimelapsePlayer'
import { localDayKey } from '../../domain/dates'
import { FocusBirds } from './FocusBirds'
import { WeatherLayer } from './WeatherLayer'
import { readSkyPref, readWeatherPref } from '../../platform/flags'
import { isBrightSky, localHour, SKY_BACKGROUND, skyPhase } from '../../domain/sky'
import { useTaskStore } from '../../state/taskStore'
import { isOverdue } from '../../domain/task-dates'
import { wiltLevel } from '../../domain/wilt'
import { setRenderOptions } from '../../engine/render/options'
import { SeasonGoalEditor } from './SeasonGoalEditor'
import { seasonTitle } from '../../domain/season-goal'
import { subscribeIntents, takeSeasonDialog } from '../../platform/intents'
import { startParticleLayer } from '../../engine/render/particles'
import { SCA_STEPS_PER_GROWTH } from '../../engine/tree-growth'
import { fullSpectrum, spectrumFor, stageName } from '../../domain/difficulty-spectrum'
import { readLightDir, readTaskwoodFlag, TASKWOOD_KEY } from '../../platform/flags'
import { speciesName } from '../../domain/species-unlocks'
import { SpeciesPanel } from './SpeciesPanel'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { safeStorage } from '../../platform/storage'
import { startSeason } from '../../state/actions'
import { paintThumbnail } from '../../engine/render/thumbnail'
import { buttonSmall, toggleSmall } from '../../ui/styles'

function ArchiveThumb({ entry, taskwood, lightSign }: { entry: ArchivedTree; taskwood: boolean; lightSign: 1 | -1 }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    paintThumbnail(ctx, canvas.width, entry, { taskwood, lightSign })
  }, [entry, taskwood, lightSign])

  return (
    <canvas
      ref={canvasRef}
      width={96}
      height={96}
      className="rounded border border-stone-700 bg-[#1c1917]"
    />
  )
}


export function TreeDisplay() {
  const fruits = useFruitStore((s) => s.fruits)
  const archive = useTreeGrowthStore((s) => s.archive)
  const [openSeason, setOpenSeason] = useState<ArchivedTree | null>(null)
  const [timelapse, setTimelapse] = useState(false)
  // Sky phase: re-checked every minute (Auto follows the clock).
  const [phase, setPhase] = useState(() => skyPhase(readSkyPref(), localHour(Date.now())))
  useEffect(() => {
    const id = setInterval(() => setPhase(skyPhase(readSkyPref(), localHour(Date.now()))), 60_000)
    return () => clearInterval(id)
  }, [])
  const bright = isBrightSky(phase)
  const generation = useTreeGrowthStore((s) => s.generation)
  const seasonGoal = useTreeGrowthStore((s) => s.seasonGoal)
  const canvasRef = useRef<HTMLDivElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const appRef = useRef<Application | null>(null)
  const initializedRef = useRef(false)
  /** Max node id already revealed on screen (drives growth animation). */
  const revealedUpToRef = useRef<number | null>(null)
  const seasonTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [ready, setReady] = useState(false)
  const [initError, setInitError] = useState(false)
  const [viewport, setViewport] = useState({ w: 400, h: 400 })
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
  const style = taskwood ? TASKWOOD_STYLE : FULL_STYLE

  const canopyStage = useTreeGrowthStore((s) => s.tree?.growthStage ?? null)
  const carry = useTreeGrowthStore((s) => s.carryPoints)
  // Overdue tasks droop the leaves a little (I-G7); done or moved, they recover.
  const overdueCount = useTaskStore((s) => s.tasks.filter((t) => isOverdue(t)).length)
  const wilt = wiltLevel(overdueCount)
  const points = growthPointsFor(fruits, carry)
  const targetStage = targetStageForFruits(fruits, carry)
  const deficit = pointsToNextStage(fruits, carry)
  const finisher = targetStage >= 10 ? null : minDifficultyForPoints(deficit)

  const treeForMarks = useTreeGrowthStore((s) => s.tree)
  const fruitMarks = useMemo(() => {
    if (!treeForMarks) return []
    return deriveFruitMarks(
      treeForMarks.nodes,
      treeForMarks.seed,
      fruits.map((f) => ({ id: f.id, difficulty: f.difficulty })),
    )
  }, [treeForMarks, fruits])

  useEffect(() => {
    if (!canvasRef.current || appRef.current) return

    const el = canvasRef.current
    el.innerHTML = ''

    let destroyed = false
    // Measure the canvas host itself (not the outer column): the footer
    // below it would otherwise stretch the tree and skew tap-to-inspect.
    const width = el?.clientWidth ?? 400
    const height = el?.clientHeight ?? 400

    const app = new Application()
    const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1

    app.init({
      width: Math.max(width, 100),
      height: Math.max(height, 100),
      backgroundAlpha: 0,
      antialias: true,
      resolution: dpr,
      autoDensity: true,
    }).then(() => {
      if (destroyed) { app.destroy(true); return }
      el.appendChild(app.canvas)
      appRef.current = app
      setReady(true)
    }).catch((err) => {
      if (destroyed) return
      // Never fail silent: without this the canvas stays empty forever
      // (e.g. the unsafe-eval CSP rejection) with no visible cause.
      console.error('Tree view failed to initialize:', err)
      setInitError(true)
    })

    const ro = new ResizeObserver(() => {
      const a = appRef.current
      if (destroyed || !el) return
      const w = el.clientWidth ?? 400
      const h = el.clientHeight ?? 400
      if (w > 0 && h > 0) {
        a?.renderer.resize(w, h)
        setViewport((prev) => (prev.w === w && prev.h === h ? prev : { w, h }))
      }
    })
    if (el) ro.observe(el)

    return () => {
      destroyed = true
      ro.disconnect()
    }
  }, [])

  useEffect(() => {
    if (!appRef.current || !ready) return
    const app = appRef.current
    const host = canvasRef.current
    const liveW = host?.clientWidth
    const liveH = host?.clientHeight
    const cssWidth = (liveW && liveW > 0 ? liveW : app.canvas.clientWidth) || app.renderer.width / (app.renderer.resolution || 1)
    const cssHeight = (liveH && liveH > 0 ? liveH : app.canvas.clientHeight) || app.renderer.height / (app.renderer.resolution || 1)
    const width = Math.max(100, Math.floor(cssWidth))
    const height = Math.max(100, Math.floor(cssHeight))
    if (app.renderer.width !== width || app.renderer.height !== height) {
      try {
        app.renderer.resize(width, height)
      } catch {
        // ignore resize races during teardown
      }
    }

    const store = useTreeGrowthStore.getState()
    const prevMaxId = store.tree ? store.tree.nodes.reduce((m, n) => Math.max(m, n.id), -1) : -1

    // Load-time catch-up backstop (growth is otherwise event-driven from
    // task completion): grow the grove to the difficulty-weighted stage.
    // Grows whatever species this season planted (milestone unlocks).
    if (targetStage > 0) store.grow(targetStage, SCA_STEPS_PER_GROWTH)
    else if (!store.tree) store.advance(GROVE_SPECIES, 0, SCA_STEPS_PER_GROWTH)
    const tree = useTreeGrowthStore.getState().tree
    if (!tree) return

    const marks = deriveFruitMarks(
      tree.nodes,
      tree.seed,
      useFruitStore.getState().fruits.map((f) => ({ id: f.id, difficulty: f.difficulty })),
    )
    setRenderOptions({ wilt })
    // Reveal bookkeeping: animate only genuinely new nodes. TaskList may
    // have already advanced the tree before this effect runs — the ref
    // remembers what is on screen, so completions always animate and
    // resizes/style toggles fall back to the live (wind) view.
    const maxId = tree.nodes.reduce((m, n) => Math.max(m, n.id), -1)
    let revealFromId: number
    let animate: boolean
    if (!initializedRef.current) {
      revealFromId = 0
      animate = false
    } else if (revealedUpToRef.current !== null && maxId < revealedUpToRef.current) {
      // Fresh tree (new season): replay the growth sweep.
      revealFromId = 0
      animate = true
    } else {
      revealFromId = (revealedUpToRef.current ?? prevMaxId) + 1
      animate = tree.nodes.some((n) => n.id >= revealFromId)
    }
    initializedRef.current = true
    revealedUpToRef.current = maxId

    const treeContainer = new Container()
    app.stage.addChild(treeContainer)

    let cleanup: () => void
    // Reduced motion: new growth appears at once instead of sweeping in.
    if (animate && !prefersReducedMotion()) {
      cleanup = startTreeAnimation(app, treeContainer, width, height, tree, marks, revealFromId, style)
    } else {
      cleanup = drawWindTree(app, treeContainer, width, height, tree, marks, style)
    }

    const colors = getTreeColors(tree.species)
    // Own overlay container: the breeze rotates treeContainer, and ambient
    // motes must not swing with it.
    const fxContainer = new Container()
    app.stage.addChild(fxContainer)
    const cleanupParticles = startParticleLayer(app, fxContainer, {
      width,
      height,
      growthStage: tree.growthStage,
      palette: { glow: colors.glow, leaf: colors.leaf },
      seed: tree.seed,
      initialBurst: animate,
    })

    let cleanupBreeze: (() => void) | undefined
    if (!prefersReducedMotion() && tree.nodes.length > 1) {
      try {
        const t = viewTransform(width, height)
        const baseX = t.ox + TRUNK_X * t.s
        const baseY = t.oy + GROUND_Y * t.s
        treeContainer.pivot.set(baseX, baseY)
        treeContainer.position.set(baseX, baseY)
        const amp = 0.004 + Math.min(0.004, tree.nodes.length / 20000)
        let time = (tree.seed % 1000) / 1000 * Math.PI * 2
        const breezeTick = (ticker: { deltaTime?: number }) => {
          const dt = Math.min(4, Math.max(0.1, ticker?.deltaTime ?? 1)) / 60
          time += dt * 0.9
          treeContainer.rotation = amp * Math.sin(time)
        }
        app.ticker.add(breezeTick)
        cleanupBreeze = () => {
          try {
            app.ticker?.remove(breezeTick)
          } catch {
            // ticker already destroyed
          }
          treeContainer.rotation = 0
        }
      } catch {
        // breeze is decorative; never break rendering
      }
    }

    return () => {
      try {
        cleanup()
      } catch {
        // ignore teardown races
      }
      try {
        cleanupParticles()
      } catch {
        // ignore teardown races
      }
      try {
        cleanupBreeze?.()
      } catch {
        // ignore teardown races
      }
      try {
        if (app.stage.children.includes(treeContainer as never)) app.stage.removeChild(treeContainer)
      } catch {
        // stage already destroyed
      }
      try {
        treeContainer.destroy({ children: true })
      } catch {
        // already destroyed
      }
      try {
        if (app.stage.children.includes(fxContainer as never)) app.stage.removeChild(fxContainer)
      } catch {
        // stage already destroyed
      }
      try {
        fxContainer.destroy({ children: true })
      } catch {
        // already destroyed
      }
    }
  }, [ready, targetStage, fruits, style, lightRight, viewport.w, viewport.h, wilt])

  useEffect(() => {
    return () => {
      if (appRef.current) {
        appRef.current.destroy(true)
        appRef.current = null
        setReady(false)
        initializedRef.current = false
      }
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

  const handleNewSeason = () => {
    setConfirmSeason(false)
    try {
      const planted = startSeason(nextSpecies)
      setSeasonDone(`Season ${generation + 1} archived to the Grove. A ${speciesName(planted)} seed is planted.`)
      if (seasonTimerRef.current) clearTimeout(seasonTimerRef.current)
      seasonTimerRef.current = setTimeout(() => setSeasonDone(null), 4000)
    } catch {
      // archiving must never break the UI
    }
  }

  const recentFruits = useMemo(() => [...fruits].slice(-8).reverse(), [fruits])
  const inspected = inspectedId ? (fruits.find((f) => f.id === inspectedId) ?? null) : null

  const hitAt = (clientX: number, clientY: number) => {
    const host = canvasRef.current
    if (!host || fruitMarks.length === 0) return null
    const rect = host.getBoundingClientRect()
    const w = Math.max(100, Math.floor(rect.width))
    const h = Math.max(100, Math.floor(rect.height))
    const hit = fruitAtScreenPoint(fruitMarks, clientX - rect.left, clientY - rect.top, w, h)
    return hit ? { ...hit, width: w } : null
  }

  const handleCanvasPointer = (e: React.PointerEvent) => {
    if (fruitMarks.length === 0) return
    const hit = hitAt(e.clientX, e.clientY)
    setInspectedId(hit ? hit.mark.fruitId : null)
  }

  // Hover labels (mouse only; touch keeps tap-to-inspect). One hit test per
  // frame at most, however fast the pointer moves.
  const [hovered, setHovered] = useState<{ id: string; x: number; y: number; width: number } | null>(null)
  const hoverFrameRef = useRef<number | null>(null)
  const handleCanvasHover = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse' || fruitMarks.length === 0) return
    const { clientX, clientY } = e
    if (hoverFrameRef.current !== null) return
    hoverFrameRef.current = requestAnimationFrame(() => {
      hoverFrameRef.current = null
      const hit = hitAt(clientX, clientY)
      setHovered((prev) => {
        if (!hit) return prev === null ? prev : null
        if (prev && prev.id === hit.mark.fruitId) return prev
        return { id: hit.mark.fruitId, x: hit.x, y: hit.y, width: hit.width }
      })
    })
  }
  const clearHover = () => {
    if (hoverFrameRef.current !== null) cancelAnimationFrame(hoverFrameRef.current)
    hoverFrameRef.current = null
    setHovered(null)
  }
  useEffect(() => () => {
    if (hoverFrameRef.current !== null) cancelAnimationFrame(hoverFrameRef.current)
  }, [])
  const hoveredFruit = hovered ? (fruits.find((f) => f.id === hovered.id) ?? null) : null

  return (
    <div ref={containerRef} className="w-full flex flex-col gap-2">
      {/* The stage's sky (domain/sky.ts) is the same in both themes (fixed
          colours, not themed classes): Auto follows the clock, or Day/Night.
          The tree canvas: tap a fruit to inspect it, Escape dismisses. The
          recent-fruit chips below are the keyboard path to the same info. */}
      <div className="relative">
      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
      <div
        ref={canvasRef}
        className={`w-full shrink-0 h-[55vh] min-h-[360px] max-h-[620px] rounded-xl overflow-hidden border border-stone-800 ${fruitMarks.length > 0 ? 'cursor-pointer' : ''}`}
        style={{ background: SKY_BACKGROUND[phase] }}
        data-sky={phase}
        role="img"
        aria-label={`Task tree${taskwood ? ' (Taskwood view)' : ''}, canopy stage ${canopyStage ?? 0}, ${points} growth points, ${fruits.length} fruits rooted${fruitMarks.length > 0 ? '. Tap a fruit to inspect it, or open the fruit list below' : ''}`}
        onPointerDown={handleCanvasPointer}
        onPointerMove={handleCanvasHover}
        onPointerLeave={clearHover}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setInspectedId(null)
        }}
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
      >
        {initError && !ready && (
          <p className="py-8 px-4 text-center text-sm text-stone-400">
            Tree view unavailable — graphics failed to start (see console).
            Your tasks and fruits still save.
          </p>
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
        <WeatherLayer pref={weatherPref} seed={useTreeGrowthStore.getState().tree?.seed ?? 1} bright={bright} />
        <FocusBirds bright={bright} />
      </div>
      <div className="px-4 py-2 text-center border-t border-stone-800 bg-stone-900/80">
        <p className="text-lg font-semibold text-stone-200">{stageName(canopyStage ?? 0)}</p>
        <p className="text-xs text-stone-400">
          Canopy {canopyStage ?? '—'} · {points} pts{carry > 0 ? ` (${carry} carried from last season)` : ''} · {fruits.length} {fruits.length === 1 ? 'fruit' : 'fruits'}
        </p>
        <SeasonGoalEditor />
        {overdueCount > 0 && (
          <p className="mt-1 text-xs text-amber-300">
            {overdueCount} overdue {overdueCount === 1 ? 'task' : 'tasks'}: the leaves droop a little until {overdueCount === 1 ? "it's" : "they're"} done or moved. Nothing is lost.
          </p>
        )}
        <p className="text-sm text-stone-400">
          {targetStage >= 10
            ? 'World Tree — fully grown. Plant a new season whenever you like; this tree moves to your Grove.'
            : `${deficit} ${deficit === 1 ? 'pt' : 'pts'} to stage ${targetStage + 1}${finisher === null ? ' — hardest tasks finish it' : ` — a D${finisher} finishes it`}`}
        </p>

        <div className="mt-2 flex gap-1 justify-start flex-nowrap overflow-x-auto max-w-full px-1" aria-label="Difficulty spectrum legend">
          {fullSpectrum().map((s) => (
            <span key={s.difficulty} className="inline-flex items-center gap-1 text-xs text-stone-400">
              <span aria-hidden="true" className="inline-block w-2 h-2 rounded-full" style={{ background: s.css }} />
              {s.difficulty}
            </span>
          ))}
        </div>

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
        <FruitList fruits={fruits} />

        <div className="mt-2 flex flex-wrap gap-2 justify-center">
          <button
            onClick={handleTaskwoodToggle}
            aria-pressed={taskwood}
            aria-label="Toggle Taskwood view: fade the bark so fruits carry the tree"
            title="Taskwood: bark fades to a ghost, fruits carry the tree"
            className={toggleSmall(taskwood)}
          >
            {taskwood ? 'Taskwood ✓' : 'Taskwood'}
          </button>
          <button
            onClick={() => setConfirmSeason(true)}
            className={buttonSmall}
          >
            Start new season (archive to Grove)
          </button>
          {fruits.length > 0 && treeForMarks && (
            <button type="button" onClick={() => setTimelapse(true)} className={buttonSmall}>
              Time-lapse
            </button>
          )}
          <SavePicture
            tree={treeForMarks ? { ...treeForMarks, finalGrowthStage: treeForMarks.growthStage, fruits } : null}
            caption={`Task Tree · ${seasonTitle(generation, seasonGoal)} · ${speciesName(treeForMarks?.species ?? GROVE_SPECIES)} · ${fruits.length} ${fruits.length === 1 ? 'fruit' : 'fruits'}`}
            fileBase={`task-tree-season-${generation + 1}-${localDayKey(new Date())}`}
            taskwood={taskwood}
            lightSign={lightRight ? 1 : -1}
          />
        </div>
        <SpeciesPanel nextSpecies={nextSpecies} onNextSpeciesChange={setNextSpecies} />
        {confirmSeason && (
          <ConfirmDialog
            title={`Start season ${generation + 2}?`}
            summary={
              <>
                Season {generation + 1} ({fruits.length} {fruits.length === 1 ? 'fruit' : 'fruits'}, stage {canopyStage ?? 0})
                moves to the Grove and a {speciesName(nextSpecies)} seed is planted.
                {carryOver(points) > 0 && ` It starts with ${carryOver(points)} points carried over from this season's overflow.`}
              </>
            }
            confirmLabel="Archive and plant"
            onConfirm={handleNewSeason}
            onCancel={() => setConfirmSeason(false)}
          >
            <p className="text-xs text-stone-400">
              Your tasks are not changed. The archived tree can't be brought back.
            </p>
          </ConfirmDialog>
        )}
        {seasonDone && (
          <p role="status" className="mt-1 text-xs text-emerald-400">{seasonDone}</p>
        )}
        {fruitMarks.length === 0 && fruits.length > 0 && (
          <p className="mt-1 text-xs text-stone-400">Fruits appear once branches grow.</p>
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
        <div className="px-4 py-3 border-t border-stone-800 bg-stone-950/60">
          <p className="text-xs font-semibold text-stone-400 mb-2">Grove — past seasons <span className="font-normal">(open one to see it full size)</span></p>
          <div className="flex gap-3 overflow-x-auto pb-1">
            {archive.map((entry) => (
              <div key={`${entry.seed}-${entry.archivedAt}`} className="flex-shrink-0 w-24">
                <button
                  type="button"
                  onClick={() => setOpenSeason(entry)}
                  aria-label={`Open ${seasonTitle(entry.generation, entry.goal)} full size`}
                  className="block rounded hover:ring-2 hover:ring-emerald-500/60 focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  <ArchiveThumb entry={entry} taskwood={taskwood} lightSign={lightRight ? 1 : -1} />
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
          </div>
        </div>
      )}
      {timelapse && treeForMarks && (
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
            species={treeForMarks.species}
            seed={treeForMarks.seed}
            finalStage={treeForMarks.growthStage}
            fruits={fruits}
            carry={carry}
            taskwood={taskwood}
            lightSign={lightRight ? 1 : -1}
          />
        </ConfirmDialog>
      )}
      {openSeason && (
        <GroveTreeView
          entry={openSeason}
          taskwood={taskwood}
          lightSign={lightRight ? 1 : -1}
          onClose={() => setOpenSeason(null)}
        />
      )}
    </div>
  )
}
