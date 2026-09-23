import { describe, it, expect, beforeEach } from 'vitest'
import { useTaskStore, sanitizeTask } from './taskStore'
import { useCultivationStore, sanitizeProgress } from './cultivationStore'
import { useQiStore, sanitizeInventory } from './qiStore'
import { useRebirthStore, sanitizeMutations, getUpgradeCostForLevel } from './rebirthStore'
import { useEventStore, sanitizeEvent } from './eventStore'
import { useEnlightenmentStore } from './enlightenmentStore'
import { sanitizeTree } from './treeGrowthStore'
import { calculateSpiritEssence } from '../engine/cultivation'
import { previewRebirth } from './rebirthTransaction'

function resetStores() {
  localStorage.clear()
  useTaskStore.setState({ tasks: [] })
  useCultivationStore.setState({
    progress: {
      realmRank: 5 as never,
      subLevel: 0,
      dantianQi: 100,
      dantianCapacity: 1000,
      currentCap: 5,
      cycleQi: 200,
    },
  })
  useRebirthStore.setState({
    count: 0,
    spiritEssence: 0,
    currentSpecies: 'oak',
    currentMutations: [],
    statUpgrades: {
      realmCap: 0, qiAbsorption: 0, streakGrace: 0, subRealmGain: 0,
      mutationWeight: 0, insightRate: 0, luck: 0, rebirthEssence: 0, difficultyBonus: 0,
    },
  })
  useEnlightenmentStore.setState({ points: 0, perkLevels: {} })
  useEventStore.setState({ currentEvent: null, lastEventDate: null, resolvedEvents: [], bonusGraceDays: 0 })
}

describe('cultivation guards', () => {
  beforeEach(resetStores)

  it('addQi ignores negative/NaN/Infinity', () => {
    const before = useCultivationStore.getState().progress
    useCultivationStore.getState().addQi(-50)
    useCultivationStore.getState().addQi(NaN)
    useCultivationStore.getState().addQi(Infinity)
    expect(useCultivationStore.getState().progress).toEqual(before)
  })

  it('setCap clamps instead of corrupting', () => {
    const s = useCultivationStore.getState()
    s.setCap(NaN)
    expect(useCultivationStore.getState().progress.currentCap).toBe(5)
    s.setCap(0)
    expect(useCultivationStore.getState().progress.currentCap).toBe(1)
    s.setCap(1e9)
    expect(useCultivationStore.getState().progress.currentCap).toBe(70)
  })
})

describe('qi guards', () => {
  beforeEach(resetStores)

  it('releaseQi rejects unknown types and bad amounts', () => {
    const s = useQiStore.getState()
    s.releaseQi('HackerQi', 5)
    expect('HackerQi' in useQiStore.getState().inventory).toBe(false)
    s.addQiType('Fire')
    s.releaseQi('Fire', -100)
    expect(useQiStore.getState().inventory['Fire']).toBe(1)
    s.releaseQi('Fire', NaN)
    expect(useQiStore.getState().inventory['Fire']).toBe(1)
    s.releaseQi('Fire', 1.5)
    expect(useQiStore.getState().inventory['Fire']).toBe(1)
  })

  it('releaseAll returns the canonical zeroed inventory', () => {
    useQiStore.getState().addQiType('Fire')
    useQiStore.getState().releaseAll()
    const inv = useQiStore.getState().inventory
    expect(Object.values(inv).every((v) => v === 0)).toBe(true)
    expect(Object.keys(inv)).toHaveLength(54)
  })
})

describe('rebirth economy authority', () => {
  beforeEach(resetStores)

  it('spendSpiritEssence rejects negative mints', () => {
    expect(useRebirthStore.getState().spendSpiritEssence(-100)).toBe(false)
    expect(useRebirthStore.getState().spiritEssence).toBe(0)
  })

  it('upgradeStat derives docs pricing in-store', () => {
    useRebirthStore.getState().addSpiritEssence(1000)
    // streakGrace base 50: first level costs 50, second 100
    expect(getUpgradeCostForLevel('streakGrace', 0)).toBe(50)
    expect(useRebirthStore.getState().upgradeStat('streakGrace')).toBe(true)
    expect(useRebirthStore.getState().getStatLevel('streakGrace')).toBe(1)
    expect(useRebirthStore.getState().spiritEssence).toBe(950)
    expect(useRebirthStore.getState().upgradeStat('streakGrace')).toBe(true)
    expect(useRebirthStore.getState().spiritEssence).toBe(850)
  })

  it('upgradeStat refuses when broke or maxed', () => {
    expect(useRebirthStore.getState().upgradeStat('luck')).toBe(false)
    useRebirthStore.setState({
      statUpgrades: {
        realmCap: 0, qiAbsorption: 0, streakGrace: 10, subRealmGain: 0,
        mutationWeight: 0, insightRate: 0, luck: 0, rebirthEssence: 0, difficultyBonus: 0,
      },
    })
    useRebirthStore.getState().addSpiritEssence(1e9)
    expect(useRebirthStore.getState().upgradeStat('streakGrace')).toBe(false)
  })

  it('sanitizeMutations dedupes by id', () => {
    const out = sanitizeMutations([
      { id: 'ember_core', name: 'Ember', tier: 'rare', description: '' },
      { id: 'ember_core', name: 'Ember', tier: 'mythic', description: '' },
    ])
    expect(out).toHaveLength(1)
  })
})

