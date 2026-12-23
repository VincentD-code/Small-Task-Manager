import { beforeEach, describe, expect, it } from 'vitest'
import { sanitizeUnlocks, useAchievementStore } from './achievementStore'

describe('achievement store', () => {
  beforeEach(() => useAchievementStore.setState({ unlocked: {} }))

  it('records monotonically with the first unlock date', () => {
    const s = useAchievementStore.getState()
    expect(s.record(['first-fruit', 'nope', 'first-fruit'], '2026-01-01T00:00:00.000Z')).toEqual(['first-fruit'])
    expect(useAchievementStore.getState().record(['first-fruit', 'radiant'], '2026-02-01T00:00:00.000Z')).toEqual(['radiant'])
    expect(useAchievementStore.getState().unlocked).toEqual({
      'first-fruit': '2026-01-01T00:00:00.000Z',
      radiant: '2026-02-01T00:00:00.000Z',
    })
  })

  it('sanitizes persisted data and refuses newer schemas', () => {
    expect(sanitizeUnlocks({ 'first-fruit': '2026-01-01T00:00:00.000Z', radiant: 'bad', hacked: '2026-01-01T00:00:00.000Z' })).toEqual({
      'first-fruit': '2026-01-01T00:00:00.000Z',
    })
    const migrate = useAchievementStore.persist.getOptions().migrate!
    expect(migrate({ unlocked: { radiant: '2026-01-01T00:00:00.000Z' } }, 4)).toEqual({ unlocked: { radiant: '2026-01-01T00:00:00.000Z' } })
    expect(migrate({ unlocked: { radiant: '2026-01-01T00:00:00.000Z' } }, 999)).toEqual({ unlocked: {} })
  })
})
