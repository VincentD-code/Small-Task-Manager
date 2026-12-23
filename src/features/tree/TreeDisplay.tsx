// Eval-free Pixi path: required under the app's strict CSP
// (script-src 'self', no unsafe-eval). Must run before any pixi.js import.
import 'pixi.js/unsafe-eval'
import { useMemo, useRef, useEffect, useState } from 'react'
import { Application, Container } from 'pixi.js'
import { useFruitStore } from '../../state/fruitStore'
import { useTreeGrowthStore, type ArchivedTree } from '../../state/treeGrowthStore'
import { deriveFruitMarks, growthPointsFor, minDifficultyForPoints, nearestFruitMark, pointsToNextStage, targetStageForFruits } from '../../engine/task-ornaments'
import { deriveAdornments, deriveCanopyBlobs, deriveLeafClusters, deriveStrands, deriveVines, GROVE_SPECIES, GROUND_Y, leafShapeFor, TRUNK_X } from '../../engine/tree-growth'
import { drawWindTree, FULL_STYLE, getTreeColors, startTreeAnimation, TASKWOOD_STYLE, viewTransform } from '../../engine/tree-renderer'
import { canopyShade, shadeCss } from '../../engine/tree-renderer'
import { prefersReducedMotion } from '../../engine/tree-particles'
import { startParticleLayer } from '../../engine/tree-particles'
import { SCA_STEPS_PER_GROWTH } from '../../engine/tree-growth'
import { fullSpectrum, spectrumFor } from '../../domain/difficulty-spectrum'
import { readLightDir, readTaskwoodFlag, LIGHT_KEY, TASKWOOD_KEY } from '../../platform/flags'
import { speciesName } from '../../domain/species-unlocks'
import { SpeciesPanel } from './SpeciesPanel'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { play, seasonNotes } from '../../platform/sound'

