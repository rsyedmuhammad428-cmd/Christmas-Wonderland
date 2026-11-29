import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Sparkles } from '@react-three/drei'
import * as THREE from 'three'
import { getGlowTexture, starShape, TREE } from '../lib/procedural'
import { gold } from '../lib/materials'
import { useWonderStore } from '../../store/useWonderStore'

export const LIGHT_COUNT = { low: 110, medium: 170, high: 230 } as const
export const BAUBLE_COUNT = { low: 60, medium: 84, high: 104 } as const

/** Gold star topper with a soft halo. Brightens in golden-sparkle mode. */
/** The topper's point light lives in env/Lighting (stage 0), so adding the tree never changes the light count and never forces a shader recompile. */
export function Topper() {
  const group = useRef<THREE.Group>(null)
  const mat = useRef<THREE.MeshPhongMaterial>(null)
  const halo = useRef<THREE.Sprite>(null)
  const geo = useMemo(
    () =>
      new THREE.ExtrudeGeometry(starShape(0.4, 0.17), {
        depth: 0.09,
        bevelEnabled: true,
        bevelThickness: 0.035,
        bevelSize: 0.03,
        bevelSegments: 2,
      }).center(),
    [],
  )
  useFrame((state, delta) => {
    const { tree, reducedMotion } = useWonderStore.getState()
    // A gentle sway, not a full spin: a spinning star reads as a thin bar whenever it is edge-on.
    if (group.current) group.current.rotation.y = reducedMotion ? 0 : Math.sin(state.clock.elapsedTime * 0.5) * 0.45
    const glow = (tree.lightsOn ? 1 : 0.35) * (tree.sparkleMode ? 1.6 : 1)
    const pulse = reducedMotion ? 1 : 0.92 + 0.08 * Math.sin(state.clock.elapsedTime * 1.3)
    const k = 1 - Math.exp(-6 * Math.min(delta, 0.1))
    if (mat.current) mat.current.emissiveIntensity += (0.38 * glow * pulse - mat.current.emissiveIntensity) * k
    if (halo.current) {
      const s = 1.9 * glow * pulse
      halo.current.scale.setScalar(halo.current.scale.x + (s - halo.current.scale.x) * k)
    }
  })
  return (
    <group position={[0, TREE.topperY, 0]}>
      <group ref={group}>
        <mesh geometry={geo}>
          <meshPhongMaterial ref={mat} color="#D4AF72" {...gold()} emissive="#E8B860" emissiveIntensity={0.38} />
        </mesh>
      </group>
      <sprite ref={halo} scale={1.9}>
        <spriteMaterial map={getGlowTexture()} color="#FFDFA3" transparent opacity={0.85} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </sprite>
    </group>
  )
}

/** Golden sparkle mode: drei Sparkles drifting around the tree, faded in and out instead of mounted. */
export function GoldenSparkles({ count }: { count: number }) {
  const ref = useRef<THREE.Points>(null)
  const level = useRef(0)
  useFrame((_, delta) => {
    const pts = ref.current
    const attr = pts?.geometry.getAttribute('opacity') as THREE.BufferAttribute | undefined
    if (!pts || !attr) return
    const target = useWonderStore.getState().tree.sparkleMode ? 1 : 0
    if (Math.abs(target - level.current) < 0.002) {
      pts.visible = target === 1
      return
    }
    // drei stores opacity per particle as an attribute, so fade by rewriting it (only while fading).
    level.current += (target - level.current) * (1 - Math.exp(-4 * Math.min(delta, 0.1)))
    for (let i = 0; i < attr.count; i++) attr.setX(i, level.current)
    attr.needsUpdate = true
    pts.visible = level.current > 0.01
  })
  return (
    <Sparkles
      ref={ref}
      count={count}
      scale={[4.6, 5.4, 4.6]}
      position={[0, 2.9, 0]}
      size={4}
      speed={0.35}
      color="#FFDFA3"
      opacity={0}
      noise={0.6}
    />
  )
}
