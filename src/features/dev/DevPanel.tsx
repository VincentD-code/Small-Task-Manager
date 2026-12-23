import { useEffect, useRef, useState } from 'react'
import { useTaskStore } from '../../state/taskStore'
import { useFruitStore } from '../../state/fruitStore'
import { useTreeGrowthStore } from '../../state/treeGrowthStore'
import { GROVE_SPECIES, exportCanopyPreset, getSpeciesCanopy, importCanopyPreset, registerCustomCanopy, resetCustomCanopy } from '../../engine/tree-growth'
import { addDays, dayKeyOf, isDayKey } from '../../domain/dates'
import { growthPointsFor, targetStageForFruits } from '../../engine/task-ornaments'
import { spectrumFor } from '../../domain/difficulty-spectrum'
import { BRANCH_MESH_FLAG } from '../../engine/branch-mesh'
import { WIND_FLAG } from '../../engine/tree-renderer'
import { countFoliageOps, deriveCanopyBlobs, deriveLeafClusters, deriveVines, FOLIAGE_OP_BUDGET } from '../../engine/tree-growth'
import { LAYER_SOLO_KEY, LAYER_SOLO_ORDER, LIGHT_KEY, readLayerSolo } from '../../platform/flags'
import type { Difficulty } from '../../domain/types'

function DevSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details open className="bg-red-950/20 border border-red-800/40 rounded-lg">
      <summary className="cursor-pointer px-4 py-2 text-sm font-semibold text-red-300">{title}</summary>
      <div className="px-4 pb-4 flex flex-wrap gap-2">{children}</div>
    </details>
  )
}

function DevButton({ onClick, children, label }: { onClick: () => void; children: React.ReactNode; label: string }) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      className="text-xs px-3 py-1.5 rounded bg-stone-800 hover:bg-stone-700 text-stone-200 border border-stone-700 transition-colors"
    >
      {children}
    </button>
  )
}

/**
 * Simulated task completion through the REAL pipeline: add task → toggle →
 * fruit → tree growth. The only difference is the task is dev-spawned.
 */
function simulateTaskCompletion(difficulty: number): string {
  const tasks = useTaskStore.getState()
  tasks.addTask({
    name: `Dev task D${difficulty}`,
    description: '',
    category: 'general',
    difficulty: difficulty as Difficulty,
    estimatedTime: 10,
    dueDate: null,
    reminder: null,
    repeatType: 'none',
    repeatInterval: 0,
    subtasks: [],
  })
  const list = useTaskStore.getState().tasks
  const task = list[list.length - 1]
  useTaskStore.getState().toggleTask(task.id)
  const completed = useTaskStore.getState().tasks.find((t) => t.id === task.id)
  useFruitStore.getState().addFruit({
    taskId: task.id,
    taskName: task.name,
    difficulty: task.difficulty,
    completedAt: completed?.completedAt ?? new Date().toISOString(),
  })
  const fruits = useFruitStore.getState().fruits
  const points = growthPointsFor(fruits)
  const stage = targetStageForFruits(fruits)
  if (stage > 0) useTreeGrowthStore.getState().advance(GROVE_SPECIES, stage)
  return `Rooted D${difficulty} (+${spectrumFor(task.difficulty).growth} pts, total ${points} pts, stage ${stage})`
}

