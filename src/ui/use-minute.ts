import { useEffect, useState } from 'react'

/** The current time, fresh within 15 seconds, for clocks and greetings. */
export function useMinute(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 15_000)
    return () => clearInterval(id)
  }, [])
  return now
}
