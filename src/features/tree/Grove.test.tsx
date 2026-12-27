import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { useTreeGrowthStore, type ArchivedTree } from '../../state/treeGrowthStore'
import { TreeDisplay } from './TreeDisplay'

const season = (generation: number): ArchivedTree => ({
  seed: generation + 1, generation, species: 'grove', fruits: [], finalPoints: 4, carry: 0, finalGrowthStage: 2, archivedAt: generation, scene: 'meadow', goal: null,
})

beforeEach(() => localStorage.clear())

describe('the Grove', () => {
  it('shows older seasons in batches, only those that still have a tree', () => {
    const { seed: _seed, finalPoints: _points, carry: _carry, scene: _scene, ...treeless } = season(0)
    const newestFirst = Array.from({ length: 27 }, (_, i) => season(27 - i))
    useTreeGrowthStore.setState({ archive: newestFirst.slice(0, 12), pastSeasons: [...newestFirst.slice(12), treeless], generation: 28 })
    render(<TreeDisplay />)
    const shown = () => screen.getAllByRole('button', { name: /^Open .* full size$/ }).length
    expect(shown()).toBe(12)
    fireEvent.click(screen.getByRole('button', { name: 'Show 12 older' }))
    expect(shown()).toBe(24)
    fireEvent.click(screen.getByRole('button', { name: 'Show 3 older' }))
    expect(shown()).toBe(27)
    expect(screen.queryByRole('button', { name: /^Show \d+ older$/ })).toBeNull()
  })
})
