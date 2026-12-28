import { useTreeGrowthStore } from '../../state/treeGrowthStore'
import { useMemo, useState } from 'react'
import { useHistory } from '../../state/hooks'
import { difficultyHistogram, fruitsPerWeek, hardestTasks, seasonsFrom, seasonSummaries, totals, type SeasonSummaryRow } from '../../domain/stats'
import { fullSpectrum, spectrumFor } from '../../domain/difficulty-spectrum'
import { speciesName } from '../../domain/species-unlocks'
import { SeasonNameDialog } from '../tree/SeasonNameDialog'
import { BarChart, type Bar } from './BarChart'
import { WeeklyReviewCard } from './WeeklyReviewCard'
import { AchievementsSection } from './AchievementsSection'
import { sectionHeading } from '../../ui/styles'

const shortDate = (t: number) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
const fmtAvg = (v: number | null) => (v === null ? '—' : v.toFixed(1))

function Tile({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="rounded-2xl bg-stone-800/50 px-4 py-3">
      <div className="text-2xl font-semibold text-stone-100 tabular-nums">{value}</div>
      <div className="text-xs text-stone-400">{label}</div>
      {hint && <div className="text-xs text-stone-400">{hint}</div>}
    </div>
  )
}

/** Statistics: fruits per week, difficulty mix, hardest tasks, season summaries. */
export function StatsPanel({ now = Date.now() }: { now?: number }) {
  const { fruits, seasons: past, generation, stage, species } = useHistory()
  const goal = useTreeGrowthStore((s) => s.seasonGoal)
  const goalName = goal?.name ?? ''
  const [naming, setNaming] = useState<SeasonSummaryRow | null>(null)

  const seasons = useMemo(
    () => seasonsFrom(past, { generation, species, stage, fruits, name: goalName }),
    [past, generation, species, stage, fruits, goalName],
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
      <section aria-labelledby="stats-heading" className="glass rounded-3xl px-5 py-8 text-center">
        <h2 id="stats-heading" className="text-2xl font-semibold tracking-tight text-stone-50">Statistics</h2>
        <p className="mt-2 text-sm text-stone-400">Complete a task to start your statistics. Every fruit counts.</p>
        <div className="mt-8 text-left">
          <AchievementsSection />
        </div>
      </section>
    )
  }

  return (
    <section aria-labelledby="stats-heading" className="glass flex flex-col gap-7 rounded-3xl p-5 sm:p-6">
      <h2 id="stats-heading" className="text-2xl font-semibold tracking-tight text-stone-50">Statistics</h2>

      <WeeklyReviewCard fruits={all} now={now} />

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
        <h3 className={sectionHeading}>Fruits per week · last 12 weeks</h3>
        <BarChart bars={weekBars} unit="fruits" title="Fruits per week, last 12 weeks" />
      </div>

      <div>
        <h3 className={sectionHeading}>Fruits by difficulty</h3>
        <BarChart bars={diffBars} unit="fruits" title="Fruits by difficulty 1 to 10" height={110} />
      </div>

      <div>
        <h3 className={sectionHeading}>Hardest tasks</h3>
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
        <h3 className={sectionHeading}>Seasons</h3>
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
                    <button
                      type="button"
                      onClick={() => setNaming(r)}
                      aria-label={r.name ? `Rename season ${r.generation + 1}: ${r.name}` : `Name season ${r.generation + 1}`}
                      title={r.name ? 'Rename' : undefined}
                      className={`ml-1 rounded px-1 hover:bg-stone-700/60 hover:text-stone-50 ${r.name ? 'text-stone-200' : 'text-stone-400 underline decoration-dotted'}`}
                    >
                      {r.name || 'name it'}
                    </button>
                    {r.current ? <span className="ml-1 text-emerald-400">(now)</span> : <span className="ml-1 text-stone-400">{shortDate(r.archivedAt!)}</span>}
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
        <p className="mt-1 text-xs text-stone-400">History covers every season: the current one, the Grove and older seasons.</p>
        {naming && (
          <SeasonNameDialog
            generation={naming.generation}
            goal={naming.current ? goal : { name: naming.name, endDay: null }}
            past={!naming.current}
            onSave={(next) => {
              const store = useTreeGrowthStore.getState()
              if (naming.current) store.setSeasonGoal(next)
              else store.renameSeason({ generation: naming.generation, archivedAt: naming.archivedAt ?? 0 }, next.name)
            }}
            onClose={() => setNaming(null)}
          />
        )}
      </div>
    </section>
  )
}
