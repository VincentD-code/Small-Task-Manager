import { afterEach, describe, expect, it, vi } from 'vitest'
import { installEffects } from './effects'
import { emit, on } from '../platform/events'
import { takeSeasonDialog } from '../platform/intents'
import { useToastStore } from '../ui/toast-store'

let off = () => {}
afterEach(() => {
  off()
  useToastStore.setState({ toasts: [], history: [] })
})

const rooted = (reachedWorldTree: boolean) =>
  emit('fruit-rooted', { taskId: 't', taskName: 'Crown', difficulty: 4, growth: 5, fromSteps: 2, worldTree: true, reachedWorldTree, undo: () => {} })

describe('effects: World Tree season prompt', () => {
  it('offers the next season once, opening the Tree tab and its dialog', () => {
    off = installEffects()
    rooted(false)
    expect(useToastStore.getState().toasts.some((t) => t.text.startsWith('World Tree!'))).toBe(false)
    rooted(true)
    const prompt = useToastStore.getState().toasts.find((t) => t.text.startsWith('World Tree!'))
    expect(prompt?.action?.label).toBe('Plant next season')
    const shown = vi.fn()
    const offTab = on('show-tab', shown)
    prompt?.action?.run()
    expect(shown).toHaveBeenCalledWith({ tab: 'tree' })
    expect(takeSeasonDialog()).toBe(true)
    offTab()
  })
})

describe('effects: focus session', () => {
  it('announces the end once, and clears the toast when the task gets done', () => {
    off = installEffects()
    emit('focus-finished', { taskId: 't', taskName: 'Crown', minutes: 25 })
    const shown = () => useToastStore.getState().toasts.filter((t) => t.text.startsWith('Focus complete: 25 min on Crown'))
    expect(shown().map((t) => t.action?.label)).toEqual(['Task done'])
    rooted(false)
    expect(shown()).toEqual([])
  })
})
