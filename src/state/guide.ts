/** The guide: Help, the tour and importing with an AI, opened from anywhere. */
import { create } from 'zustand'
import { emit } from '../platform/events'
import { safeStorage } from '../platform/storage'

const SEEN_KEY = 'task-tree-guide'

export const useGuide = create<{ open: 'help' | 'tour' | 'import' | null; seen: boolean }>()(() => ({ open: null, seen: safeStorage.get(SEEN_KEY) === 'seen' }))

function open(what: 'help' | 'tour' | 'import'): void {
  safeStorage.set(SEEN_KEY, 'seen')
  useGuide.setState({ open: what, seen: true })
}

export const openHelp = (): void => open('help')

/** Import with an AI. */
export const openAiImport = (): void => open('import')

export function startTour(): void {
  emit('show-tab', { tab: 'tasks' })
  open('tour')
}

export const closeGuide = (): void => useGuide.setState({ open: null })
