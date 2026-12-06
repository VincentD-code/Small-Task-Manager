import { beforeEach, describe, expect, it } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { UnlockWatcher } from './UnlockWatcher'
import { useFruitStore } from '../store/fruitStore'
import { useTreeGrowthStore } from '../store/treeGrowthStore'
import { useAchievementStore } from '../store/achievementStore'
import { useTaskStore } from '../store/taskStore'

describe('UnlockWatcher', () => {
  beforeEach(() => {
    localStorage.clear()
    useFruitStore.setState({ fruits: [] })
    useTaskStore.setState({ tasks: [] })
    useAchievementStore.setState({ unlocked: {} })
    useTreeGrowthStore.setState({ tree: null, archive: [], generation: 0, unlockedSpecies: ['grove'] })
  })

  it('records and announces a first fruit, then nothing repeats', () => {
    render(<UnlockWatcher />)
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
    act(() => {
      useFruitStore.getState().addFruit({ taskId: 't', taskName: 'T', difficulty: 4, completedAt: '2026-12-06T10:00:00.000Z' })
    })
    expect(useAchievementStore.getState().unlocked['first-fruit']).toBeTruthy()
    expect(screen.getByRole('status')).toHaveTextContent('Achievement unlocked: First Fruit')
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss notification' }))
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  it('records species milestones app-wide (any tab) and announces them', () => {
    render(<UnlockWatcher />)
    act(() => {
      useTreeGrowthStore.setState({ generation: 1 })
    })
    expect(useTreeGrowthStore.getState().unlockedSpecies).toContain('maple')
    expect(screen.getByRole('status')).toHaveTextContent('New tree species: Maple')
    expect(screen.getByRole('status')).toHaveTextContent('Turn of Seasons')
  })
})
