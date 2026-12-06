import { describe, expect, it, beforeEach } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { SpeciesPanel } from './SpeciesPanel'
import { useTreeGrowthStore } from '../../store/treeGrowthStore'
import { useFruitStore } from '../../store/fruitStore'

describe('SpeciesPanel', () => {
  beforeEach(() => {
    localStorage.clear()
    useFruitStore.setState({ fruits: [] })
    useTreeGrowthStore.setState({ tree: null, archive: [], generation: 0, unlockedSpecies: ['grove'] })
  })

  it('offers only unlocked species and shows locked milestones', () => {
    render(<SpeciesPanel nextSpecies="grove" onNextSpeciesChange={() => {}} />)
    const select = screen.getByLabelText('Species to plant next season') as HTMLSelectElement
    expect([...select.options].map((o) => o.value)).toEqual(['grove'])
    fireEvent.click(screen.getByRole('button', { name: /Species 1\/10/ }))
    expect(screen.getByText('Archive your first season')).toBeInTheDocument()
    expect(screen.getByText('🔒 Maple')).toBeInTheDocument()
  })

  it('records and announces a newly met milestone', () => {
    render(<SpeciesPanel nextSpecies="grove" onNextSpeciesChange={() => {}} />)
    act(() => {
      useTreeGrowthStore.setState({ generation: 1 })
    })
    expect(useTreeGrowthStore.getState().unlockedSpecies).toContain('maple')
    expect(screen.getByRole('status')).toHaveTextContent('New species unlocked: Maple')
    const select = screen.getByLabelText('Species to plant next season') as HTMLSelectElement
    expect([...select.options].map((o) => o.value)).toEqual(['grove', 'maple'])
  })
})
