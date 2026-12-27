import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { STORE_SCHEMA_VERSION, isReadOnly, resetReadOnly, subscribeReadOnly } from './persist'
import { useAchievementStore } from './achievementStore'
import { useFruitStore } from './fruitStore'
import { useTaskStore } from './taskStore'
import { useTreeGrowthStore } from './treeGrowthStore'

const save = (key: string, state: unknown, version = STORE_SCHEMA_VERSION) => localStorage.setItem(key, JSON.stringify({ state, version }))

beforeEach(() => {
  resetReadOnly()
  localStorage.clear()
})
afterEach(() => resetReadOnly())

describe('loading a save of the current version', () => {
  it('repairs damaged entries in every store instead of crashing', async () => {
    save('task-store', { tasks: [null, 'junk', { id: '1' }] })
    save('fruit-store', { fruits: [null, { id: 'f', taskId: 't', difficulty: 99 }] })
    save('tree-growth-store', { tree: 5, archive: [null], pastSeasons: 'x' })
    save('achievement-store', { unlocked: { nope: 1 } })
    for (const s of [useTaskStore, useFruitStore, useTreeGrowthStore, useAchievementStore]) await s.persist.rehydrate()
    expect(useTaskStore.getState().tasks).toMatchObject([{ id: '1', name: 'Untitled', subtasks: [] }])
    expect(() => useTaskStore.getState().checkRepeatingTasks()).not.toThrow()
    expect(useFruitStore.getState().fruits).toMatchObject([{ id: 'f', difficulty: 10 }])
    expect(useTreeGrowthStore.getState()).toMatchObject({ tree: null, archive: [], pastSeasons: [], unlockedSpecies: ['grove'] })
    expect(useAchievementStore.getState().unlocked).toEqual({})
  })
})

describe('data from a newer app version', () => {
  it('is never overwritten: the stores stop saving and say so', async () => {
    save('task-store', { tasks: [{ id: '1', name: 'keep me' }] }, STORE_SCHEMA_VERSION + 1)
    const before = localStorage.getItem('task-store')
    const told = vi.fn()
    const off = subscribeReadOnly(told)
    await useTaskStore.persist.rehydrate()
    off()
    expect(isReadOnly()).toBe(true)
    expect(told).toHaveBeenCalled()
    useTaskStore.setState({ tasks: [] })
    useFruitStore.getState().clear()
    expect(localStorage.getItem('task-store')).toBe(before)
    expect(localStorage.getItem('fruit-store')).toBeNull()
  })
})
