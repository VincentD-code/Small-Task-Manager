import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'

let reduced = true
vi.mock('../../platform/motion', () => ({ prefersReducedMotion: () => reduced }))

import { TimelapsePlayer } from './TimelapsePlayer'

const fruits = [
  { id: 'b', taskId: 'b', taskName: 'Groceries', difficulty: 4 as const, completedAt: '2026-12-03T10:00:00Z' },
  { id: 'a', taskId: 'a', taskName: 'Laundry', difficulty: 2 as const, completedAt: '2026-12-01T10:00:00Z' },
]
const props = { species: 'grove', seed: 99, finalPoints: 9, fruits, taskwood: false, lightSign: 1 as const, scene: 'meadow', phase: 'day' as const }

afterEach(() => {
  vi.useRealTimers()
  reduced = true
})

describe('TimelapsePlayer', () => {
  it('waits under reduced motion; the step buttons and slider move through the season', () => {
    render(<TimelapsePlayer {...props} />)
    expect(screen.getByText('Seed · 0 of 2 fruits · stage 0')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Next frame' }))
    expect(screen.getByText(/1 of 2 fruits/)).toBeInTheDocument()
    fireEvent.change(screen.getByRole('slider', { name: 'Time-lapse position' }), { target: { value: '2' } })
    expect(screen.getByText(/2 of 2 fruits · stage 3/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Replay' })).toBeInTheDocument()
  })

  it('plays by itself otherwise and stops on the last frame', () => {
    reduced = false
    vi.useFakeTimers()
    render(<TimelapsePlayer {...props} />)
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument()
    act(() => {
      vi.advanceTimersByTime(5000)
    })
    expect(screen.getByText(/2 of 2 fruits · stage 3/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Replay' })).toBeInTheDocument()
  })
})
