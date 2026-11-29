import { useMemo } from 'react'
import { useWonderStore } from '../../store/useWonderStore'

const MAX = 90

/**
 * PLACEHOLDER (Phase 1) for the WebGL snow system that arrives in Phase 3.
 * Kept afterwards as the no-WebGL fallback snow. Pure CSS transforms, no JS per frame.
 */
export function CssSnow() {
  const enabled = useWonderStore((s) => s.snowEnabled)
  const intensity = useWonderStore((s) => s.snowIntensity)
  const reduced = useWonderStore((s) => s.reducedMotion)
  // Once the WebGL scene is up, its GPU snow takes over; this stays as the no-WebGL fallback.
  const webglSnow = useWonderStore((s) => s.sceneReady)

  const flakes = useMemo(() => {
    // Deterministic pseudo-random so layout is stable across renders.
    let seed = 7
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    return Array.from({ length: MAX }, () => {
      const depth = r() // 0 far … 1 near
      return {
        left: r() * 100,
        size: 1.5 + depth * 4.5,
        duration: 22 - depth * 12 + r() * 6,
        delay: -r() * 30,
        drift: (r() - 0.5) * 14,
        opacity: 0.35 + depth * 0.55,
        blur: depth > 0.85 ? 1.2 : 0,
      }
    })
  }, [])

  if (!enabled || webglSnow) return null
  const count = Math.round(MAX * intensity * (reduced ? 0.3 : 1))

  return (
    <div className="css-snow" aria-hidden="true">
      {flakes.slice(0, count).map((f, i) => (
        <i
          key={i}
          style={{
            left: `${f.left}%`,
            width: f.size,
            height: f.size,
            opacity: f.opacity,
            filter: f.blur ? `blur(${f.blur}px)` : undefined,
            animationDuration: `${reduced ? f.duration * 2 : f.duration}s`,
            animationDelay: `${f.delay}s`,
            ['--drift' as string]: `${f.drift}vw`,
          }}
        />
      ))}
    </div>
  )
}
