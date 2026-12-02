import type { QualityTier } from './tiers'

/**
 * Caps the startup tier from the GPU's renderer string.
 *
 * Measured reason (Phase 3): on an integrated GPU (Intel HD 520), the high tier at DPR 1.5 with
 * shadows and the post-processing composer stalled for multiple seconds whenever the adaptive system
 * had to resize its render targets. Starting such GPUs at medium avoids that path entirely.
 * Unknown strings are left alone (the runtime ladder still adapts).
 */
const SOFTWARE = /swiftshader|llvmpipe|softpipe|basic render driver|microsoft basic/i
const INTEGRATED = /intel|(?:^|\W)hd graphics|uhd|iris|radeon\(tm\) graphics|radeon graphics|vega \d+ graphics|mali|adreno|powervr|apple gpu|videocore/i

/**
 * Software WebGL (SwiftShader, llvmpipe, Microsoft Basic Render): no GPU acceleration, so every frame of
 * the 3D scene runs on the CPU. Measured (Phase 6): Lighthouse's headless Chrome renders this way and
 * logged 18 s of main-thread blocking on load. The static poster is the better page there, so App.tsx
 * treats it like "no WebGL" (unless `?quality=` forces the 3D on).
 */
export const isSoftwareRenderer = (renderer: string) => SOFTWARE.test(renderer)

export function capTierForGpu(tier: QualityTier, renderer: string): QualityTier {
  if (!renderer) return tier
  if (SOFTWARE.test(renderer)) return 'low'
  // Chrome on Apple silicon reports "Apple M1/M2…" (not matched). Safari masks every Apple device as
  // "Apple GPU", which is matched: phones and Macs alike start at medium there, a deliberate safe default.
  if (INTEGRATED.test(renderer) && tier === 'high') return 'medium'
  return tier
}
