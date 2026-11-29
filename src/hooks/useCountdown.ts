import { useEffect, useState } from 'react'
import { getCountdown, type CountdownParts } from '../lib/countdown'

/**
 * Re-derives the countdown from Date.now() on every tick (no accumulated drift).
 * Ticks are aligned to the next wall-clock second so the display flips on time.
 */
export function useCountdown(target: Date): CountdownParts {
  const [parts, setParts] = useState(() => getCountdown(Date.now(), target))
  useEffect(() => {
    let id = 0
    const loop = () => {
      const now = Date.now()
      const next = getCountdown(now, target)
      setParts(next)
      if (next.done) return
      id = window.setTimeout(loop, 1000 - (now % 1000) + 5)
    }
    loop()
    // Catch up immediately after the tab returns from the background.
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        clearTimeout(id)
        loop()
      }
    }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      clearTimeout(id)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [target])
  return parts
}
