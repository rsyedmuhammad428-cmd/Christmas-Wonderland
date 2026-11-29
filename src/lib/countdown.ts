/**
 * Countdown maths. Pure and drift-safe: every tick recomputes from Date.now(),
 * nothing accumulates. Target is 25 Dec 2026 00:00 in the VISITOR'S local
 * timezone (new Date(y, m, d) is local time) — Christmas morning arrives when
 * it arrives where you are. Documented in ARCHITECTURE.md §9.
 */
export const CHRISTMAS_2026 = (): Date => new Date(2026, 11, 25, 0, 0, 0, 0)

export interface CountdownParts {
  done: boolean
  days: number
  hours: number
  minutes: number
  seconds: number
  totalMs: number
}

export function getCountdown(nowMs: number, target: Date): CountdownParts {
  const diff = target.getTime() - nowMs
  if (diff <= 0) return { done: true, days: 0, hours: 0, minutes: 0, seconds: 0, totalMs: 0 }
  const totalSeconds = Math.floor(diff / 1000)
  return {
    done: false,
    days: Math.floor(totalSeconds / 86400),
    hours: Math.floor((totalSeconds % 86400) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
    totalMs: diff,
  }
}

export const pad2 = (n: number): string => String(n).padStart(2, '0')
