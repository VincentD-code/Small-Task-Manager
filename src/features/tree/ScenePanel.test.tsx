import { beforeEach, describe, expect, it } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { ScenePanel } from './ScenePanel'
import { useFruitStore } from '../../state/fruitStore'
import { useTreeGrowthStore } from '../../state/treeGrowthStore'

describe('ScenePanel', () => {
  beforeEach(() => {
    localStorage.clear()
    useFruitStore.setState({ fruits: [] })
    useTreeGrowthStore.getState().clear()
  })

  it('lists every background; locked ones show their milestone and cannot be picked', () => {
    render(<ScenePanel phase="day" lightSign={1} />)
    fireEvent.click(screen.getByRole('button', { name: /Backgrounds 1\/18/ }))
    expect(screen.getAllByRole('listitem')).toHaveLength(18)
    const lake = screen.getByRole('button', { name: /Lakeside/ })
    expect(lake).toBeDisabled()
    expect(lake).toHaveTextContent('Root 5 fruits')
    expect(lake).toHaveTextContent('0/5')
  })

  it('applies an unlocked background at once', () => {
    render(<ScenePanel phase="day" lightSign={1} />)
    fireEvent.click(screen.getByRole('button', { name: /Backgrounds/ }))
    act(() => {
      useTreeGrowthStore.getState().unlockScenes(['lakeside'])
    })
    const lake = screen.getByRole('button', { name: /Lakeside/ })
    fireEvent.click(lake)
    expect(useTreeGrowthStore.getState().scene).toBe('lakeside')
    expect(lake).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: /Meadow/ })).toHaveAttribute('aria-pressed', 'false')
  })
})
