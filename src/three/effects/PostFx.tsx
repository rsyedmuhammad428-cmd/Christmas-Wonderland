import { useEffect } from 'react'
import { Bloom, EffectComposer, FXAA, ToneMapping } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import * as THREE from 'three'
import { useWonderStore } from '../../store/useWonderStore'
import { TIERS } from '../../quality/tiers'

/** Build stages that only arm an effect, so each effect's shader compile lands in its own task. */
export function ArmBloom() {
  useEffect(() => {
    useWonderStore.getState().setBloomArmed(true)
  }, [])
  return null
}
export function ArmAntialias() {
  useEffect(() => {
    useWonderStore.getState().setAaArmed(true)
  }, [])
  return null
}

/**
 * Post-processing (§8: ≤ 3 effects, tuned conservatively): Bloom, ACES tone mapping, FXAA.
 *
 *  - Mounted in stage 0 on medium/high base tiers. The composer switches the renderer's tone mapping
 *    off and applies its own; programs are keyed on tone mapping, so mounting it after the scene
 *    compiled would recompile every material.
 *  - Bloom only catches genuinely bright pixels (threshold 0.85): bulbs, halos, the topper, the moon,
 *    fireflies. Text legibility verified with the rendered-scene contrast check.
 *  - Anti-aliasing, chosen by measurement on the test GPU at 1920×1080 (Phase 3, interleaved runs):
 *    composer MSAA 4× ≈ 27 fps, 2× ≈ 29–37, SMAA ≈ 33, FXAA ≈ 40, none ≈ 49. So: no MSAA,
 *    FXAA on the medium base tier only (high renders at DPR ≥ 1.25, which already smooths edges).
 *    No MSAA also keeps DPR changes cheap (multisampled HalfFloat targets made reallocation stall).
 *  - HalfFloat buffers are kept (8-bit saved only ~2 fps and risks banding in the dark sky gradient).
 *  - Not adaptive at runtime: Bloom and FXAA are fixed by the base tier. Toggling them mid-session
 *    recreated targets and recompiled shaders, which produced multi-second stalls on the test GPU
 *    (measured, Phase 3). Runtime adaptation uses only the cheap levers (DPR, snow, sparkles, fireflies).
 */
export function PostFx() {
  const base = useWonderStore((s) => s.baseQuality)
  const armed = useWonderStore((s) => s.bloomArmed)
  const aaArmed = useWonderStore((s) => s.aaArmed)
  const bloomOff = new URLSearchParams(location.search).get('bloom') === '0' // A/B testing switch
  const bloom = armed && TIERS[base].postprocessing && !bloomOff
  // High base renders at DPR ≥ 1.25 (usually 1.5), where FXAA's softening isn't worth its cost.
  const fxaa = aaArmed && base === 'medium'
  return (
    <EffectComposer multisampling={0} frameBufferType={THREE.HalfFloatType} enableNormalPass={false}>
      {bloom ? <Bloom mipmapBlur luminanceThreshold={0.85} luminanceSmoothing={0.2} intensity={0.55} radius={0.7} levels={6} /> : <></>}
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      {fxaa ? <FXAA /> : <></>}
    </EffectComposer>
  )
}