describe('enlightenment atomicity', () => {
  beforeEach(resetStores)

  it('sequential purchases charge cumulative prices', () => {
    useEnlightenmentStore.getState().addPoints(1000)
    const s = useEnlightenmentStore.getState()
    expect(s.purchasePerk('efficient_flow')).toBe(true)
    expect(s.purchasePerk('efficient_flow')).toBe(true)
    expect(s.purchasePerk('efficient_flow')).toBe(true)
    expect(useEnlightenmentStore.getState().perkLevels['efficient_flow']).toBe(3)
    // 15 + 30 + 45
    expect(useEnlightenmentStore.getState().points).toBe(910)
    expect(useEnlightenmentStore.getState().purchasePerk('efficient_flow')).toBe(false)
  })
})

describe('event idempotency', () => {
  beforeEach(resetStores)

  it('resolveEvent appends once', () => {
    useEventStore.setState({
      currentEvent: {
        id: 'qi_rich', name: 'Q', description: 'D',
        effect: 'qi_grant:500', triggeredAt: new Date().toISOString(), resolved: false,
      },
    })
    useEventStore.getState().resolveEvent()
    useEventStore.getState().resolveEvent()
    expect(useEventStore.getState().resolvedEvents).toEqual(['qi_rich'])
  })

  it('bonus grace accrues and burns one per use', () => {
    const s = useEventStore.getState()
    s.addBonusGrace(-2)
    expect(useEventStore.getState().bonusGraceDays).toBe(0)
    s.addBonusGrace(2)
    expect(useEventStore.getState().consumeBonusGrace()).toBe(true)
    expect(useEventStore.getState().consumeBonusGrace()).toBe(true)
    expect(useEventStore.getState().consumeBonusGrace()).toBe(false)
  })
})

describe('task streak integrity', () => {
  beforeEach(resetStores)

  function addSimpleTask() {
    useTaskStore.getState().addTask({
      name: 'T', description: '', category: '', difficulty: 1,
      estimatedTime: 30, dueDate: null, reminder: null,
      repeatType: 'none', repeatInterval: 0, subtasks: [],
    })
    return useTaskStore.getState().tasks[0].id
  }

  it('complete/uncomplete/recomplete does not inflate the streak', () => {
    const id = addSimpleTask()
    const s = useTaskStore.getState()
    s.toggleTask(id)
    expect(useTaskStore.getState().tasks[0].streakCount).toBe(1)
    s.toggleTask(id)
    s.toggleTask(id)
    expect(useTaskStore.getState().tasks[0].streakCount).toBe(1)
  })

  it('updateTask cannot forge completion state', () => {
    const id = addSimpleTask()
    useTaskStore.getState().updateTask(id, {
      isCompleted: true,
      streakCount: 99,
      completedAt: new Date().toISOString(),
    } as never)
    const t = useTaskStore.getState().tasks[0]
    expect(t.isCompleted).toBe(false)
    expect(t.streakCount).toBe(0)
  })

  it('updateTask still allows cosmetic edits', () => {
    const id = addSimpleTask()
    useTaskStore.getState().updateTask(id, { name: 'Renamed', difficulty: 99 as never })
    const t = useTaskStore.getState().tasks[0]
    expect(t.name).toBe('Renamed')
    expect(t.difficulty).toBe(10)
  })
})

describe('preview parity', () => {
  beforeEach(resetStores)

  it('previewed essence equals credited essence math', () => {
    const preview = previewRebirth()
    expect(preview.atCap).toBe(true)
    const expected = calculateSpiritEssence(5, 0 + 1, 0)
    expect(preview.essenceGain).toBe(expected)
  })
})

describe('migrate clamps', () => {
  it('sanitizeProgress clamps a tampered cap', () => {
    const p = sanitizeProgress({ currentCap: 1e9, dantianCapacity: 1e15, subLevel: 999, realmRank: 5, dantianQi: 10, cycleQi: 10 })
    expect(p.currentCap).toBe(70)
    expect(p.dantianCapacity).toBeLessThanOrEqual(100_000_000)
    expect(p.subLevel).toBeLessThanOrEqual(9)
  })

  it('sanitizeInventory caps absurd counts', () => {
    const inv = sanitizeInventory({ Fire: 1e12, Water: 3 })
    expect(inv['Fire']).toBe(100000)
    expect(inv['Water']).toBe(3)
  })

  it('sanitizeTask repairs instead of dropping', () => {
    const t = sanitizeTask({ name: 'Keep me' })
    expect(t.id).toBeTruthy()
    expect(t.name).toBe('Keep me')
  })

  it('sanitizeTree recomputes a stuck grown flag', () => {
    const tree = sanitizeTree({
      species: 'oak', seed: 1, rngCursor: 0, growthStage: 0, maxGrowthStage: 10,
      isFullyGrown: true,
      nodes: [
        { id: 0, parentId: null, x: 50, y: 88, area: 1, thickness: 1, isTip: true },
        { id: 1, parentId: 0, x: 50, y: 80, area: 1, thickness: 1, isTip: true },
      ],
      points: [{ x: 50, y: 30, alive: true, type: 'crown' }],
    })
    expect(tree?.isFullyGrown).toBe(false)
  })

  it('sanitizeEvent rejects unknown effect types', () => {
    expect(sanitizeEvent({ id: 'x', effect: 'hack:999' })).toBeNull()
  })
})
