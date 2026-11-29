export type QualityTier = 'low' | 'medium' | 'high'

export interface TierConfig {
  dpr: [number, number]
  /** MSAA. Costly on integrated GPUs at full resolution; see the Phase 2 fps table. */
  antialias: boolean
  snowCount: number
  postprocessing: boolean
  shadows: boolean
  sparkles: number
}

/** Budgets from §8. Phase 3 wires these to drei <PerformanceMonitor>. */
export const TIERS: Record<QualityTier, TierConfig> = {
  low: { dpr: [1, 1], antialias: false, snowCount: 1500, postprocessing: false, shadows: false, sparkles: 60 },
  medium: { dpr: [1, 1.25], antialias: true, snowCount: 4000, postprocessing: true, shadows: false, sparkles: 160 },
  high: { dpr: [1, 1.5], antialias: true, snowCount: 8000, postprocessing: true, shadows: true, sparkles: 320 },
}

export function initialTier(): QualityTier {
  if (typeof navigator === 'undefined') return 'medium'
  // Manual override for testing and for people who want to force a tier: ?quality=low|medium|high
  const forced = new URLSearchParams(location.search).get('quality')
  if (forced === 'low' || forced === 'medium' || forced === 'high') return forced
  const coarse = window.matchMedia?.('(pointer: coarse)').matches
  const cores = navigator.hardwareConcurrency ?? 4
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8
  if (coarse || cores <= 4 || mem < 4) return coarse && cores <= 4 ? 'low' : 'medium'
  return 'high'
}
