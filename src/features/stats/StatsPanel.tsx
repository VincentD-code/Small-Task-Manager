import { useMemo } from 'react'
import { useFruitStore } from '../../state/fruitStore'
import { useTreeGrowthStore } from '../../state/treeGrowthStore'
import { difficultyHistogram, fruitsPerWeek, hardestTasks, seasonsFrom, seasonSummaries, totals } from '../../domain/stats'
import { fullSpectrum, spectrumFor } from '../../domain/difficulty-spectrum'
import { speciesName } from '../../domain/species-unlocks'
import { BarChart, type Bar } from './BarChart'
import { AchievementsSection } from './AchievementsSection'

const shortDate = (t: number) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
const fmtAvg = (v: number | null) => (v === null ? '—' : v.toFixed(1))

function Tile({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="rounded-lg border border-stone-800 bg-stone-900/60 px-3 py-2">
      <div className="text-2xl font-semibold text-stone-100 tabular-nums">{value}</div>
      <div className="text-xs text-stone-400">{label}</div>
      {hint && <div className="text-[10px] text-stone-500">{hint}</div>}
    </div>
  )
}

/** Statistics: fruits per week, difficulty mix, hardest tasks, season summaries. */
export function StatsPanel({ now = Date.now() }: { now?: number }) {
  const fruits = useFruitStore((s) => s.fruits)
  const archive = useTreeGrowthStore((s) => s.archive)
  const generation = useTreeGrowthStore((s) => s.generation)
  const stage = useTreeGrowthStore((s) => s.tree?.growthStage ?? 0)
  const species = useTreeGrowthStore((s) => s.tree?.species ?? 'grove')

  const seasons = useMemo(
    () => seasonsFrom(archive, { generation, species, stage, fruits }),
    [archive, generation, species, stage, fruits],
  )
  const all = useMemo(() => seasons.flatMap((s) => s.fruits), [seasons])
  const t = useMemo(() => totals(seasons, generation), [seasons, generation])
  const weekly = useMemo(() => fruitsPerWeek(all, now, 12), [all, now])
  const hist = useMemo(() => difficultyHistogram(all), [all])
  const hardest = useMemo(() => hardestTasks(all, 5), [all])
  const rows = useMemo(() => [...seasonSummaries(seasons)].reverse(), [seasons])

  const weekBars: Bar[] = weekly.map((w, i) => ({
    key: String(w.start),
    axisLabel: i % 2 === weekly.length % 2 ? shortDate(w.start) : '',
    value: w.fruits,
    label: `Week of ${shortDate(w.start)}`,
    detail: `${w.points} growth points`,
  }))
  const spectrum = fullSpectrum()
  const diffBars: Bar[] = hist.map((count, i) => ({
    key: String(i + 1),
    axisLabel: (
      <span className="inline-flex items-center gap-0.5">
        <span aria-hidden="true" className="inline-block w-1.5 h-1.5 rounded-full" style={{ background: spectrum[i].css }} />
        {i + 1}
      </span>
    ),
    value: count,
    label: `D${i + 1} ${spectrum[i].name}`,
  }))

  if (t.fruits === 0) {
    return (
      <section aria-labelledby="stats-heading" className="py-8 text-center">
        <h2 id="stats-heading" className="text-lg font-semibold text-stone-100">Statistics</h2>
        <p className="mt-2 text-sm text-stone-500">Complete a task to start your statistics. Every fruit counts.</p>
        <div className="mt-8 text-left">
          <AchievementsSection />
        </div>
      </section>
    )
  }

  return (
    <section aria-labelledby="stats-heading" className="flex flex-col gap-6">
      <h2 id="stats-heading" className="text-lg font-semibold text-stone-100">Statistics</h2>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        <Tile label="Fruits rooted" value={t.fruits} />
        <Tile label="Growth points" value={t.points} />
        <Tile label="Average difficulty" value={fmtAvg(t.avgDifficulty)} />
        <Tile label="Seasons archived" value={t.seasons} />
        <Tile label="World Trees" value={t.worldTrees} hint="seasons reaching stage 10" />
        <Tile label="Active days" value={t.activeDays} />
      </div>

      <AchievementsSection />

      <div>
        <h3 className="text-sm font-semibold text-stone-300 mb-2">Fruits per week · last 12 weeks</h3>
        <BarChart bars={weekBars} unit="fruits" title="Fruits per week, last 12 weeks" />
      </div>

      <div>
        <h3 className="text-sm font-semibold text-stone-300 mb-2">Fruits by difficulty</h3>
        <BarChart bars={diffBars} unit="fruits" title="Fruits by difficulty 1 to 10" height={110} />
      </div>

      <div>
        <h3 className="text-sm font-semibold text-stone-300 mb-2">Hardest tasks</h3>
        <ol className="flex flex-col gap-1">
          {hardest.map((f) => {
            const sp = spectrumFor(f.difficulty)
            return (
              <li key={f.id} className="flex items-center gap-2 text-sm">
                <span aria-hidden="true" className="inline-block w-2.5 h-2.5 rounded-full shrink-0" style={{ background: sp.css }} />
                <span className="text-stone-200 truncate">{f.taskName}</span>
                <span className="ml-auto text-xs text-stone-400 tabular-nums whitespace-nowrap">
                  D{f.difficulty} {sp.name} · {shortDate(Date.parse(f.completedAt))}
                </span>
              </li>
            )
          })}
        </ol>
      </div>

      <div>
        <h3 className="text-sm font-semibold text-stone-300 mb-2">Seasons</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-stone-400">
              <tr>
                <th scope="col" className="font-medium py-1">Season</th>
                <th scope="col" className="font-medium py-1">Tree</th>
                <th scope="col" className="font-medium py-1 text-right">Stage</th>
                <th scope="col" className="font-medium py-1 text-right">Fruits</th>
                <th scope="col" className="font-medium py-1 text-right">Points</th>
                <th scope="col" className="font-medium py-1 text-right">Avg D</th>
                <th scope="col" className="font-medium py-1 pl-3">Hardest</th>
              </tr>
            </thead>
            <tbody className="text-stone-300">
              {rows.map((r) => (
                <tr key={`${r.generation}-${r.archivedAt ?? 'now'}`} className="border-t border-stone-800">
                  <td className="py-1 whitespace-nowrap">
                    {r.generation + 1}
                    {r.current ? <span className="ml-1 text-emerald-400">(now)</span> : <span className="ml-1 text-stone-500">{shortDate(r.archivedAt!)}</span>}
                  </td>
                  <td className="py-1">{speciesName(r.species)}</td>
                  <td className="py-1 text-right tabular-nums">{r.stage}</td>
                  <td className="py-1 text-right tabular-nums">{r.fruits}</td>
                  <td className="py-1 text-right tabular-nums">{r.points}</td>
                  <td className="py-1 text-right tabular-nums">{fmtAvg(r.avgDifficulty)}</td>
                  <td className="py-1 pl-3 truncate max-w-[10rem]">{r.hardest ? `${r.hardest.taskName} (D${r.hardest.difficulty})` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-1 text-[10px] text-stone-500">History covers the current season plus the last 12 Grove seasons.</p>
      </div>
    </section>
  )
}
