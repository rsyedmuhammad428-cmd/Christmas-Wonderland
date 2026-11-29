import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { getShadowTexture, rng } from '../lib/procedural'
import { SKY_PRESETS } from '../../theme/tokens'
import { useWonderStore } from '../../store/useWonderStore'
import type { QualityTier } from '../../quality/tiers'

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** Ground height: flat clearing round the tree, soft drifts, rising hills toward the horizon. */
export function groundHeight(x: number, z: number) {
  const r = Math.hypot(x, z)
  const drift = 0.22 * Math.sin(x * 0.23 + 1.3) * Math.cos(z * 0.19) + 0.12 * Math.sin(x * 0.61 + z * 0.37)
  const hills = smooth(28, 85, r) * (5 + 3.5 * Math.sin(Math.atan2(z, x) * 3 + 0.7) + 2 * Math.cos(x * 0.05))
  return drift * smooth(3.2, 9, r) + hills
}

/* ───────────────── Ground ───────────────── */

export function Ground({ quality }: { quality: QualityTier }) {
  const geo = useMemo(() => {
    const seg = quality === 'low' ? 80 : 128
    const g = new THREE.PlaneGeometry(240, 240, seg, seg)
    g.rotateX(-Math.PI / 2)
    const pos = g.attributes.position
    const colors = new Float32Array(pos.count * 3)
    const hi = new THREE.Color('#F4F6FA')
    const lo = new THREE.Color('#B7C4D6')
    const c = new THREE.Color()
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = pos.getZ(i)
      const y = groundHeight(x, z)
      pos.setY(i, y)
      // Hollows read slightly bluer, crests whiter: cheap ambient occlusion for snow.
      c.copy(lo).lerp(hi, Math.min(1, Math.max(0, 0.55 + y * 1.4)))
      colors.set([c.r, c.g, c.b], i * 3)
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    g.computeVertexNormals()
    return g
  }, [quality])
  useEffect(() => () => geo.dispose(), [geo])

  // Lambert: the ground covers most of the screen, so per-pixel cost matters most here (measured, see Phase 2 report).
  const mat = useRef<THREE.MeshLambertMaterial>(null)
  const tmp = useMemo(() => new THREE.Color(), [])
  useFrame((_, delta) => {
    const p = SKY_PRESETS[useWonderStore.getState().sky]
    mat.current?.color.lerp(tmp.set(p.snowGround), 1 - Math.exp(-2 * Math.min(delta, 0.1)))
  })

  return (
    <group>
      <mesh geometry={geo} receiveShadow>
        <meshLambertMaterial ref={mat} vertexColors color={SKY_PRESETS.night.snowGround} />
      </mesh>
      {/* Snow mound the tree stands in */}
      <mesh position={[0, -0.08, 0]} scale={[2.5, 0.32, 2.5]} receiveShadow>
        <sphereGeometry args={[1, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshLambertMaterial color="#F1F4F9" />
      </mesh>
      {/* Baked contact shadow under the tree and gifts (no real-time shadows, §8) */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.25, 0.6]} renderOrder={1}>
        <planeGeometry args={[6.2, 5.6]} />
        <meshBasicMaterial map={getShadowTexture()} transparent depthWrite={false} opacity={0.6} />
      </mesh>
    </group>
  )
}

/* ───────────────── Pines ───────────────── */

function makePineGeometry() {
  const parts: THREE.BufferGeometry[] = []
  const green = new THREE.Color('#123D2C')
  const dark = new THREE.Color('#0A251B')
  const snow = new THREE.Color('#E9EEF5')
  const tiers = [
    { r: 1.0, h: 1.5, y: 0.9 },
    { r: 0.8, h: 1.3, y: 1.7 },
    { r: 0.58, h: 1.1, y: 2.45 },
    { r: 0.36, h: 0.9, y: 3.1 },
  ]
  const trunk = new THREE.CylinderGeometry(0.08, 0.12, 0.6, 5).translate(0, 0.3, 0)
  const tc = new Float32Array(trunk.attributes.position.count * 3).fill(0.12)
  trunk.setAttribute('color', new THREE.BufferAttribute(tc, 3))
  parts.push(trunk)
  for (const t of tiers) {
    const g = new THREE.ConeGeometry(t.r, t.h, 7, 1).translate(0, t.y, 0)
    const pos = g.attributes.position
    const col = new Float32Array(pos.count * 3)
    const c = new THREE.Color()
    for (let i = 0; i < pos.count; i++) {
      const local = (pos.getY(i) - (t.y - t.h / 2)) / t.h // 0 bottom … 1 apex
      c.copy(dark).lerp(green, local)
      c.lerp(snow, smooth(0.45, 1, local) * 0.7) // snow dusting on the upper slope of each tier
      col.set([c.r, c.g, c.b], i * 3)
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    parts.push(g)
  }
  const merged = mergeGeometries(parts)!
  parts.forEach((p) => p.dispose())
  return merged
}

const PINE_COUNT = { low: 70, medium: 120, high: 170 } as const

export function Pines({ quality }: { quality: QualityTier }) {
  const geo = useMemo(makePineGeometry, [])
  const mesh = useRef<THREE.InstancedMesh>(null)
  const count = PINE_COUNT[quality]

  const matrices = useMemo(() => {
    const r = rng(1999)
    const out: { m: THREE.Matrix4; c: THREE.Color }[] = []
    const q = new THREE.Quaternion()
    let guard = 0
    while (out.length < count && guard++ < count * 40) {
      const a = r() * Math.PI * 2
      const rad = 9 + Math.pow(r(), 0.7) * 58
      const x = Math.cos(a) * rad
      const z = Math.sin(a) * rad
      // Keep the camera corridor open in front of the tree…
      if (z > -4 && z < 26 && Math.abs(x) < 11) continue
      // …and the village clearing behind it free for the cottages (Phase 4).
      if (z < -5 && z > -26 && Math.abs(x) < 13) continue
      const s = 1.1 + r() * 1.5 + rad * 0.012
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * Math.PI * 2)
      const pos = new THREE.Vector3(x, groundHeight(x, z) - 0.15, z)
      out.push({
        m: new THREE.Matrix4().compose(pos, q, new THREE.Vector3(s, s * (0.9 + r() * 0.35), s)),
        c: new THREE.Color().setHSL(0.38 + r() * 0.04, 0.25 + r() * 0.2, 0.75 + r() * 0.25),
      })
    }
    return out
  }, [count])

  useLayoutEffect(() => {
    const m = mesh.current
    if (!m) return
    matrices.forEach((it, i) => {
      m.setMatrixAt(i, it.m)
      m.setColorAt(i, it.c)
    })
    m.count = matrices.length
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
    m.computeBoundingSphere()
  }, [matrices])
  useEffect(() => () => geo.dispose(), [geo])

  return (
    <instancedMesh ref={mesh} args={[geo, undefined, count]}>
      {/* Lambert: cheapest lit material, dozens of these are on screen at once (three skill: mobile-optimization). */}
      <meshLambertMaterial vertexColors flatShading />
    </instancedMesh>
  )
}

/* ───────────────── Mountains ───────────────── */

export function Mountains() {
  const geo = useMemo(() => {
    const r = rng(404)
    const parts: THREE.BufferGeometry[] = []
    const base = new THREE.Color('#15263B')
    const snow = new THREE.Color('#7F92AD')
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + r() * 0.3
      const rad = 125 + r() * 20
      const h = 22 + r() * 26
      const g = new THREE.ConeGeometry(18 + r() * 16, h, 6 + Math.floor(r() * 3), 3)
      const pos = g.attributes.position
      // Roughen the slopes so they read as rock, not cones.
      for (let v = 0; v < pos.count; v++) {
        const y = pos.getY(v)
        if (y < h / 2 - 0.01) {
          pos.setX(v, pos.getX(v) * (0.85 + r() * 0.3))
          pos.setZ(v, pos.getZ(v) * (0.85 + r() * 0.3))
        }
      }
      const col = new Float32Array(pos.count * 3)
      const c = new THREE.Color()
      for (let v = 0; v < pos.count; v++) {
        const t = (pos.getY(v) + h / 2) / h
        c.copy(base).lerp(snow, smooth(0.55, 0.85, t))
        col.set([c.r, c.g, c.b], v * 3)
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3))
      g.translate(Math.cos(a) * rad, h / 2 - 4, Math.sin(a) * rad)
      parts.push(g.toNonIndexed())
      g.dispose()
    }
    const merged = mergeGeometries(parts)!
    parts.forEach((p) => p.dispose())
    merged.computeVertexNormals()
    return merged
  }, [])
  useEffect(() => () => geo.dispose(), [geo])
  return (
    <mesh geometry={geo}>
      {/* Beyond the fog's reach: atmospheric fade is baked into the colours instead. */}
      <meshLambertMaterial vertexColors flatShading fog={false} />
    </mesh>
  )
}
