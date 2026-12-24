import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'

const save = vi.fn(async () => true)
vi.mock('../../platform/tree-picture', () => ({
  saveTreePicture: (...args: unknown[]) => save(...(args as [])),
  screenWallpaperSize: () => ({ width: 2560, height: 1440 }),
}))

import { SavePicture } from './SavePicture'

const tree = { species: 'grove', seed: 3, points: 4, fruits: [] }

describe('SavePicture', () => {
  it('saves a square PNG by default, or the screen wallpaper size', async () => {
    render(<SavePicture tree={tree} caption="Task Tree · Season 1" fileBase="task-tree-season-1" taskwood={false} lightSign={1} phase="day" />)
    fireEvent.click(screen.getByRole('button', { name: 'Save picture' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save PNG' }))
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1))
    expect(save.mock.calls[0]).toMatchObject(['task-tree-season-1-square.png', tree, { width: 1200, height: 1200, caption: 'Task Tree · Season 1' }])

    fireEvent.click(screen.getByRole('button', { name: 'Save picture' }))
    fireEvent.click(screen.getByLabelText(/Wallpaper \(2560 × 1440/))
    fireEvent.click(screen.getByRole('button', { name: 'Save PNG' }))
    await waitFor(() => expect(save).toHaveBeenCalledTimes(2))
    expect(save.mock.calls[1]).toMatchObject(['task-tree-season-1-wallpaper.png', tree, { width: 2560, height: 1440 }])
  })

  it('hides itself when there is no tree yet', () => {
    render(<SavePicture tree={null} caption="" fileBase="x" taskwood={false} lightSign={1} phase="day" />)
    expect(screen.queryByRole('button', { name: 'Save picture' })).toBeNull()
    render(<SavePicture tree={{ ...tree, points: 0 }} caption="" fileBase="x" taskwood={false} lightSign={1} phase="day" />)
    expect(screen.queryByRole('button', { name: 'Save picture' })).toBeNull()
  })
})
