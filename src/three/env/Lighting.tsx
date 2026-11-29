import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { renderEnvCube } from '../lib/envCube'
import * as THREE from 'three'
import { LIGHTING_MODES, SKY_PRESETS } from '../../theme/tokens'
import { CHOREOGRAPHY } from '../../lib/choreography'
import { useWonderStore } from '../../store/useWonderStore'
import { MOON_DIR } from './Sky'
import { TREE } from '../lib/procedural'
import { TIERS } from '../../quality/tiers'

/**
 * Four real-time lights total (§8 "limit real-time lights"): hemisphere, moon (directional),
 * warm fill at the tree and the topper's point light. All four live in stage 0 so the light count never changes after
 * materials compile. Everything else is emissive or baked.
 * Colours/intensities ease toward  SKY_PRESETS[sky] × LIGHTING_MODES[section].
 */
export function Lighting() {
  const hemi = useRef<THREE.HemisphereLight>(null)
  const moon = useRef<THREE.DirectionalLight>(null)
  const warm = useRef<THREE.PointLight>(null)
  const topper = useRef<THREE.PointLight>(null)
  const scene = useThree((s) => s.scene)
  const gl = useThree((s) => s.gl)
  const tmp = useMemo(() => new THREE.Color(), [])
  const shadows = useWonderStore((s) => TIERS[s.baseQuality].shadows)
  const fog = useMemo(() => new THREE.FogExp2(SKY_PRESETS.night.fog, SKY_PRESETS.night.fogDensity), [])

  useEffect(() => {
    scene.fog = fog
    return () => {
      scene.fog = null
    }
  }, [scene, fog])

  useFrame((_, delta) => {
    const st = useWonderStore.getState()
    const p = SKY_PRESETS[st.sky]
    const mode = LIGHTING_MODES[CHOREOGRAPHY[st.activeSection].lighting]
    const k = 1 - Math.exp(-2 * Math.min(delta, 0.1))
    if (hemi.current) {
      hemi.current.color.lerp(tmp.set(p.hemiSky), k)
      hemi.current.groundColor.lerp(tmp.set(p.hemiGround), k)
      hemi.current.intensity += (p.hemiIntensity * mode.hemi - hemi.current.intensity) * k
    }
    if (moon.current) {
      moon.current.color.lerp(tmp.set(p.moonColor), k)
      moon.current.intensity += (p.moonIntensity * mode.moon - moon.current.intensity) * k
    }
    if (warm.current) {
      const lightsOn = st.tree.lightsOn ? 1 : 0.35
      warm.current.color.lerp(tmp.set(p.warmColor), k)
      warm.current.intensity += (9 * p.warmIntensity * mode.warm * lightsOn - warm.current.intensity) * k
    }
    if (topper.current) {
      const glow = (st.tree.lightsOn ? 1 : 0.3) * (st.tree.sparkleMode ? 1.5 : 1)
      topper.current.intensity += (4 * glow - topper.current.intensity) * k
    }
    fog.color.lerp(tmp.set(p.fog), k)
    fog.density += (p.fogDensity - fog.density) * k
    gl.toneMappingExposure += (mode.exposure - gl.toneMappingExposure) * k
  })

  const moonPos = useMemo(() => MOON_DIR.clone().multiplyScalar(40).toArray() as [number, number, number], [])
  return (
    <>
      <hemisphereLight ref={hemi} args={[SKY_PRESETS.night.hemiSky, SKY_PRESETS.night.hemiGround, 0.5]} />
      <directionalLight
        ref={moon}
        position={moonPos}
        color={SKY_PRESETS.night.moonColor}
        intensity={1}
        castShadow={shadows}
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0006}
        shadow-normalBias={0.03}
        shadow-camera-left={-5}
        shadow-camera-right={5}
        shadow-camera-top={7}
        shadow-camera-bottom={-3}
        shadow-camera-near={20}
        shadow-camera-far={60}
      />
      {/* Warm fill in front of the tree: the "fairy lights + firelight" glow on the snow and gifts */}
      <pointLight ref={warm} position={[0.6, 1.6, 2.6]} color="#FFDFA3" intensity={9} distance={11} decay={2} />
      {/* Topper glow. Lives here (stage 0) so the scene's light count is final before any material compiles. */}
      <pointLight ref={topper} position={[0, TREE.topperY, 0]} color="#FFDFA3" intensity={4} distance={6} decay={2} />
    </>
  )
}

/**
 * Renders the shared reflection cube once (see lib/envCube.ts for why this replaced drei <Environment>).
 * Sits in stage 0 so the cube exists before any glossy material is built.
 */
export function Reflections() {
  const gl = useThree((s) => s.gl)
  useEffect(() => {
    renderEnvCube(gl)
  }, [gl])
  return null
}
