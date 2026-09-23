import { useMemo, useRef, useEffect, useState } from 'react'
import { Application, Container } from 'pixi.js'
import { useCultivationStore } from '../../store/cultivationStore'
import { useQiStore } from '../../store/qiStore'
import { useRebirthStore } from '../../store/rebirthStore'
import { useTreeGrowthStore, type ArchivedTree } from '../../store/treeGrowthStore'
import { calculateTreeStage, calculateTotalQiToCap, getTreeStageName } from '../../engine/cultivation'
import { drawTree, startTreeAnimation } from '../../engine/tree-renderer'
import { SCA_STEPS_PER_GROWTH } from '../../engine/tree-growth'
import { SPECIES } from '../../lib/species'

function ArchiveThumb({ entry }: { entry: ArchivedTree }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    ctx.clearRect(0, 0, canvas.width, canvas.height)
    const s = canvas.width / 100

    const species = SPECIES.find((sp) => sp.id === entry.species)
    const trunkColor = species?.id === 'cherry_blossom' || species?.id === 'sakura' ? '#4A2C1A' : '#5C3A1E'
    const byId = new Map(entry.nodes.map((node) => [node.id ?? entry.nodes.indexOf(node), node]))

    for (const n of entry.nodes) {
      if (n.parentId === null) continue
      const p = byId.get(n.parentId)
      if (!p) continue
      ctx.strokeStyle = trunkColor
      ctx.lineWidth = Math.max(1, n.thickness * s * 0.35)
      ctx.beginPath()
      ctx.moveTo(p.x * s, p.y * s)
      ctx.lineTo(n.x * s, n.y * s)
      ctx.stroke()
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

  const stage = calculateTreeStage(cycleQi, currentCap)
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
      if (!a || destroyed) return
      const w = container?.clientWidth ?? 400
      const h = container?.clientHeight ?? 400
      if (w > 0 && h > 0) {
        a.renderer.resize(w, h)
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
    const cssWidth = app.canvas.clientWidth || app.renderer.width / (app.renderer.resolution || 1)
    const cssHeight = app.canvas.clientHeight || app.renderer.height / (app.renderer.resolution || 1)
    const width = Math.max(100, Math.floor(cssWidth))
    const height = Math.max(100, Math.floor(cssHeight))

    const store = useTreeGrowthStore.getState()
    const prevCount = store.tree?.nodes.length ?? 0
    const speciesChanged = lastSpeciesRef.current !== currentSpecies
    lastSpeciesRef.current = currentSpecies

    // A species switch outside the rebirth transaction must not silently drop
    // a grown tree: archive it first so it reaches the Spirit Garden.
    if (store.tree && store.tree.species !== currentSpecies && store.tree.nodes.length > 1) {
      store.archiveAndReset(currentSpecies)
    }
    const upToDate =
      useTreeGrowthStore.getState().tree?.species === currentSpecies &&
      (useTreeGrowthStore.getState().tree?.growthStage ?? -1) >= stage
    if (!upToDate) store.advance(currentSpecies, stage, SCA_STEPS_PER_GROWTH)
    const tree = useTreeGrowthStore.getState().tree
    if (!tree) return

    const revealFromId = !initializedRef.current || speciesChanged ? 0 : prevCount
    initializedRef.current = true

    const treeContainer = new Container()
    app.stage.addChild(treeContainer)

    let cleanup: () => void
    if (revealFromId > 0) {
      cleanup = startTreeAnimation(app, treeContainer, width, height, tree, currentMutations, revealFromId)
    } else {
      cleanup = drawTree(treeContainer, width, height, tree, currentMutations)
    }

    return () => {
      cleanup()
      app.stage.removeChild(treeContainer)
      treeContainer.destroy({ children: true })
    }
  }, [ready, stage, currentSpecies, currentMutations])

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

  const pctToCap = Math.round((cycleQi / Math.max(1, calculateTotalQiToCap(currentCap))) * 100)

  return (
    <div ref={containerRef} className="w-full h-full flex flex-col">
      <div ref={canvasRef} className="flex-1 w-full min-h-0" role="img" aria-label={`Spirit tree, ${getTreeStageName(stage)}, ${pctToCap}% to cap`} />
      <div className="px-4 py-2 text-center border-t border-stone-800 bg-stone-900/80">
        <p className="text-lg font-semibold text-stone-200">{getTreeStageName(stage)}</p>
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