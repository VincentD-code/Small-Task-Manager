import { describe, it, expect, beforeEach } from 'vitest'
import { readFlag } from './flags'

describe('readFlag', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('reads the current key first', () => {
    localStorage.setItem('task-tree-x', 'on')
    localStorage.setItem('spirit-bonsai-x', 'off')
    expect(readFlag('task-tree-x', 'spirit-bonsai-x')).toBe('on')
  })

  it('falls back to the legacy key and migrates it', () => {
    localStorage.setItem('spirit-bonsai-x', 'off')
    expect(readFlag('task-tree-x', 'spirit-bonsai-x')).toBe('off')
    expect(localStorage.getItem('task-tree-x')).toBe('off')
    expect(localStorage.getItem('spirit-bonsai-x')).toBeNull()
  })

  it('returns null when neither key is set', () => {
    expect(readFlag('task-tree-x', 'spirit-bonsai-x')).toBeNull()
  })

  it('reads current key only for custom storages (no migration)', () => {
    const storage = { getItem: (k: string) => (k === 'spirit-bonsai-x' ? 'off' : null) }
    expect(readFlag('task-tree-x', 'spirit-bonsai-x', storage)).toBe('off')
    expect(localStorage.getItem('task-tree-x')).toBeNull()
  })
})
