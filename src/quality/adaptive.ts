import type { QualityTier } from './tiers'

export interface QualityLevel {
  tier: QualityTier
  dpr: number
}

const ORDER: QualityTier[] = ['low', 'medium', 'high']

/**
 * One ladder that combines tier and pixel ratio, best first. Stepping down first trades
 * resolution (cheapest visual loss on a fill-rate-bound scene), then effects (bloom, snow, sparkles).
 * Capped at the device's base tier and real devicePixelRatio; 0.85 is a last resort.
 */
export function buildLadder(base: QualityTier, deviceDpr: number): QualityLevel[] {
  const all: QualityLevel[] = [
    // 1.5, not 1.75: on a 2x screen 1.75 meant ~200 MB of MSAA buffers on a 1 GB integrated GPU,
    // and reallocating them caused multi-second stalls (measured, Phase 3).
    { tier: 'high', dpr: 1.5 },
    { tier: 'high', dpr: 1.25 },
    { tier: 'medium', dpr: 1.25 },
    { tier: 'medium', dpr: 1 },
    { tier: 'low', dpr: 1 },
    { tier: 'low', dpr: 0.85 },
  ]
  const maxIdx = ORDER.indexOf(base)
  const capped = all
    .filter((l) => ORDER.indexOf(l.tier) <= maxIdx)
    .map((l) => ({ ...l, dpr: Math.min(l.dpr, Math.max(1, deviceDpr)) }))
  // Drop levels that became identical after capping (e.g. on a 1x screen 1.75/1.5/1.25 all collapse to 1).
  return capped.filter((l, i) => i === 0 || l.tier !== capped[i - 1].tier || l.dpr !== capped[i - 1].dpr)
}

/**
 * Decline below ~50 fps, incline only when comfortably at ~58+. Absolute caps keep this sane
 * on 120 Hz screens and on uncapped (headless) browsers, where "refresh rate" is just the peak seen.
 */
export const adaptiveBounds = (refresh: number): [number, number] => [Math.min(50, refresh * 0.8), Math.min(58, refresh * 0.95)]
