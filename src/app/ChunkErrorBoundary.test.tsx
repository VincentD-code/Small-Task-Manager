import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ChunkErrorBoundary } from './ChunkErrorBoundary'

function Boom(): never {
  throw new TypeError('Failed to fetch dynamically imported module')
}

describe('ChunkErrorBoundary', () => {
  it('contains a failed chunk instead of blanking the app', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    render(
      <div>
        <p>Header still here</p>
        <ChunkErrorBoundary what="the tree view">
          <Boom />
        </ChunkErrorBoundary>
      </div>,
    )
    expect(screen.getByText('Header still here')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t load the tree view')
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument()
    spy.mockRestore()
  })

  it('renders children when nothing fails', () => {
    render(<ChunkErrorBoundary what="x"><p>ok</p></ChunkErrorBoundary>)
    expect(screen.getByText('ok')).toBeInTheDocument()
  })
})