export function DevPanel() {
  const tree = useTreeGrowthStore((s) => s.tree)
  const generation = useTreeGrowthStore((s) => s.generation)
  const fruits = useFruitStore((s) => s.fruits)
  const [log, setLog] = useState<string[]>([])
  const [targetStage, setTargetStage] = useState(8)
  const [species, setSpecies] = useState(GROVE_SPECIES)
  const presetFileRef = useRef<HTMLInputElement>(null)
  // Foliage tuning knobs for the species above (clamped 0.4–2 / 0.4–2.5 /
  // 0–2.5 on apply; fill 0 disables blobs). Reloaded from the row whenever
  // the species id changes so the inputs always show the live values.
  const [clusterSize, setClusterSize] = useState('1')
  const [leafSize, setLeafSize] = useState('1')
  const [fillDensity, setFillDensity] = useState('1')
  useEffect(() => {
    const id = species.trim() === '' ? GROVE_SPECIES : species
    const c = getSpeciesCanopy(id)
    setClusterSize(String(c.clusterSize ?? 1))
    setLeafSize(String(c.leafSize ?? 1))
    setFillDensity(String(c.fillDensity ?? 1))
  }, [species])

  const say = (msg: string) => setLog((prev) => [`${new Date().toLocaleTimeString()}: ${msg}`, ...prev].slice(0, 8))

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold text-red-300">Developer Mode</h2>
      <p className="text-xs text-stone-500">
        Every button below calls the real store actions (same pipeline as gameplay, including tree growth
        and seasons). State here is tainted for testing — wipe before real play.
      </p>

      <div className="bg-stone-800/40 border border-stone-700 rounded-lg p-4 text-xs text-stone-400 font-mono space-y-1">
        <div>fruits {fruits.length} · points {growthPointsFor(fruits)} · canopy {tree?.growthStage ?? '—'} · nodes {tree?.nodes.length ?? 0} · season {generation + 1}</div>
        {tree && (
          <div>
            {(() => {
              const leaflets = deriveLeafClusters(tree.nodes, tree.seed, tree.growthStage, tree.species).length
              const blobs = deriveCanopyBlobs(tree.nodes, tree.seed, tree.growthStage, tree.species).length
              const vines = deriveVines(tree.nodes, tree.seed, tree.growthStage).length
              const ops = countFoliageOps({ leaflets, blobs, vines, strands: 0, adornments: 0, fruits: 0 })
              return `leaflets ${leaflets} · blobs ${blobs} · vines ${vines} · est. paint ops ~${ops} / budget ${FOLIAGE_OP_BUDGET}`
            })()}
          </div>
        )}
      </div>

      <DevSection title="Tasks">
        {[1, 5, 10].map((d) => (
          <DevButton key={d} label={`Complete a simulated D${d} task`} onClick={() => say(simulateTaskCompletion(d))}>
            Complete D{d}
          </DevButton>
        ))}
        <DevButton
          label="Backdate completions by one day"
          onClick={() => {
            const day = (iso: string | null) => {
              if (!iso) return iso
              return new Date(new Date(iso).getTime() - 86400000).toISOString()
            }
            const dayKey = (key: string | null) => (key && isDayKey(key) ? addDays(key, -1) : dayKeyOf(day(key)))
            useTaskStore.setState((s) => ({
              // Shift both timestamps so streak-continuation testing matches
              // the real path (toggleTask reads lastStreakDay, not just
              // completedAt). Fruits keep their dates (garden history).
              tasks: s.tasks.map((t) => ({
                ...t,
                completedAt: day(t.completedAt),
                lastStreakDay: dayKey(t.lastStreakDay ?? t.completedAt),
              })),
            }))
            say('Completions backdated 1 day (streak-continuation testing)')
          }}
        >
          −1 day completions
        </DevButton>
      </DevSection>

      <DevSection title="Tree">
        <label className="text-xs text-stone-400 flex items-center gap-2">
          Stage
          <input
            type="number"
            min={0}
            max={10}
            value={targetStage}
            onChange={(e) => setTargetStage(Math.min(10, Math.max(0, Math.floor(Number(e.target.value) || 0))))}
            aria-label="Target tree stage"
            className="w-16 px-2 py-1 rounded bg-stone-800 border border-stone-700 text-stone-200"
          />
        </label>
        <label className="text-xs text-stone-400 flex items-center gap-2">
          Species
          <input
            type="text"
            value={species}
            onChange={(e) => setSpecies(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 24))}
            aria-label="Tree species id"
            className="w-28 px-2 py-1 rounded bg-stone-800 border border-stone-700 text-stone-200"
          />
        </label>
        <DevButton
          label={`Grow ${species} to stage ${targetStage}`}
          onClick={() => {
            const id = species.trim() === '' ? GROVE_SPECIES : species
            useTreeGrowthStore.getState().advance(id, targetStage)
            say(`Tree (${id}) → stage ${targetStage}`)
          }}
        >
          Grow to stage
        </DevButton>
        <label className="text-xs text-stone-400 flex items-center gap-2" title="Canopy blob radius mult (0.4–2)">
          Cluster
          <input
            type="number"
            min={0.4}
            max={2}
            step={0.05}
            value={clusterSize}
            onChange={(e) => setClusterSize(e.target.value)}
            aria-label="Foliage cluster size"
            className="w-16 px-2 py-1 rounded bg-stone-800 border border-stone-700 text-stone-200"
          />
        </label>
        <label className="text-xs text-stone-400 flex items-center gap-2" title="Leaflet length mult (0.4–2.5)">
          Leaf
          <input
            type="number"
            min={0.4}
            max={2.5}
            step={0.05}
            value={leafSize}
            onChange={(e) => setLeafSize(e.target.value)}
            aria-label="Foliage leaf size"
            className="w-16 px-2 py-1 rounded bg-stone-800 border border-stone-700 text-stone-200"
          />
        </label>
        <label className="text-xs text-stone-400 flex items-center gap-2" title="Blob/top-puff emission mult (0–2.5); 0 disables blobs">
          Fill
          <input
            type="number"
            min={0}
            max={2.5}
            step={0.05}
            value={fillDensity}
            onChange={(e) => setFillDensity(e.target.value)}
            aria-label="Foliage fill density"
            className="w-16 px-2 py-1 rounded bg-stone-800 border border-stone-700 text-stone-200"
          />
        </label>
        <DevButton
          label="Apply foliage knobs to this species and regrow"
          onClick={() => {
            const id = species.trim() === '' ? GROVE_SPECIES : species
            const fixed = registerCustomCanopy(id, {
              ...getSpeciesCanopy(id),
              clusterSize: Number(clusterSize),
              leafSize: Number(leafSize),
              fillDensity: Number(fillDensity),
            })
            setClusterSize(String(fixed.clusterSize ?? 1))
            setLeafSize(String(fixed.leafSize ?? 1))
            setFillDensity(String(fixed.fillDensity ?? 1))
            useTreeGrowthStore.getState().advance(id, targetStage)
            say(`Tuned ${id}: cluster ${fixed.clusterSize} · leaf ${fixed.leafSize} · fill ${fixed.fillDensity} → stage ${targetStage}`)
          }}
        >
          Tune canopy
        </DevButton>
        <DevButton
          label="Grow to fully grown"
          onClick={() => {
            const id = species.trim() === '' ? GROVE_SPECIES : species
            useTreeGrowthStore.getState().advance(id, 10)
            say(`Tree (${id}) → fully grown`)
          }}
        >
          Max tree
        </DevButton>
        <DevButton
          label="Start new season"
          onClick={() => {
            useTreeGrowthStore.getState().startNewSeason(useFruitStore.getState().fruits)
            useFruitStore.getState().clear()
            say('New season started')
          }}
        >
          New season
        </DevButton>
        <DevButton
          label="Export this species canopy as a preset file"
          onClick={() => {
            try {
              const id = species.trim() === '' ? GROVE_SPECIES : species
              const blob = new Blob([exportCanopyPreset(id)], { type: 'application/json' })
              const url = URL.createObjectURL(blob)
              const a = document.createElement('a')
              a.href = url
              a.download = `${id}.canopy.json`
              document.body.appendChild(a)
              a.click()
              a.remove()
              setTimeout(() => URL.revokeObjectURL(url), 1000)
              say(`Exported ${id}.canopy.json`)
            } catch (err) {
              say(`Export failed: ${err instanceof Error ? err.message : 'unknown'}`)
            }
          }}
        >
          Export preset
        </DevButton>
        <DevButton
          label="Import a canopy preset file"
          onClick={() => presetFileRef.current?.click()}
        >
          Import preset
        </DevButton>
        <input
          ref={presetFileRef}
          type="file"
          accept="application/json"
          className="hidden"
          aria-label="Choose canopy preset file"
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (!file) return
            file.text().then((text) => {
              try {
                const id = importCanopyPreset(text)
                setSpecies(id)
                say(`Imported preset → ${id}`)
              } catch (err) {
                say(`Import failed: ${err instanceof Error ? err.message : 'unknown'}`)
              }
            }).catch(() => say('Import failed: unreadable file'))
          }}
        />
        <DevButton
          label="Reset this species to its built-in canopy"
          onClick={() => {
            const id = species.trim() === '' ? GROVE_SPECIES : species
            say(resetCustomCanopy(id) ? `Reset ${id} to built-in` : `${id} has no custom row`)
          }}
        >
          Reset preset
        </DevButton>
      </DevSection>

      <DevSection title="Render (spikes)">
        <DevButton
          label="Toggle tapered branch strips (reloads)"
          onClick={() => {
            try {
              const cur = localStorage.getItem(BRANCH_MESH_FLAG)
              localStorage.setItem(BRANCH_MESH_FLAG, cur === 'off' ? 'on' : 'off')
            } catch {
              // ignore
            }
            location.reload()
          }}
        >
          Toggle branch strips
        </DevButton>
        <DevButton
          label="Toggle foliage wind (takes effect on next tree paint)"
          onClick={() => {
            try {
              const cur = localStorage.getItem(WIND_FLAG)
              localStorage.setItem(WIND_FLAG, cur === 'off' ? 'on' : 'off')
              say(`Foliage wind ${cur === 'off' ? 'enabled' : 'disabled'}`)
            } catch {
              // ignore
            }
            location.reload()
          }}
        >
          Toggle foliage wind
        </DevButton>
        <DevButton
          label="Cycle foliage layer solo (reloads)"
          onClick={() => {
            try {
              const order = LAYER_SOLO_ORDER
              const cur = readLayerSolo()
              const next = order[(order.indexOf(cur) + 1) % order.length]
              localStorage.setItem(LAYER_SOLO_KEY, next)
              say(`Layer solo → ${next}`)
            } catch {
              // ignore
            }
            location.reload()
          }}
        >
          Cycle layer solo
        </DevButton>
        <DevButton
          label="Flip light direction (reloads)"
          onClick={() => {
            try {
              const cur = localStorage.getItem(LIGHT_KEY)
              localStorage.setItem(LIGHT_KEY, cur === 'right' ? 'left' : 'right')
              say(`Light → ${cur === 'right' ? 'left' : 'right'}`)
            } catch {
              // ignore
            }
            location.reload()
          }}
        >
          Flip light
        </DevButton>
      </DevSection>

      {log.length > 0 && (
        <div className="bg-stone-800/40 border border-stone-700 rounded-lg p-4 space-y-1" aria-live="polite">
          {log.map((line, i) => (
            <div key={`${i}-${line}`} className="text-xs text-stone-400 font-mono">{line}</div>
          ))}
        </div>
      )}
    </div>
  )
}
