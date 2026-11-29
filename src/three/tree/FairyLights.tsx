import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { getGlowTexture, rng, treeSurfacePoint } from '../lib/procedural'
import { TREE_LIGHT_COLORS } from '../../theme/tokens'
import { useWonderStore } from '../../store/useWonderStore'

/**
 * Fairy lights: instanced bulbs + one additive Points layer for their halos.
 * Twinkle is a slow per-bulb sine (0.5–1.4 Hz, never a hard on/off), and stops entirely under reduced motion.
 * Colours are written into typed arrays per frame: no React state involved.
 */
export function FairyLights({ count }: { count: number }) {
  const bulbs = useRef<THREE.InstancedMesh>(null)
  const halos = useRef<THREE.Points>(null)
  const level = useRef(1) // smoothed lights-on factor

  const { positions, phase, speed } = useMemo(() => {
    const r = rng(77)
    const positions = new Float32Array(count * 3)
    const phase = new Float32Array(count)
    const speed = new Float32Array(count)
    const v = new THREE.Vector3()
    for (let i = 0; i < count; i++) {
      // Two interleaved spirals, denser toward the bottom where the tree is wider.
      const u = (i + 0.5) / count
      const h = 0.03 + (1 - Math.sqrt(1 - u * 0.985)) * 0.93
      const a = (i % 2 ? Math.PI : 0) + h * 4.1 * Math.PI * 2 + (r() - 0.5) * 0.5
      treeSurfacePoint(h, a, 0.94 + r() * 0.08, v)
      positions.set([v.x, v.y, v.z], i * 3)
      phase[i] = r() * Math.PI * 2
      speed[i] = 0.5 + r() * 0.9
    }
    return { positions, phase, speed }
  }, [count])

  const haloGeo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3), 3))
    return g
  }, [positions, count])
  const bulbGeo = useMemo(() => new THREE.SphereGeometry(0.03, 8, 6), [])

  useLayoutEffect(() => {
    const m = bulbs.current
    if (!m) return
    const mat = new THREE.Matrix4()
    for (let i = 0; i < count; i++) {
      mat.makeTranslation(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2])
      m.setMatrixAt(i, mat)
      m.setColorAt(i, new THREE.Color(1, 1, 1))
    }
    m.instanceMatrix.needsUpdate = true
    m.computeBoundingSphere()
  }, [count, positions])

  useLayoutEffect(
    () => () => {
      haloGeo.dispose()
      bulbGeo.dispose()
    },
    [haloGeo, bulbGeo],
  )

  const base = useMemo(() => new THREE.Color(), [])
  const tmp = useMemo(() => new THREE.Color(), [])

  useFrame((state, delta) => {
    const { tree, reducedMotion } = useWonderStore.getState()
    const target = tree.lightsOn ? 1 : 0
    level.current += (target - level.current) * (1 - Math.exp(-6 * Math.min(delta, 0.1)))
    base.set(TREE_LIGHT_COLORS[tree.lighting])
    const t = state.clock.elapsedTime
    const m = bulbs.current
    const haloColors = haloGeo.attributes.color as THREE.BufferAttribute
    if (!m || !m.instanceColor) return
    const boost = tree.sparkleMode ? 1.25 : 1
    for (let i = 0; i < count; i++) {
      const tw = reducedMotion ? 0.85 : 0.62 + 0.38 * Math.sin(t * speed[i] + phase[i])
      const k = level.current * tw * boost
      // Bulbs keep a faint "glass" colour when off so the strand is still visible.
      tmp.copy(base).multiplyScalar(0.18 + k * 1.6)
      m.instanceColor.setXYZ(i, tmp.r, tmp.g, tmp.b)
      tmp.copy(base).multiplyScalar(k * 0.9)
      haloColors.setXYZ(i, tmp.r, tmp.g, tmp.b)
    }
    m.instanceColor.needsUpdate = true
    haloColors.needsUpdate = true
    if (halos.current) halos.current.visible = level.current > 0.01
  })

  return (
    <group>
      <instancedMesh ref={bulbs} args={[bulbGeo, undefined, count]} frustumCulled={false}>
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <points ref={halos} geometry={haloGeo} frustumCulled={false}>
        <pointsMaterial
          map={getGlowTexture()}
          size={0.42}
          sizeAttenuation
          vertexColors
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </points>
    </group>
  )
}
