import { describe, it, expect, beforeEach } from 'vitest'
import { LIGHT_KEY, lightSignFor, readFlag, readLightDir } from './flags'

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

describe('readLightDir', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('defaults to left and ignores corrupt values', () => {
    expect(readLightDir()).toBe('left')
    localStorage.setItem(LIGHT_KEY, 'up')
    expect(readLightDir()).toBe('left')
  })

  it('reads right and maps to the specular sign', () => {
    localStorage.setItem(LIGHT_KEY, 'right')
    expect(readLightDir()).toBe('right')
    expect(lightSignFor('right')).toBe(1)
    expect(lightSignFor('left')).toBe(-1)
  })
})

describe('readLayerSolo', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('defaults to all and rejects unknown values', async () => {
    const { readLayerSolo } = await import('./flags')
    expect(readLayerSolo()).toBe('all')
    localStorage.setItem('task-tree-layer-solo', 'xray')
    expect(readLayerSolo()).toBe('all')
    localStorage.setItem('task-tree-layer-solo', 'vines')
    expect(readLayerSolo()).toBe('vines')
    localStorage.setItem('task-tree-layer-solo', 'strands')
    expect(readLayerSolo()).toBe('strands')
    localStorage.setItem('task-tree-layer-solo', 'adornments')
    expect(readLayerSolo()).toBe('adornments')
  })

  it('cycles through every layer in one shared order', async () => {
    const { LAYER_SOLO_ORDER, readLayerSolo } = await import('./flags')
    expect(LAYER_SOLO_ORDER).toEqual(['all', 'blobs', 'back', 'front', 'vines', 'strands', 'adornments', 'fruits'])
    for (const solo of LAYER_SOLO_ORDER) {
      localStorage.setItem('task-tree-layer-solo', solo)
      expect(readLayerSolo()).toBe(solo)
    }
  })
})

describe('render dev knobs', () => {
  it('default on, honor the off flag', async () => {
    const { readWindFlag, readBranchMeshFlag, readParticlesFlag } = await import('./flags')
    for (const read of [readWindFlag, readBranchMeshFlag, readParticlesFlag]) {
      expect(read({ getItem: () => null })).toBe(true)
      expect(read({ getItem: () => 'off' })).toBe(false)
    }
  })

  it('applyRenderPrefs hands stored switches to the engine', async () => {
    const { applyRenderPrefs } = await import('./flags')
    const { getRenderOptions, resetRenderOptions } = await import('../engine/render/options')
    localStorage.setItem('task-tree-wind', 'off')
    localStorage.setItem('task-tree-light', 'right')
    localStorage.setItem('task-tree-layer-solo', 'vines')
    try {
      applyRenderPrefs()
      expect(getRenderOptions()).toMatchObject({ wind: false, lightSign: 1, layerSolo: 'vines', particles: true })
    } finally {
      localStorage.clear()
      resetRenderOptions()
    }
  })
})
