import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { UnlockWatcher } from './UnlockWatcher'
import { useFruitStore } from '../state/fruitStore'
import { useTreeGrowthStore } from '../state/treeGrowthStore'
import { useAchievementStore } from '../state/achievementStore'
import { useTaskStore } from '../state/taskStore'
import { Toaster } from '../ui/Toaster'
import { useToastStore } from '../ui/toast-store'
import { installEffects } from './effects'

function Shell() {
  return (
    <>
      <UnlockWatcher />
      <Toaster />
    </>
  )
}

describe('UnlockWatcher', () => {
  beforeEach(() => {
    localStorage.clear()
    useFruitStore.setState({ fruits: [] })
    useTaskStore.setState({ tasks: [] })
    useAchievementStore.setState({ unlocked: {} })
    useTreeGrowthStore.setState({ tree: null, archive: [], generation: 0, unlockedSpecies: ['grove'], unlockedScenes: ['meadow'], scene: 'meadow' })
    useToastStore.setState({ toasts: [], history: [] })
    uninstall = installEffects()
  })
  let uninstall = () => {}
  afterEach(() => uninstall())

  it('records and announces a first fruit, then nothing repeats', () => {
    render(<Shell />)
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
    render(<Shell />)
    act(() => {
      useTreeGrowthStore.setState({ generation: 1 })
    })
    expect(useTreeGrowthStore.getState().unlockedSpecies).toContain('maple')
    expect(screen.getByRole('status')).toHaveTextContent('New tree species: Maple')
    expect(screen.getByRole('status')).toHaveTextContent('Turn of Seasons')
    expect(useTreeGrowthStore.getState().unlockedScenes).toEqual(['meadow', 'torii'])
    expect(screen.getByRole('status')).toHaveTextContent('New background: Blossom Shrine. Pick it on the Tree tab.')
  })
})
