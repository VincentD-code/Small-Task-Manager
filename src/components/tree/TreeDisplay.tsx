import { useMemo, useRef, useEffect, useState } from 'react'
import { Application, Container } from 'pixi.js'
import { useFruitStore } from '../../store/fruitStore'
import { useTreeGrowthStore, type ArchivedTree } from '../../store/treeGrowthStore'
import { deriveFruitMarks, nearestFruitMark, targetStageForFruitCount, FRUITS_PER_STAGE } from '../../engine/task-ornaments'
import { deriveLeafClusters, GROVE_SPECIES, GROUND_Y, TRUNK_X } from '../../engine/tree-growth'
import { drawWindTree, FULL_STYLE, getTreeColors, startTreeAnimation, TASKWOOD_STYLE, viewTransform } from '../../engine/tree-renderer'
import { prefersReducedMotion } from '../../engine/tree-particles'
import { startParticleLayer } from '../../engine/tree-particles'
import { SCA_STEPS_PER_GROWTH } from '../../engine/tree-growth'
import { fullSpectrum, spectrumFor } from '../../lib/difficulty-spectrum'

function cssColor(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`
}

function ArchiveThumb({ entry }: { entry: ArchivedTree }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    ctx.clearRect(0, 0, canvas.width, canvas.height)
    const s = canvas.width / 100

    const { trunk, leaf } = getTreeColors(entry.species)
    const trunkColor = cssColor(trunk)
    const leafColor = cssColor(leaf)
    const byId = new Map(entry.nodes.map((node, idx) => [node.id ?? idx, node] as const))
    const byPos = new Map(entry.nodes.map((node, idx) => [idx, node] as const))
    const hasChild = new Set<number>()
    for (const n of entry.nodes) {
      if (n.parentId !== null) hasChild.add(n.parentId)
    }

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
    const leafNodes = entry.nodes.map((n) => ({
      id: n.id,
      parentId: n.parentId,
      x: n.x,
      y: n.y,
      isTip: !hasChild.has(n.id),
    }))
    for (const m of deriveLeafClusters(leafNodes, entry.seed, entry.finalGrowthStage, entry.species)) {
      ctx.fillStyle = leafColor
      ctx.globalAlpha = 0.85
      ctx.beginPath()
      ctx.ellipse(m.x * s, m.y * s, Math.max(1, (m.wid / 2) * s), Math.max(1, (m.len / 2) * s), m.angle, 0, Math.PI * 2)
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
  }, [entry])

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

/** Persisted Taskwood view flag (faded bark, fruits carry the tree). */
const TASKWOOD_KEY = 'task-tree-taskwood'

function readTaskwoodFlag(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(TASKWOOD_KEY) === 'on'
  } catch {
    return false
  }
}

export function TreeDisplay() {
  const fruits = useFruitStore((s) => s.fruits)
  const archive = useTreeGrowthStore((s) => s.archive)
  const generation = useTreeGrowthStore((s) => s.generation)
  const canvasRef = useRef<HTMLDivElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const appRef = useRef<Application | null>(null)
  const initializedRef = useRef(false)
  const [ready, setReady] = useState(false)
  const [viewport, setViewport] = useState({ w: 400, h: 400 })
  const [seasonDone, setSeasonDone] = useState<string | null>(null)
  const [inspectedId, setInspectedId] = useState<string | null>(null)
  const [taskwood, setTaskwood] = useState(readTaskwoodFlag)
  const style = taskwood ? TASKWOOD_STYLE : FULL_STYLE

  const canopyStage = useTreeGrowthStore((s) => s.tree?.growthStage ?? null)
  const targetStage = targetStageForFruitCount(fruits.length)
  const nextAt = (targetStage + 1) * FRUITS_PER_STAGE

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
    const container = containerRef.current
    const width = container?.clientWidth ?? 400
    const height = container?.clientHeight ?? 400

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
    })

    const ro = new ResizeObserver(() => {
      const a = appRef.current
      if (destroyed) return
      const w = container?.clientWidth ?? 400
      const h = container?.clientHeight ?? 400
      if (w > 0 && h > 0) {
        a?.renderer.resize(w, h)
        setViewport((prev) => (prev.w === w && prev.h === h ? prev : { w, h }))
      }
    })
    if (container) ro.observe(container)

    return () => {
      destroyed = true
      ro.disconnect()
    }
  }, [])

  useEffect(() => {
    if (!appRef.current || !ready) return
    const app = appRef.current
    const liveW = containerRef.current?.clientWidth
    const liveH = containerRef.current?.clientHeight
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
    // task completion): grow the grove to the fruit-count stage.
    const upToDate =
      useTreeGrowthStore.getState().tree?.species === GROVE_SPECIES &&
      (useTreeGrowthStore.getState().tree?.growthStage ?? -1) >= targetStage
    if (!upToDate && targetStage > 0) store.advance(GROVE_SPECIES, targetStage, SCA_STEPS_PER_GROWTH)
    else if (!useTreeGrowthStore.getState().tree) store.advance(GROVE_SPECIES, 0, SCA_STEPS_PER_GROWTH)
    const tree = useTreeGrowthStore.getState().tree
    if (!tree) return

    const marks = deriveFruitMarks(
      tree.nodes,
      tree.seed,
      useFruitStore.getState().fruits.map((f) => ({ id: f.id, difficulty: f.difficulty })),
    )
    const revealFromId = !initializedRef.current ? 0 : prevMaxId + 1
    initializedRef.current = true

    const treeContainer = new Container()
    app.stage.addChild(treeContainer)

    let cleanup: () => void
    if (revealFromId > 0) {
      cleanup = startTreeAnimation(app, treeContainer, width, height, tree, marks, revealFromId, style)
    } else {
      cleanup = drawWindTree(app, treeContainer, width, height, tree, marks, style)
    }

    const colors = getTreeColors(tree.species)
    const cleanupParticles = startParticleLayer(app, treeContainer, {
      width,
      height,
      growthStage: tree.growthStage,
      palette: { glow: colors.glow, leaf: colors.leaf },
      seed: tree.seed,
      initialBurst: false,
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
    }
  }, [ready, targetStage, fruits.length, style, viewport.w, viewport.h])

  useEffect(() => {
    return () => {
      if (appRef.current) {
        appRef.current.destroy(true)
        appRef.current = null
        setReady(false)
        initializedRef.current = false
      }
    }
  }, [])

  const handleTaskwoodToggle = () => {
    const next = !taskwood
    setTaskwood(next)
    try {
      localStorage.setItem(TASKWOOD_KEY, next ? 'on' : 'off')
    } catch {
      // persistence best-effort; the view still toggles
    }
  }

  const handleNewSeason = () => {
    try {
      useTreeGrowthStore.getState().startNewSeason(useFruitStore.getState().fruits)
      useFruitStore.getState().clear()
      setSeasonDone(`Season ${generation + 1} archived to the Grove.`)
      setTimeout(() => setSeasonDone(null), 4000)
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
    <div ref={containerRef} className="w-full h-full flex flex-col">
      <div
        ref={canvasRef}
        className={`flex-1 w-full min-h-0 ${fruitMarks.length > 0 ? 'cursor-pointer' : ''}`}
        role="img"
        aria-label={`Task tree${taskwood ? ' (Taskwood view)' : ''}, canopy stage ${canopyStage ?? 0}, ${fruits.length} fruits rooted${fruitMarks.length > 0 ? '. Tap a fruit to inspect it' : ''}`}
        onPointerDown={handleCanvasPointer}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setInspectedId(null)
        }}
        tabIndex={0}
      />
      <div className="px-4 py-2 text-center border-t border-stone-800 bg-stone-900/80">
        <p className="text-lg font-semibold text-stone-200">{STAGE_NAMES[Math.min(10, Math.max(0, canopyStage ?? 0))]}</p>
        <p className="text-xs text-stone-500">
          Canopy {canopyStage ?? '—'} · {fruits.length} fruits rooted · Season {generation + 1}
        </p>
        <p className="text-sm text-stone-500">
          {targetStage >= 10
            ? 'World Tree — fully grown'
            : `${Math.max(0, nextAt - fruits.length)} more fruits to stage ${targetStage + 1} (${FRUITS_PER_STAGE} per stage)`}
        </p>

        <div className="mt-2 flex flex-wrap gap-1 justify-center" aria-label="Difficulty spectrum legend">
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
                className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border transition-colors ${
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
            onClick={handleNewSeason}
            className="text-xs px-3 py-1.5 rounded bg-stone-800 hover:bg-stone-700 text-stone-300 border border-stone-700 transition-colors"
          >
            Start new season (archive to Grove)
          </button>
        </div>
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
                <ArchiveThumb entry={entry} />
                <div className="mt-1 text-[10px] text-stone-500 text-center leading-tight">
                  <div>Season {entry.generation + 1}</div>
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
