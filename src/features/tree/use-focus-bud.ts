import { useEffect, useMemo, useState } from 'react'
import { budShare, focusProgress } from '../../domain/focus-session'
import type { PixelBud } from '../../engine/pixel/fruits'
import { useFocusSession } from '../../state/focus-session'
import { useTaskStore } from '../../state/taskStore'

const STEP_MS = 5000

/** The focus session's bud for the live tree, a little larger every few seconds. */
export function useFocusBud(): PixelBud | null {
  const session = useFocusSession()
  const task = useTaskStore((s) => (session ? s.tasks.find((t) => t.id === session.taskId) : undefined))
  const [now, setNow] = useState(Date.now)
  const running = !!session && !session.finished && !!task?.timerStartedAt
  useEffect(() => {
    setNow(Date.now())
    if (!running) return
    const id = setInterval(() => setNow(Date.now()), STEP_MS)
    return () => clearInterval(id)
  }, [running])
  return useMemo(
    () => (session && task && !task.isCompleted ? { id: session.budId, difficulty: task.difficulty, share: budShare(session, focusProgress(session, task, now)) } : null),
    [session, task, now],
  )
}
