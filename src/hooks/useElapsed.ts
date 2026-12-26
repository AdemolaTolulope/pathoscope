import { useEffect, useState } from 'react'

/**
 * Seconds elapsed while a request is in flight. Visible progress keeps a slow
 * live source from looking like a frozen page.
 */
export function useElapsed(active: boolean): number {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    if (!active) {
      setSeconds(0)
      return
    }
    const started = Date.now()
    const id = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000)
    return () => clearInterval(id)
  }, [active])
  return seconds
}
