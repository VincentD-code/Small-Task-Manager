import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { StatsPanel } from './StatsPanel'
import { useFruitStore } from '../../state/fruitStore'
import { useTreeGrowthStore } from '../../state/treeGrowthStore'

const NOW = new Date(2026, 11, 6, 12).getTime()
const at = (daysAgo: number) => new Date(NOW - daysAgo * 86_400_000).toISOString()

describe('StatsPanel', () => {
  beforeEach(() => {
    localStorage.clear()
    useFruitStore.setState({ fruits: [] })
    useTreeGrowthStore.setState({ tree: null, archive: [], generation: 0, unlockedSpecies: ['grove'] })
  })

  it('shows an empty state before any fruit', () => {
    render(<StatsPanel now={NOW} />)
    expect(screen.getByText(/Complete a task to start your statistics/)).toBeInTheDocument()
  })

  it('summarizes current and archived seasons', () => {
    useFruitStore.setState({
      fruits: [
        { id: 'a', taskId: 't1', taskName: 'Tax forms', difficulty: 9, completedAt: at(0) },
        { id: 'b', taskId: 't2', taskName: 'Walk', difficulty: 2, completedAt: at(1) },
      ],
    })
    useTreeGrowthStore.setState({
      generation: 1,
      archive: [
        {
          seed: 1, generation: 0, species: 'maple', finalGrowthStage: 10, archivedAt: NOW - 30 * 86_400_000, finalPoints: 100, carry: 0, scene: 'meadow',
          fruits: [{ id: 'c', taskId: 't3', taskName: 'Move house', difficulty: 10, completedAt: at(40) }],
        },
      ],
    })
    render(<StatsPanel now={NOW} />)
    expect(screen.getByText('Fruits rooted').previousSibling).toHaveTextContent('3')
    expect(screen.getByText('Growth points').previousSibling).toHaveTextContent('21')
    expect(screen.getByText('World Trees').previousSibling).toHaveTextContent('1')
    const hardest = screen.getByRole('heading', { name: 'Hardest tasks' }).nextElementSibling!
    expect(hardest.textContent).toMatch(/^Move house.*Tax forms.*Walk/)
    expect(screen.getByText('Maple')).toBeInTheDocument()
    // Every bar value is reachable without hover (table view).
    fireEvent.click(screen.getAllByText('Show as table')[1])
    expect(screen.getAllByRole('table', { name: /Fruits by difficulty/ })).toHaveLength(1)
  })

  it('bars expose a hover/focus tooltip', () => {
    useFruitStore.setState({ fruits: [{ id: 'a', taskId: 't1', taskName: 'X', difficulty: 4, completedAt: at(0) }] })
    render(<StatsPanel now={NOW} />)
    const bar = screen.getByLabelText(/^D4 Leaf: 1 fruits/)
    fireEvent.focus(bar)
    expect(screen.getByRole('tooltip')).toHaveTextContent('1 fruits')
  })
})