function cssColor(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`
}

function ArchiveThumb({ entry, taskwood, lightSign }: { entry: ArchivedTree; taskwood: boolean; lightSign: 1 | -1 }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    ctx.clearRect(0, 0, canvas.width, canvas.height)
    const s = canvas.width / 100
    // Thumbnails follow the live Taskwood flag: ghost wood, dim leaves.
    const woodAlpha = taskwood ? 0.12 : 1
    const leafAlpha = taskwood ? 0.35 : 1

    const { trunk, leaf } = getTreeColors(entry.species)
    const trunkColor = cssColor(trunk)
    const leafColor = cssColor(leaf)
    const byId = new Map(entry.nodes.map((node, idx) => [node.id ?? idx, node] as const))
    const byPos = new Map(entry.nodes.map((node, idx) => [idx, node] as const))
    const hasChild = new Set<number>()
    for (const n of entry.nodes) {
      if (n.parentId !== null) hasChild.add(n.parentId)
    }

    ctx.globalAlpha = woodAlpha
    // Round caps/joins so chained strokes can't notch or gap at joints
    // (same seam class as the unified trunk strip).
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    for (const [idx, n] of entry.nodes.entries()) {
      if (n.parentId === null) continue
      const p = byId.get(n.parentId) ?? byPos.get(n.parentId) ?? byPos.get(idx - 1)
      if (!p) continue
      ctx.strokeStyle = trunkColor
      ctx.lineWidth = Math.max(1, n.thickness * s * 0.35)
      ctx.beginPath()
      ctx.moveTo(p.x * s, p.y * s)
      ctx.lineTo(n.x * s, n.y * s)
      ctx.stroke()
    }
    ctx.globalAlpha = 1
    const leafNodes = entry.nodes.map((n) => ({
      id: n.id,
      parentId: n.parentId,
      x: n.x,
      y: n.y,
      isTip: !hasChild.has(n.id),
      // Persisted since v5 (derived on load for older archives): exact live AO.
      order: n.order,
    }))
    const shape = leafShapeFor(entry.species)
    // Canopy volume blobs under the leaflets (live parity, back layer).
    // Shaded per-blob like the live renderer (was flat leafColor).
    for (const b of deriveCanopyBlobs(leafNodes, entry.seed, entry.finalGrowthStage, entry.species)) {
      ctx.fillStyle = shadeCss(leaf, b.shade)
      ctx.globalAlpha = 0.22 * leafAlpha
      ctx.beginPath()
      ctx.ellipse(b.x * s, b.y * s, Math.max(1, b.rx * s), Math.max(1, b.ry * s), 0, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
    for (const m of deriveLeafClusters(leafNodes, entry.seed, entry.finalGrowthStage, entry.species)) {
      // Live AO parity: shade * canopyShade(order) * backDim * light-facing.
      const backDim = m.layer === 0 ? 0.82 : 1
      const facing = 1 + lightSign * Math.cos(m.angle) * 0.06
      const dim = m.layer === 0 ? 0.85 : 1
      const factor = m.shade * canopyShade(m.order) * backDim * facing
      ctx.fillStyle = shadeCss(leaf, factor)
      ctx.strokeStyle = shadeCss(leaf, 0.7)
      ctx.beginPath()
      if (shape === 'round') {
        ctx.globalAlpha = 0.9 * dim * leafAlpha
        // Five-petal rosette like the live renderer, so flowering
        // archives (sakura/cherry/lotus) read correctly.
        const r = Math.max(1.2, m.len * 0.45 * s)
        for (let p = 0; p < 5; p++) {
          const pa = (p / 5) * Math.PI * 2 + m.angle
          ctx.moveTo(m.x * s + r * 0.62 + Math.cos(pa) * r * 0.3, m.y * s + Math.sin(pa) * r * 0.3)
          ctx.arc(m.x * s + Math.cos(pa) * r * 0.3, m.y * s + Math.sin(pa) * r * 0.3, r * 0.3, 0, Math.PI * 2)
        }
        ctx.fill()
        ctx.fillStyle = '#ffffff'
        ctx.globalAlpha = 0.55 * leafAlpha
        ctx.beginPath()
        ctx.arc(m.x * s + lightSign * r * 0.1, m.y * s - r * 0.08, r * 0.2, 0, Math.PI * 2)
        ctx.fill()
      } else if (shape === 'tri') {
        ctx.globalAlpha = 0.85 * dim * leafAlpha
        const dx = Math.cos(m.angle)
        const dy = Math.sin(m.angle)
        const L = Math.max(1, m.len * s)
        const W = Math.max(1, (m.wid / 2) * s)
        ctx.moveTo(m.x * s - dy * W, m.y * s + dx * W)
        ctx.lineTo(m.x * s + dx * L, m.y * s + dy * L)
        ctx.lineTo(m.x * s + dy * W, m.y * s - dx * W)
        ctx.closePath()
        ctx.fill()
      } else {
        // Pointed-oval like the live renderer (base, two shoulders, tip)
        // plus a short petiole stub so grove/maple thumbs stop reading flat.
        ctx.globalAlpha = 0.85 * dim * leafAlpha
        const dx = Math.cos(m.angle)
        const dy = Math.sin(m.angle)
        const L = Math.max(1.5, m.len * s)
        const W = Math.max(1, m.wid * s)
        const bx = m.x * s - dx * (L / 2)
        const by = m.y * s - dy * (L / 2)
        const nx = -dy
        const ny = dx
        ctx.moveTo(bx, by)
        ctx.lineTo(bx + dx * L * 0.35 + nx * (W / 2), by + dy * L * 0.35 + ny * (W / 2))
        ctx.lineTo(bx + dx * L, by + dy * L)
        ctx.lineTo(bx + dx * L * 0.35 - nx * (W / 2), by + dy * L * 0.35 - ny * (W / 2))
        ctx.closePath()
        ctx.fill()
        // Petiole stub: leaflet base back along its facing.
        ctx.globalAlpha = 0.8 * dim * leafAlpha
        ctx.lineWidth = Math.max(1, 0.3 * s)
        ctx.beginPath()
        ctx.moveTo(bx - dx * L * 0.25, by - dy * L * 0.25)
        ctx.lineTo(bx, by)
        ctx.stroke()
      }
      ctx.globalAlpha = 1
    }
    // Sagging vines (live parity, all species at stage 4+).
    ctx.strokeStyle = leafColor
    ctx.globalAlpha = 0.7 * leafAlpha
    ctx.lineWidth = Math.max(1, 0.45 * s)
    for (const v of deriveVines(leafNodes, entry.seed, entry.finalGrowthStage)) {
      const mx = ((v.x1 + v.x2) / 2) * s
      const my = ((v.y1 + v.y2) / 2 + v.sag) * s
      ctx.beginPath()
      ctx.moveTo(v.x1 * s, v.y1 * s)
      ctx.quadraticCurveTo(mx, my, v.x2 * s, v.y2 * s)
      ctx.stroke()
    }
    ctx.globalAlpha = 1
    // Weeping strands for legacy willow archives (live parity).
    if (entry.species === 'willow') {
      ctx.strokeStyle = leafColor
      ctx.globalAlpha = 0.7 * leafAlpha
      ctx.lineWidth = Math.max(1, 0.8 * s)
      for (const m of deriveStrands(leafNodes, entry.seed, entry.finalGrowthStage, entry.species)) {
        const ex = (m.x + m.sway) * s
        const ey = Math.min(88 * s, (m.y + m.len) * s)
        ctx.beginPath()
        ctx.moveTo(m.x * s, m.y * s)
        ctx.quadraticCurveTo(m.x * s + (ex - m.x * s) * 0.2, m.y * s + (ey - m.y * s) * 0.6, ex, ey)
        ctx.stroke()
      }
      ctx.globalAlpha = 1
    }
    // Blossoms/berries/samara for legacy fruiting archives (live parity).
    for (const m of deriveAdornments(entry.nodes, entry.seed, entry.finalGrowthStage, entry.species)) {
      ctx.fillStyle = cssColor(m.color)
      ctx.globalAlpha = 0.9 * leafAlpha
      ctx.beginPath()
      ctx.arc(m.x * s, m.y * s, Math.max(1.1, 1.2 * s), 0, Math.PI * 2)
      ctx.fill()
      ctx.globalAlpha = 1
    }
    // Season fruits (same pure derivation as the live renderer).
    for (const m of deriveFruitMarks(
      leafNodes,
      entry.seed,
      (entry.fruits ?? []).map((f) => ({ id: f.id, difficulty: f.difficulty })),
    )) {
      ctx.fillStyle = cssColor(m.color)
      ctx.globalAlpha = 0.95
      ctx.beginPath()
      ctx.arc(m.x * s, m.y * s, Math.max(1.2, m.size * s), 0, Math.PI * 2)
      ctx.fill()
      ctx.globalAlpha = 1
    }
  }, [entry, taskwood, lightSign])

  return (
    <canvas
      ref={canvasRef}
      width={96}
      height={96}
      className="rounded border border-stone-700 bg-stone-900"
    />
  )
}

const STAGE_NAMES = [
  'Seed', 'Sprout', 'Sapling', 'Young Tree', 'Growing Tree', 'Maturing Tree',
  'Mature Tree', 'Ancient Tree', 'Glowing Tree', 'Transcendent Tree', 'World Tree',
]

export function TreeDisplay() {
  const fruits = useFruitStore((s) => s.fruits)
  const archive = useTreeGrowthStore((s) => s.archive)
  const generation = useTreeGrowthStore((s) => s.generation)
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
  const [inspectedId, setInspectedId] = useState<string | null>(null)
  const [taskwood, setTaskwood] = useState(readTaskwoodFlag)
  const [lightRight, setLightRight] = useState(() => readLightDir() === 'right')
  const [nextSpecies, setNextSpecies] = useState(() => useTreeGrowthStore.getState().tree?.species ?? GROVE_SPECIES)
  const style = taskwood ? TASKWOOD_STYLE : FULL_STYLE

  const canopyStage = useTreeGrowthStore((s) => s.tree?.growthStage ?? null)
  const points = growthPointsFor(fruits)
  const targetStage = targetStageForFruits(fruits)
  const deficit = pointsToNextStage(fruits)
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
    if (animate) {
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
  }, [ready, targetStage, fruits, style, lightRight, viewport.w, viewport.h])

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
    try {
      localStorage.setItem(TASKWOOD_KEY, next ? 'on' : 'off')
    } catch {
      // persistence best-effort; the view still toggles
    }
  }

  const handleLightToggle = () => {
    const next = !lightRight
    setLightRight(next)
    try {
      localStorage.setItem(LIGHT_KEY, next ? 'right' : 'left')
    } catch {
      // persistence best-effort; the view still toggles
    }
  }

  const handleNewSeason = () => {
    setConfirmSeason(false)
    try {
      useTreeGrowthStore.getState().startNewSeason(useFruitStore.getState().fruits, nextSpecies)
      useFruitStore.getState().clear()
      play(seasonNotes())
      const planted = useTreeGrowthStore.getState().tree?.species ?? GROVE_SPECIES
      setSeasonDone(`Season ${generation + 1} archived to the Grove. A ${speciesName(planted)} seed is planted.`)
      if (seasonTimerRef.current) clearTimeout(seasonTimerRef.current)
      seasonTimerRef.current = setTimeout(() => setSeasonDone(null), 4000)
    } catch {
      // archiving must never break the UI
    }
  }

  const recentFruits = useMemo(() => [...fruits].slice(-8).reverse(), [fruits])
  const inspected = inspectedId ? (fruits.find((f) => f.id === inspectedId) ?? null) : null

  const handleCanvasPointer = (e: React.PointerEvent) => {
    const host = canvasRef.current
    if (!host || fruitMarks.length === 0) return
    const rect = host.getBoundingClientRect()
    const w = Math.max(100, Math.floor(rect.width))
    const h = Math.max(100, Math.floor(rect.height))
    if (w <= 0 || h <= 0) return
    const t = viewTransform(w, h)
    const hit = nearestFruitMark(fruitMarks, (e.clientX - rect.left - t.ox) / t.s, (e.clientY - rect.top - t.oy) / t.s)
    setInspectedId(hit ? hit.fruitId : null)
  }

  return (
    <div ref={containerRef} className="w-full flex flex-col gap-2">
      <div
        ref={canvasRef}
        className={`w-full shrink-0 h-[55vh] min-h-[360px] max-h-[620px] rounded-xl overflow-hidden border border-stone-800 ${fruitMarks.length > 0 ? 'cursor-pointer' : ''}`}
        role="img"
        aria-label={`Task tree${taskwood ? ' (Taskwood view)' : ''}, canopy stage ${canopyStage ?? 0}, ${points} growth points, ${fruits.length} fruits rooted${fruitMarks.length > 0 ? '. Tap a fruit to inspect it' : ''}`}
        onPointerDown={handleCanvasPointer}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setInspectedId(null)
        }}
        tabIndex={0}
      >
        {initError && !ready && (
          <p className="py-8 px-4 text-center text-sm text-stone-500">
            Tree view unavailable — graphics failed to start (see console).
            Your tasks and fruits still save.
          </p>
        )}
      </div>
      <div className="px-4 py-2 text-center border-t border-stone-800 bg-stone-900/80">
        <p className="text-lg font-semibold text-stone-200">{STAGE_NAMES[Math.min(10, Math.max(0, canopyStage ?? 0))]}</p>
        <p className="text-xs text-stone-500">
          Canopy {canopyStage ?? '—'} · {points} pts · {fruits.length} {fruits.length === 1 ? 'fruit' : 'fruits'} · Season {generation + 1}
        </p>
        <p className="text-sm text-stone-500">
          {targetStage >= 10
            ? 'World Tree — fully grown'
            : `${deficit} ${deficit === 1 ? 'pt' : 'pts'} to stage ${targetStage + 1}${finisher === null ? ' — hardest tasks finish it' : ` — a D${finisher} finishes it`}`}
        </p>

        <div className="mt-2 flex gap-1 justify-start flex-nowrap overflow-x-auto max-w-full px-1" aria-label="Difficulty spectrum legend">
          {fullSpectrum().map((s) => (
            <span key={s.difficulty} className="inline-flex items-center gap-1 text-[10px] text-stone-400">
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
                className="ml-auto text-stone-500 hover:text-stone-300 text-sm px-1"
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

        <div className="mt-2 flex flex-wrap gap-2 justify-center">
          <button
            onClick={handleTaskwoodToggle}
            aria-pressed={taskwood}
            aria-label="Toggle Taskwood view: fade the bark so fruits carry the tree"
            title="Taskwood: bark fades to a ghost, fruits carry the tree"
            className={`text-xs px-3 py-1.5 rounded border transition-colors ${
              taskwood
                ? 'bg-emerald-800 text-emerald-100 border-emerald-700'
                : 'bg-stone-800 hover:bg-stone-700 text-stone-300 border-stone-700'
            }`}
          >
            {taskwood ? 'Taskwood ✓' : 'Taskwood'}
          </button>
          <button
            onClick={handleLightToggle}
            aria-pressed={lightRight}
            aria-label="Flip the light direction for leaf and fruit highlights"
            title="Flip light: highlights fall from the left or right"
            className={`text-xs px-3 py-1.5 rounded border transition-colors ${
              lightRight
                ? 'bg-emerald-800 text-emerald-100 border-emerald-700'
                : 'bg-stone-800 hover:bg-stone-700 text-stone-300 border-stone-700'
            }`}
          >
            {lightRight ? 'Light →' : '← Light'}
          </button>
          <button
            onClick={() => setConfirmSeason(true)}
            className="text-xs px-3 py-1.5 rounded bg-stone-800 hover:bg-stone-700 text-stone-300 border border-stone-700 transition-colors"
          >
            Start new season (archive to Grove)
          </button>
        </div>
        <SpeciesPanel nextSpecies={nextSpecies} onNextSpeciesChange={setNextSpecies} />
        {confirmSeason && (
          <ConfirmDialog
            title={`Start season ${generation + 2}?`}
            summary={
              <>
                Season {generation + 1} ({fruits.length} {fruits.length === 1 ? 'fruit' : 'fruits'}, stage {canopyStage ?? 0})
                moves to the Grove and a {speciesName(nextSpecies)} seed is planted.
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
          <p className="mt-1 text-xs text-stone-500">Fruits appear once branches grow.</p>
        )}
        {taskwood && fruits.length === 0 && (
          <p className="mt-1 text-xs text-stone-500">Complete tasks to grow fruits — Taskwood shows the fruit structure.</p>
        )}
      </div>

      {archive.length > 0 && (
        <div className="px-4 py-3 border-t border-stone-800 bg-stone-950/60">
          <p className="text-xs font-semibold text-stone-400 mb-2">Grove — past seasons</p>
          <div className="flex gap-3 overflow-x-auto pb-1">
            {archive.map((entry) => (
              <div key={`${entry.seed}-${entry.archivedAt}`} className="flex-shrink-0 w-24">
                <ArchiveThumb entry={entry} taskwood={taskwood} lightSign={lightRight ? 1 : -1} />
                <div className="mt-1 text-[10px] text-stone-500 text-center leading-tight">
                  <div>Season {entry.generation + 1} · {speciesName(entry.species)}</div>
                  <div>Stage {entry.finalGrowthStage} · {(entry.fruits ?? []).length} fruits</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
