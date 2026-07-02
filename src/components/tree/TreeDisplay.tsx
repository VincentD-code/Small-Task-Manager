import { useRef, useEffect, useState } from 'react'
import { Application, Container } from 'pixi.js'
import { useCultivationStore } from '../../store/cultivationStore'
import { useQiStore } from '../../store/qiStore'
import { useRebirthStore } from '../../store/rebirthStore'
import { calculateTreeStage, calculateTotalQiToCap, getTreeStageName } from '../../engine/cultivation'
import { startTreeAnimation } from '../../engine/tree-renderer'

const CANVAS_HEIGHT = 540

export function TreeDisplay() {
  const { progress } = useCultivationStore()
  const { getTopTypes } = useQiStore()
  const { currentSpecies, currentMutations } = useRebirthStore()
  const canvasRef = useRef<HTMLDivElement>(null)
  const appRef = useRef<Application | null>(null)
  const [ready, setReady] = useState(false)

  const stage = calculateTreeStage(progress.cycleQi, progress.currentCap)
  const topQi = getTopTypes(3)

  useEffect(() => {
    if (!canvasRef.current || appRef.current) return

    const el = canvasRef.current
    el.innerHTML = ''

    let destroyed = false

    const app = new Application()

    app.init({
      width: el.clientWidth || 400,
      height: CANVAS_HEIGHT,
      backgroundAlpha: 0,
      antialias: true,
      resolution: 1,
    }).then(() => {
      if (destroyed) { app.destroy(true); return }
      el.appendChild(app.canvas)
      appRef.current = app
      setReady(true)
    })

    return () => {
      destroyed = true
      appRef.current = null
      setReady(false)
      try { app.destroy(true) } catch { /* ignore */ }
    }
  }, [])

  useEffect(() => {
    if (!appRef.current || !ready) return
    const width = appRef.current.canvas.width
    const height = appRef.current.canvas.height
    const treeContainer = new Container()
    appRef.current.stage.addChild(treeContainer)
    const cleanup = startTreeAnimation(appRef.current, treeContainer, width, height, stage, currentSpecies)
    return () => {
      cleanup()
      appRef.current?.stage.removeChild(treeContainer)
      treeContainer.destroy({ children: true })
    }
  }, [ready, stage, currentSpecies])

  return (
    <div className="flex flex-col items-center rounded-lg border border-stone-700 bg-stone-900/50 shadow-lg overflow-hidden">
      <div ref={canvasRef} className="w-full" style={{ height: CANVAS_HEIGHT }} />
      <div className="px-4 pb-4 text-center">
        <p className="text-lg font-semibold text-stone-200">{getTreeStageName(stage)}</p>
        <p className="text-sm text-stone-500">
          {Math.round((progress.cycleQi / Math.max(1, calculateTotalQiToCap(progress.currentCap))) * 100)}% to cap
        </p>

        {currentMutations.length > 0 && (
          <div className="mt-3 space-y-1">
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
          <div className="mt-2 flex gap-2 justify-center">
            {topQi.map(([type]) => (
              <span key={type} className="text-xs px-2 py-0.5 rounded-full bg-stone-700 text-stone-300">
                {type}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
