import { useState } from 'react'
import { useCultivationStore } from '../../store/cultivationStore'
import { getEffectiveGraceDays, previewNextStreak, useTaskStore } from '../../store/taskStore'
import { useQiStore } from '../../store/qiStore'
import { useCollectionStore } from '../../store/collectionStore'
import { useRebirthStore } from '../../store/rebirthStore'
import { useEnlightenmentStore, calculateEnlightenment, getQiGainMultiplier } from '../../store/enlightenmentStore'
import { useEventStore } from '../../store/eventStore'
import { useTreeGrowthStore } from '../../store/treeGrowthStore'
import { rollQiType } from '../../engine/qi'
import { calculateTreeStage } from '../../engine/cultivation'
import { computeTaskReward } from '../../lib/task-rewards'
import { getSpeciesBonus, SPECIES } from '../../lib/species'
import { QI_TYPE_NAMES } from '../../lib/qi-types'
import { MUTATION_POOL } from '../../engine/mutations'
import { EVENT_POOL, createDailyEvent } from '../../lib/events'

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
 * Simulated task completion through the REAL reward path (same helper as the
 * task list): streak preview → shared reward computation → toggle → Qi →
 * drops → enlightenment. The only difference is the task is dev-spawned.
 */
function simulateTaskCompletion(difficulty: number): string {
  const tasks = useTaskStore.getState()
  const cultivation = useCultivationStore.getState()
  const qi = useQiStore.getState()
  const collections = useCollectionStore.getState()
  const enlightenment = useEnlightenmentStore.getState()
  const rebirth = useRebirthStore.getState()
  const events = useEventStore.getState()

  tasks.addTask({
    name: `Dev task D${difficulty}`,
    description: '',
    category: 'general',
    difficulty,
    estimatedTime: 10,
    dueDate: null,
    reminder: null,
    repeatType: 'none',
    repeatInterval: 0,
    subtasks: [],
  })
  const task = useTaskStore.getState().tasks[useTaskStore.getState().tasks.length - 1]
  const todayKey = new Date().toISOString().slice(0, 10)
  const streak = previewNextStreak(task, todayKey, getEffectiveGraceDays())
  const gain = computeTaskReward({
    difficulty: task.difficulty,
    streak,
    realmRank: cultivation.progress.realmRank,
    currentCap: cultivation.progress.currentCap,
    qiAbsorptionLevel: rebirth.getStatLevel('qiAbsorption') + getSpeciesBonus(rebirth.currentSpecies, 'qiAbsorption'),
    difficultyBonusLevel: rebirth.getStatLevel('difficultyBonus') + getSpeciesBonus(rebirth.currentSpecies, 'difficultyBonus'),
    flowMult: getQiGainMultiplier(),
  })
  tasks.toggleTask(task.id)
  if (cultivation.progress.dantianQi >= cultivation.progress.dantianCapacity) {
    cultivation.addCycleQi(gain)
  } else {
    cultivation.addQi(gain)
  }
  const luck = 0.02 * Math.max(0, rebirth.getStatLevel('luck') + getSpeciesBonus(rebirth.currentSpecies, 'luck'))
  const drop = rollQiType(task.difficulty, streak, Math.random, luck)
  if (drop) {
    qi.addQiType(drop.name)
    collections.unlock('qi_types', drop.name)
  }
  const insight = calculateEnlightenment(
    task.difficulty,
    streak,
    rebirth.getStatLevel('insightRate') + getSpeciesBonus(rebirth.currentSpecies, 'insightRate'),
  )
  if (insight > 0) enlightenment.addPoints(insight)
  void events
  return `+${gain} Qi${drop ? ` + ${drop.name}` : ''}`
}

