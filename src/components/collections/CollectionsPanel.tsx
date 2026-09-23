import { useCollectionStore } from '../../store/collectionStore'
import { SPECIES } from '../../lib/species'
import { QI_TYPES } from '../../lib/qi-types'
import { MUTATION_POOL } from '../../engine/mutations'
import type { CollectionCategory } from '../../types'

const CATEGORY_LABELS: Record<CollectionCategory, string> = {
  species: 'Species',
  mutations: 'Mutations',
  flowers: 'Flowers',
  leaves: 'Leaves',
  fruits: 'Fruits',
  relics: 'Relics',
  titles: 'Titles',
  achievements: 'Achievements',
  qi_types: 'Qi Types',
}

const CATEGORY_TOTALS: Record<CollectionCategory, number> = {
  species: SPECIES.length,
  mutations: MUTATION_POOL.length,
  flowers: 0,
  leaves: 0,
  fruits: 0,
  relics: 0,
  titles: 0,
  achievements: 0,
  qi_types: QI_TYPES.length,
}

export function CollectionsPanel() {
  const { entries, isUnlocked } = useCollectionStore()

  const activeCategories: CollectionCategory[] = ['species', 'mutations', 'qi_types']
  const futureCategories: CollectionCategory[] = ['flowers', 'leaves', 'fruits', 'relics', 'titles', 'achievements']

  const totalCount = entries.length
  const maxCount = Object.values(CATEGORY_TOTALS).reduce((a, b) => a + b, 0)

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold text-stone-100">Collections</h2>

      <div className="bg-stone-800/40 border border-stone-700 rounded-lg p-4">
        <div className="flex items-center justify-between">
          <span className="text-sm text-stone-400">Total Progress</span>
          <span className="text-sm text-stone-300">{totalCount} / {maxCount}</span>
        </div>
        <div className="mt-2 w-full bg-stone-700 rounded-full h-2 overflow-hidden" role="progressbar" aria-valuenow={totalCount} aria-valuemin={0} aria-valuemax={maxCount} aria-label="Total collection progress">
          <div
            className="bg-emerald-600 h-full rounded-full transition-all duration-500"
            style={{ width: `${maxCount > 0 ? (totalCount / maxCount) * 100 : 0}%` }}
          />
        </div>
      </div>

      {activeCategories.map((category) => {
        const count = entries.filter((e) => e.category === category).length
        const total = CATEGORY_TOTALS[category]
        return (
          <div key={category} className="bg-stone-800/40 border border-stone-700 rounded-lg p-4 space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-stone-300">{CATEGORY_LABELS[category]}</h3>
              <span className="text-xs text-stone-500">{count} / {total}</span>
            </div>
            <div className="w-full bg-stone-700 rounded-full h-1.5 overflow-hidden" role="progressbar" aria-valuenow={count} aria-valuemin={0} aria-valuemax={total} aria-label={`${CATEGORY_LABELS[category]} collection progress`}>
              <div
                className="bg-sky-600 h-full rounded-full transition-all"
                style={{ width: `${total > 0 ? (count / total) * 100 : 0}%` }}
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {category === 'species' && SPECIES.map((s) => {
                const unlocked = isUnlocked('species', s.id)
                return (
                  <span
                    key={s.id}
                    className={`text-xs px-2 py-0.5 rounded-full transition-colors ${
                      unlocked
                        ? 'bg-emerald-900/40 text-emerald-300 border border-emerald-700/50'
                        : 'bg-stone-800 text-stone-600 border border-stone-700'
                    }`}
                  >
                    {unlocked ? s.name : '???'}
                  </span>
                )
              })}
              {category === 'qi_types' && QI_TYPES.map((q) => {
                const unlocked = isUnlocked('qi_types', q.name)
                return (
                  <span
                    key={q.name}
                    className={`text-xs px-2 py-0.5 rounded-full transition-colors ${
                      unlocked
                        ? 'bg-emerald-900/40 text-emerald-300 border border-emerald-700/50'
                        : 'bg-stone-800 text-stone-600 border border-stone-700'
                    }`}
                  >
                    {unlocked ? q.name : '???'}
                  </span>
                )
              })}
              {category === 'mutations' && MUTATION_POOL.map((m) => {
                const unlocked = isUnlocked('mutations', m.id)
                return (
                  <span
                    key={m.id}
                    className={`text-xs px-2 py-0.5 rounded-full transition-colors ${
                      unlocked
                        ? 'bg-purple-900/40 text-purple-300 border border-purple-700/50'
                        : 'bg-stone-800 text-stone-600 border border-stone-700'
                    }`}
                  >
                    {unlocked ? m.name : '???'}
                  </span>
                )
              })}
            </div>
          </div>
        )
      })}

      <div className="bg-stone-800/20 border border-stone-700/50 rounded-lg p-4">
        <h3 className="text-sm font-semibold text-stone-400 mb-2">Coming Soon</h3>
        <div className="flex flex-wrap gap-2">
          {futureCategories.map((cat) => (
            <span key={cat} className="text-xs text-stone-600 bg-stone-800/40 px-2 py-1 rounded">
              {CATEGORY_LABELS[cat]}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}
