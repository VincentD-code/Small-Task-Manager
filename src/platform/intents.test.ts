import { describe, expect, it, vi } from 'vitest'
import { requestSeasonDialog, subscribeIntents, takeSeasonDialog } from './intents'

describe('intents', () => {
  it('the season dialog request is taken once and notifies listeners', () => {
    const l = vi.fn()
    const off = subscribeIntents(l)
    expect(takeSeasonDialog()).toBe(false)
    requestSeasonDialog()
    expect(l).toHaveBeenCalledOnce()
    expect(takeSeasonDialog()).toBe(true)
    expect(takeSeasonDialog()).toBe(false)
    off()
  })
})