export function DevPanel() {
  const progress = useCultivationStore((s) => s.progress)
  const tree = useTreeGrowthStore((s) => s.tree)
  const generation = useTreeGrowthStore((s) => s.generation)
  const [log, setLog] = useState<string[]>([])
  const [targetStage, setTargetStage] = useState(8)

  const say = (msg: string) => setLog((prev) => [`${new Date().toLocaleTimeString()}: ${msg}`, ...prev].slice(0, 8))
  const attunement = calculateTreeStage(progress.cycleQi, progress.currentCap)

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold text-red-300">Developer Mode</h2>
      <p className="text-xs text-stone-500">
        Every button below calls the real store actions (same pipeline as gameplay, including tree growth,
        forfeiture, and archiving). State here is tainted for testing — wipe before real play.
      </p>

      <div className="bg-stone-800/40 border border-stone-700 rounded-lg p-4 text-xs text-stone-400 font-mono space-y-1">
        <div>rank {progress.realmRank} · layer {progress.subLevel} · cap {progress.currentCap}</div>
        <div>dantian {progress.dantianQi}/{progress.dantianCapacity} · cycleQi {progress.cycleQi}</div>
        <div>attunement {attunement} · canopy {tree?.growthStage ?? '—'} · nodes {tree?.nodes.length ?? 0} · gen {generation}</div>
      </div>

      <DevSection title="Energy">
        {[100, 1000, 10000].map((n) => (
          <DevButton key={n} label={`Add ${n} Qi`} onClick={() => { useCultivationStore.getState().addQi(n); say(`+${n} Qi`) }}>
            +{n} Qi
          </DevButton>
        ))}
        <DevButton
          label="Fill dantian to full"
          onClick={() => {
            const p = useCultivationStore.getState().progress
            useCultivationStore.getState().addQi(Math.max(0, p.dantianCapacity - p.dantianQi))
            say('Dantian filled')
          }}
        >
          Fill dantian
        </DevButton>
        <DevButton label="Add 1000 cycle-only Qi" onClick={() => { useCultivationStore.getState().addCycleQi(1000); say('+1000 cycle Qi') }}>
          +1000 cycle Qi
        </DevButton>
        <DevButton
          label="Force breakthrough"
          onClick={() => {
            const ok = useCultivationStore.getState().breakthrough()
            say(ok ? 'Breakthrough!' : 'Breakthrough blocked (not full or at cap)')
          }}
        >
          Breakthrough
        </DevButton>
        <DevButton label="Raise cap by 5" onClick={() => { useCultivationStore.getState().setCap(progress.currentCap + 5); say('Cap +5') }}>
          Cap +5
        </DevButton>
      </DevSection>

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
            useTaskStore.setState((s) => ({
              tasks: s.tasks.map((t) => ({ ...t, completedAt: day(t.completedAt) })),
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
        <DevButton
          label={`Grow current species to stage ${targetStage}`}
          onClick={() => {
            const species = useRebirthStore.getState().currentSpecies
            useTreeGrowthStore.getState().advance(species, targetStage)
            say(`Tree → stage ${targetStage}`)
          }}
        >
          Grow to stage
        </DevButton>
        <DevButton
          label="Grow to fully grown"
          onClick={() => {
            const species = useRebirthStore.getState().currentSpecies
            useTreeGrowthStore.getState().advance(species, 10)
            say('Tree → fully grown')
          }}
        >
          Max tree
        </DevButton>
        {SPECIES.slice(0, 7).map((s) => (
          <DevButton
            key={s.id}
            label={`Plant ${s.name} seed`}
            onClick={() => { useTreeGrowthStore.getState().advance(s.id, 0); say(`Planted ${s.name}`) }}
          >
            {s.name}
          </DevButton>
        ))}
      </DevSection>

      <DevSection title="Economy">
        <DevButton label="Add 50 spirit essence" onClick={() => { useRebirthStore.getState().addSpiritEssence(50); say('+50 essence') }}>
          +50 essence
        </DevButton>
        <DevButton
          label="Grant 5 random elemental Qi"
          onClick={() => {
            const names: string[] = []
            for (let i = 0; i < 5; i++) {
              const name = QI_TYPE_NAMES[Math.floor(Math.random() * QI_TYPE_NAMES.length)]
              useQiStore.getState().addQiType(name)
              useCollectionStore.getState().unlock('qi_types', name)
              names.push(name)
            }
            say(`Granted: ${names.join(', ')}`)
          }}
        >
          +5 Qi types
        </DevButton>
        <DevButton label="Add 100 enlightenment" onClick={() => { useEnlightenmentStore.getState().addPoints(100); say('+100 ◎') }}>
          +100 ◎
        </DevButton>
        <DevButton label="Add 3 grace days" onClick={() => { useEventStore.getState().addBonusGrace(3); say('+3 grace days') }}>
          +3 grace
        </DevButton>
        <DevButton
          label="Unlock all species and mutations"
          onClick={() => {
            const c = useCollectionStore.getState()
            for (const s of SPECIES) c.unlock('species', s.id)
            for (const m of MUTATION_POOL) c.unlock('mutations', m.id)
            say('Collections completed (species + mutations)')
          }}
        >
          Unlock collections
        </DevButton>
      </DevSection>

      <DevSection title="Time & events">
        <DevButton
          label="Reset event clock (forces a fresh daily roll)"
          onClick={() => {
            useEventStore.setState({ currentEvent: null, lastEventDate: null })
            useEventStore.getState().checkDailyEvent()
            say('Event clock reset')
          }}
        >
          Reroll event
        </DevButton>
        {EVENT_POOL.slice(0, 5).map((t) => (
          <DevButton
            key={t.id}
            label={`Trigger event ${t.name}`}
            onClick={() => {
              useEventStore.setState({ currentEvent: createDailyEvent(t), lastEventDate: new Date().toISOString() })
              say(`Event: ${t.name}`)
            }}
          >
            {t.name}
          </DevButton>
        ))}
      </DevSection>

      <DevSection title="Render (spikes)">
        <DevButton
          label="Toggle tapered branch strips (reloads)"
          onClick={() => {
            try {
              const cur = localStorage.getItem('spirit-bonsai-branch-mesh')
              localStorage.setItem('spirit-bonsai-branch-mesh', cur === 'off' ? 'on' : 'off')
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
              const cur = localStorage.getItem('spirit-bonsai-wind')
              localStorage.setItem('spirit-bonsai-wind', cur === 'off' ? 'on' : 'off')
              say(`Foliage wind ${cur === 'off' ? 'enabled' : 'disabled'}`)
            } catch {
              // ignore
            }
          }}
        >
          Toggle foliage wind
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
