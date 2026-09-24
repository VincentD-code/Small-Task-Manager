import { useMemo, useRef, useEffect, useState } from 'react'
import { Application, Container } from 'pixi.js'
import { useCultivationStore } from '../../store/cultivationStore'
import { useQiStore } from '../../store/qiStore'
import { useRebirthStore } from '../../store/rebirthStore'
import { useTreeGrowthStore, type ArchivedTree } from '../../store/treeGrowthStore'
import { calculateTreeStage, calculateTotalQiToCap, getTreeStageName } from '../../engine/cultivation'
import { deriveAdornments, deriveLeafClusters, deriveStrands, leafFamilyFor, GROUND_Y, TRUNK_X } from '../../engine/tree-growth'
import { drawWindTree, getTreeColors, startTreeAnimation, viewTransform } from '../../engine/tree-renderer'
import { prefersReducedMotion } from '../../engine/tree-particles'
import { startParticleLayer } from '../../engine/tree-particles'
import { SCA_STEPS_PER_GROWTH } from '../../engine/tree-growth'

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

    const { trunk, leaf } = getTreeColors(entry.species, [])
    const trunkColor = cssColor(trunk)
    const leafColor = cssColor(leaf)
    // Positional lookup survives duplicate/missing ids (sanitize reindexes).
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
    // Leaf clusters (same derivation as live): rotated leaflets with shade.
    const family = leafFamilyFor(entry.species)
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
      if (family === 'blossom') {
        ctx.arc(m.x * s, m.y * s, Math.max(1.2, m.len * 0.45 * s), 0, Math.PI * 2)
      } else {
        ctx.ellipse(m.x * s, m.y * s, Math.max(1, (m.wid / 2) * s), Math.max(1, (m.len / 2) * s), m.angle, 0, Math.PI * 2)
      }
      ctx.fill()
      ctx.globalAlpha = 1
    }
    // Same pure derivation as the live renderer: weeping strands for willow.
    if (entry.species === 'willow') {
      ctx.strokeStyle = leafColor
      ctx.globalAlpha = 0.7
      ctx.lineWidth = Math.max(1, 0.8 * s)
      for (const m of deriveStrands(entry.nodes, entry.seed, entry.finalGrowthStage, entry.species)) {
        const cx = m.x * s
        const cy = m.y * s
        const ex = cx + m.sway * s
        const ey = Math.min(88 * s, cy + m.len * s)
        ctx.beginPath()
        ctx.moveTo(cx, cy)
        ctx.quadraticCurveTo(cx + (ex - cx) * 0.2, cy + (ey - cy) * 0.6, ex, ey)
        ctx.stroke()
        ctx.fillStyle = leafColor
        for (const t of [0.5, 0.9]) {
          ctx.beginPath()
          ctx.arc(cx + (ex - cx) * t, cy + (ey - cy) * t, Math.max(1, 1.1 * s), 0, Math.PI * 2)
          ctx.fill()
        }
        ctx.strokeStyle = leafColor
      }
      ctx.globalAlpha = 1
    }
    // Same pure derivation as the live renderer: blossoms/berries/fruit.
    for (const m of deriveAdornments(entry.nodes, entry.seed, entry.finalGrowthStage, entry.species)) {
      const cx = m.x * s
      const cy = m.y * s
      ctx.fillStyle = cssColor(m.color)
      ctx.globalAlpha = 0.9
      if (m.kind === 'blossom') {
        const r = Math.max(1.2, 1.4 * s)
        for (const [dx, dy] of [[-r * 0.55, 0], [r * 0.55, 0], [0, -r * 0.55]] as const) {
          ctx.beginPath()
          ctx.arc(cx + dx, cy + dy, r * 0.62, 0, Math.PI * 2)
          ctx.fill()
        }
        ctx.fillStyle = '#ffffff'
        ctx.beginPath()
        ctx.arc(cx, cy, r * 0.42, 0, Math.PI * 2)
        ctx.fill()
      } else {
        ctx.beginPath()
        ctx.arc(cx, cy, Math.max(1.1, 1.2 * s), 0, Math.PI * 2)
        ctx.fill()
      }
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

export function TreeDisplay() {
  const cycleQi = useCultivationStore((s) => s.progress.cycleQi)
  const currentCap = useCultivationStore((s) => s.progress.currentCap)
  const inventory = useQiStore((s) => s.inventory)
  const currentSpecies = useRebirthStore((s) => s.currentSpecies)
  const currentMutations = useRebirthStore((s) => s.currentMutations)
  const archive = useTreeGrowthStore((s) => s.archive)
  const canvasRef = useRef<HTMLDivElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const appRef = useRef<Application | null>(null)
  const initializedRef = useRef(false)
  const lastSpeciesRef = useRef(currentSpecies)
  const [ready, setReady] = useState(false)
  const [viewport, setViewport] = useState({ w: 400, h: 400 })

  // Attunement (spirit progress from cycleQi) vs Canopy (actual grown geometry).
  // They diverge whenever SCA stalls below the Qi-derived target — showing
  // both makes the stall legible instead of a lying single label.
  const stage = calculateTreeStage(cycleQi, currentCap)
  const canopyStage = useTreeGrowthStore((s) => s.tree?.growthStage ?? null)
  const topQi = useMemo(
    () =>
      Object.entries(inventory)
        .filter(([, v]) => v > 0)
        .sort(([, a], [, b]) => b - a)
        .slice(0, 3),
    [inventory],
  )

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
        // Resize the renderer immediately and trigger a repaint via viewport
        // state so the tree is redrawn at the new size (no stretching).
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
    // CSS pixel size — canvas.width/height are device px (resolution-scaled).
    // Prefer live container size (updates on resize via viewport state).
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
    // Max id (not node count) so non-sequential ids still animate correctly.
    const prevMaxId = store.tree ? store.tree.nodes.reduce((m, n) => Math.max(m, n.id), -1) : -1
    const speciesChanged = lastSpeciesRef.current !== currentSpecies
    lastSpeciesRef.current = currentSpecies

    // Growth is event-driven from Qi writes (see requestTreeGrowth); this is a
    // load-time catch-up backstop only (no Qi event fires on first mount).
    // Species-switch archiving lives solely in the store's advance().
    const upToDate =
      useTreeGrowthStore.getState().tree?.species === currentSpecies &&
      (useTreeGrowthStore.getState().tree?.growthStage ?? -1) >= stage
    if (!upToDate) store.advance(currentSpecies, stage, SCA_STEPS_PER_GROWTH)
    const tree = useTreeGrowthStore.getState().tree
    if (!tree) return

    const revealFromId = !initializedRef.current || speciesChanged ? 0 : prevMaxId + 1
    const isFirstMount = !initializedRef.current
    initializedRef.current = true

    const treeContainer = new Container()
    app.stage.addChild(treeContainer)

    let cleanup: () => void
    if (revealFromId > 0) {
      cleanup = startTreeAnimation(app, treeContainer, width, height, tree, currentMutations, revealFromId)
    } else {
      // Settled tree: static structure plus a live foliage-wind layer.
      cleanup = drawWindTree(app, treeContainer, width, height, tree, currentMutations)
    }

    // Ambient Qi motes above the branches; shimmer when mutations changed.
    const colors = getTreeColors(tree.species, currentMutations)
    const cleanupParticles = startParticleLayer(app, treeContainer, {
      width,
      height,
      growthStage: tree.growthStage,
      palette: { glow: colors.glow, leaf: colors.leaf },
      seed: tree.seed,
      initialBurst: !isFirstMount && currentMutations.length > 0,
    })

    // Breeze: GPU-cheap wind as a tiny rotation about the trunk base (no
    // repaint cost — the transform is composited). Skipped for reduced
    // motion; amplitude scales with canopy size.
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
  }, [ready, stage, currentSpecies, currentMutations, viewport.w, viewport.h])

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

  const pctToCap = Math.min(100, Math.round((cycleQi / Math.max(1, calculateTotalQiToCap(currentCap))) * 100))

  return (
    <div ref={containerRef} className="w-full h-full flex flex-col">
      <div ref={canvasRef} className="flex-1 w-full min-h-0" role="img" aria-label={`Spirit tree, ${currentSpecies}, attunement ${getTreeStageName(stage)}${canopyStage !== null ? `, canopy stage ${canopyStage}` : ''}, ${pctToCap}% to cap${currentMutations.length > 0 ? `, mutations: ${currentMutations.map((m) => m.name).join(', ')}` : ''}`} />
      <div className="px-4 py-2 text-center border-t border-stone-800 bg-stone-900/80">
        <p className="text-lg font-semibold text-stone-200">{getTreeStageName(stage)}</p>
        <p className="text-xs text-stone-500" title="Attunement is spirit progress from Qi; canopy is how far the branches actually grew">
          Attunement {stage} · Canopy {canopyStage !== null ? canopyStage : '—'}
        </p>
        <p className="text-sm text-stone-500">
          {pctToCap}% to cap
        </p>

        {currentMutations.length > 0 && (
          <div className="mt-1 space-y-1">
            {currentMutations.map((m) => (
              <div key={m.id} className="flex items-center justify-center gap-2 text-xs">
                <span className={`px-1.5 py-0.5 rounded font-medium ${
                  m.tier === 'mythic' ? 'bg-red-900/60 text-red-300' :
                  m.tier === 'legendary' ? 'bg-amber-900/60 text-amber-300' :
                  m.tier === 'rare' ? 'bg-sky-900/60 text-sky-300' :
                  m.tier === 'uncommon' ? 'bg-green-900/60 text-green-300' :
                  'bg-stone-700 text-stone-300'
                }`}>
                  {m.tier}
                </span>
                <span className="text-stone-300 font-medium">{m.name}</span>
                <span className="text-stone-500">{m.description}</span>
              </div>
            ))}
          </div>
        )}

        {topQi.length > 0 && (
          <div className="mt-1 flex gap-2 justify-center">
            {topQi.map(([type]) => (
              <span key={type} className="text-xs px-2 py-0.5 rounded-full bg-stone-700 text-stone-300">
                {type}
              </span>
            ))}
          </div>
        )}
      </div>

      {archive.length > 0 && (
        <div className="px-4 py-3 border-t border-stone-800 bg-stone-950/60">
          <p className="text-xs font-semibold text-stone-400 mb-2">Spirit Garden</p>
          <div className="flex gap-3 overflow-x-auto pb-1">
            {archive.map((entry) => (
              <div key={`${entry.seed}-${entry.archivedAt}`} className="flex-shrink-0 w-24">
                <ArchiveThumb entry={entry} />
                <div className="mt-1 text-[10px] text-stone-500 text-center leading-tight">
                  <div>Gen {entry.generation}</div>
                  <div>Stage {entry.finalGrowthStage}</div>
                  <div className="truncate">#{entry.seed.toString(16).slice(0, 6)}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}