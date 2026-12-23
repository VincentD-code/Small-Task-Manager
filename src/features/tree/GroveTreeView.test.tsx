import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { GroveTreeView } from './GroveTreeView'
import type { ArchivedTree } from '../../state/treeGrowthStore'

const entry: ArchivedTree = {
  seed: 42,
  generation: 1,
  species: 'grove',
  fruits: [{ id: 'f1', taskId: 't1', taskName: 'Do the laundry', difficulty: 3, completedAt: '2026-11-02T10:00:00Z' }],
  nodes: [
    { id: 0, parentId: null, x: 50, y: 88, thickness: 4, order: 0 },
    { id: 1, parentId: 0, x: 50, y: 60, thickness: 2, order: 1 },
  ],
  finalGrowthStage: 4,
  archivedAt: Date.UTC(2026, 11, 1),
  goal: { name: 'Winter exams', endDay: '2026-12-20' },
}

describe('GroveTreeView (full-size past season)', () => {
  it('shows the season title, species, stage and its fruits', () => {
    render(<GroveTreeView entry={entry} taskwood={false} lightSign={1} onClose={() => {}} />)
    expect(screen.getByRole('dialog', { name: /Winter exams/ })).toBeInTheDocument()
    expect(screen.getByText(/stage 4/)).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /tree at stage 4 with 1 fruits/ })).toBeInTheDocument()
    expect(screen.getByText('Fruits on this tree (1), as a list')).toBeInTheDocument()
  })

  it('closes with the Close button and with Escape', () => {
    const onClose = vi.fn()
    render(<GroveTreeView entry={entry} taskwood={false} lightSign={1} onClose={onClose} />)
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(2)
  })
})
