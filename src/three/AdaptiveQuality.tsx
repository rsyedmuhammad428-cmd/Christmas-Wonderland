import { useEffect, useMemo, useRef, useState } from 'react'
import { PerformanceMonitor } from '@react-three/drei'
import { useWonderStore } from '../store/useWonderStore'
import { adaptiveBounds, buildLadder } from '../quality/adaptive'

const DECLINE_COOLDOWN = 5_000 // let a change settle before judging it
const INCLINE_AFTER_DECLINE = 20_000 // only climb back after sustained headroom
const INCLINE_COOLDOWN = 8_000
const FAILED_CEILING_FOR = 120_000 // a level that failed right after an incline is off-limits for 2 min

/**
 * Runtime quality adaptation (§8).
 *
 * drei's PerformanceMonitor samples fps (8 × 250 ms windows) and reports incline/decline;
 * this component decides what to do with the reports. Its own flip-flop counter is not used,
 * because it also counts reports we deliberately ignore (e.g. "incline" while already at the top),
 * which locked the level after ~20 s in testing.
 *
 * Adapts at runtime (no remount, no shader recompile): render DPR, snow count, sparkles, fireflies.
 * Fixed at startup by baseQuality: geometry counts, shadow maps, bloom and anti-aliasing.
 */
export function AdaptiveQuality() {
  const base = useWonderStore((s) => s.baseQuality)
  const ready = useWonderStore((s) => s.sceneReady)
  const ladder = useMemo(() => buildLadder(base, window.devicePixelRatio || 1), [base])
  const state = useRef({ index: 0, lastChange: 0, lastDecline: -Infinity, lastIncline: -Infinity, ceiling: 0, ceilingUntil: 0 })
  const [armed, setArmed] = useState(false)

  const apply = (i: number, reason: string) => {
    const s = state.current
    s.index = Math.max(0, Math.min(ladder.length - 1, i))
    s.lastChange = performance.now()
    const level = ladder[s.index]
    const st = useWonderStore.getState()
    st.setQuality(level.tier)
    st.setRenderDpr(level.dpr)
    st.logQuality(`${reason} → ${level.tier} @ ${level.dpr}x`)
  }

  useEffect(() => {
    apply(0, 'start')
  }, [ladder])

  useEffect(() => {
    if (!ready) return
    // 4 s: the reveal, first composer frames and the intro dolly are warm-up, not steady state.
    const t = setTimeout(() => setArmed(true), 4000)
    return () => clearTimeout(t)
  }, [ready])

  // ?adaptive=0 freezes the level (for clean A/B measurements).
  if (!armed || new URLSearchParams(location.search).get('adaptive') === '0') return null

  const onDecline = (fps: number) => {
    const s = state.current
    const now = performance.now()
    if (s.index >= ladder.length - 1 || now - s.lastChange < DECLINE_COOLDOWN) return
    // Failing soon after climbing means the higher level is too expensive here: cap it for a while.
    if (now - s.lastIncline < INCLINE_AFTER_DECLINE) {
      s.ceiling = s.index + 1
      s.ceilingUntil = now + FAILED_CEILING_FOR
    }
    s.lastDecline = now
    // Far below target: take two rungs at once. Every DPR change reallocates the composer's targets,
    // so fewer, larger steps mean fewer reallocation hitches (measured stalls in Phase 3).
    apply(s.index + (fps < 30 ? 2 : 1), `decline (${Math.round(fps)} fps)`)
  }

  const onIncline = (fps: number) => {
    const s = state.current
    const now = performance.now()
    const ceiling = now < s.ceilingUntil ? s.ceiling : 0
    if (s.index <= ceiling) return
    if (now - s.lastDecline < INCLINE_AFTER_DECLINE || now - s.lastChange < INCLINE_COOLDOWN) return
    s.lastIncline = now
    apply(s.index - 1, `incline (${Math.round(fps)} fps)`)
  }

  return (
    <PerformanceMonitor
      ms={250}
      iterations={8}
      threshold={0.75}
      flipflops={Infinity}
      bounds={adaptiveBounds}
      onDecline={(api) => onDecline(api.fps)}
      onIncline={(api) => onIncline(api.fps)}
    />
  )
}
