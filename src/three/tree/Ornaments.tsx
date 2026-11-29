import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { ornamentGeometries } from './ornamentGeometry'
import { glass, gold, satin } from '../lib/materials'
import { rng, treeSurfacePoint } from '../lib/procedural'
import { ORNAMENT_COLORS } from '../../theme/tokens'
import { MAX_ORNAMENTS, useWonderStore, type OrnamentKind } from '../../store/useWonderStore'

const UP = new THREE.Vector3(0, 1, 0)

interface Placed {
  pos: THREE.Vector3
  scale: number
  color: THREE.Color
  yaw: number
}

/** Outward-facing rotation for an ornament at angle `a` (stars/bows face away from the trunk). */
function facing(a: number, out = new THREE.Quaternion()) {
  return out.setFromAxisAngle(UP, a)
}

/* ───────────────────────── Default decorations ───────────────────────── */

function buildDecor(count: number) {
  const r = rng(1225)
  const palette = [
    { c: ORNAMENT_COLORS.red, w: 0.36 },
    { c: ORNAMENT_COLORS.gold, w: 0.38 },
    { c: ORNAMENT_COLORS.emerald, w: 0.14 },
    { c: ORNAMENT_COLORS.snow, w: 0.12 },
  ]
  const pick = () => {
    let x = r()
    for (const p of palette) if ((x -= p.w) <= 0) return p.c
    return palette[0].c
  }
  const baubles: Placed[] = []
  for (let k = 0; k < count; k++) {
    const u = (k + 0.5) / count
    const h = 0.03 + (1 - Math.sqrt(1 - u * 0.99)) * 0.9
    const a = k * 2.39996 + (r() - 0.5) * 0.4
    const pos = treeSurfacePoint(h, a, 0.95 + r() * 0.05)
    baubles.push({ pos, scale: (0.07 + r() * 0.06) * (1 - h * 0.35), color: new THREE.Color(pick()), yaw: a })
  }
  const bells: Placed[] = []
  for (let k = 0; k < 10; k++) {
    const h = 0.12 + r() * 0.62
    const a = k * 1.7 + 0.9
    bells.push({ pos: treeSurfacePoint(h, a, 0.97), scale: 0.13, color: new THREE.Color(ORNAMENT_COLORS.gold), yaw: a })
  }
  const stars: Placed[] = []
  for (let k = 0; k < 12; k++) {
    const h = 0.1 + r() * 0.72
    const a = k * 2.1 + 0.3
    stars.push({ pos: treeSurfacePoint(h, a, 1.0), scale: 0.09, color: new THREE.Color(k % 3 ? ORNAMENT_COLORS.gold : ORNAMENT_COLORS.snow), yaw: a })
  }
  return { baubles, bells, stars }
}

function writeInstances(mesh: THREE.InstancedMesh | null, items: Placed[], extraScale = 1) {
  if (!mesh) return
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const s = new THREE.Vector3()
  items.forEach((it, i) => {
    s.setScalar(it.scale * extraScale)
    m.compose(it.pos, facing(it.yaw, q), s)
    mesh.setMatrixAt(i, m)
    mesh.setColorAt(i, it.color)
  })
  mesh.count = items.length
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  mesh.computeBoundingSphere()
}

/** Glass baubles: metallic, reflect the Lightformer environment. Hover lifts and enlarges one (hero spec). */
export function DecorOrnaments({ count }: { count: number }) {
  const geo = ornamentGeometries()
  const decor = useMemo(() => buildDecor(count), [count])
  const baubles = useRef<THREE.InstancedMesh>(null)
  const caps = useRef<THREE.InstancedMesh>(null)
  const bells = useRef<THREE.InstancedMesh>(null)
  const stars = useRef<THREE.InstancedMesh>(null)
  const hover = useRef(new Float32Array(count)) // current 0..1 per bauble
  const target = useRef(new Float32Array(count))
  const active = useRef(new Set<number>())

  useLayoutEffect(() => {
    writeInstances(baubles.current, decor.baubles)
    writeInstances(caps.current, decor.baubles)
    writeInstances(bells.current, decor.bells)
    writeInstances(stars.current, decor.stars)
    const capColor = new THREE.Color('#C9A66B')
    decor.baubles.forEach((_, i) => caps.current?.setColorAt(i, capColor))
    if (caps.current?.instanceColor) caps.current.instanceColor.needsUpdate = true
  }, [decor])

  const onOver = (e: ThreeEvent<PointerEvent>) => {
    if (e.instanceId === undefined) return
    e.stopPropagation()
    target.current[e.instanceId] = 1
    active.current.add(e.instanceId)
  }
  const onOut = (e: ThreeEvent<PointerEvent>) => {
    if (e.instanceId === undefined) return
    target.current[e.instanceId] = 0
    active.current.add(e.instanceId)
  }

  const m = useMemo(() => new THREE.Matrix4(), [])
  const q = useMemo(() => new THREE.Quaternion(), [])
  const s = useMemo(() => new THREE.Vector3(), [])
  const p = useMemo(() => new THREE.Vector3(), [])

  useFrame((state, delta) => {
    if (active.current.size === 0) return
    const reduced = useWonderStore.getState().reducedMotion
    const k = reduced ? 1 : 1 - Math.exp(-10 * Math.min(delta, 0.1))
    for (const i of active.current) {
      hover.current[i] += (target.current[i] - hover.current[i]) * k
      const it = decor.baubles[i]
      const hv = hover.current[i]
      const swing = reduced ? 0 : Math.sin(state.clock.elapsedTime * 3.2) * 0.25 * hv
      q.setFromAxisAngle(UP, it.yaw).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), swing))
      s.setScalar(it.scale * (1 + 0.38 * hv))
      p.copy(it.pos).addScaledVector(UP, 0.04 * hv)
      m.compose(p, q, s)
      baubles.current?.setMatrixAt(i, m)
      caps.current?.setMatrixAt(i, m)
      if (Math.abs(target.current[i] - hover.current[i]) < 0.002 && target.current[i] === 0) active.current.delete(i)
    }
    if (baubles.current) baubles.current.instanceMatrix.needsUpdate = true
    if (caps.current) caps.current.instanceMatrix.needsUpdate = true
  })

  return (
    <group>
      <instancedMesh ref={baubles} args={[geo.bauble, undefined, count]} onPointerOver={onOver} onPointerOut={onOut}>
        <meshPhongMaterial {...glass()} />
      </instancedMesh>
      <instancedMesh ref={caps} args={[geo.cap, undefined, count]} raycast={() => null}>
        <meshPhongMaterial {...gold()} />
      </instancedMesh>
      <instancedMesh ref={bells} args={[geo.bell, undefined, 10]}>
        <meshPhongMaterial {...gold()} side={THREE.DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={stars} args={[geo.star, undefined, 12]}>
        <meshPhongMaterial {...gold()} emissive="#FFDFA3" emissiveIntensity={0.15} />
      </instancedMesh>
    </group>
  )
}

/* ───────────────────────── Decorator (store) ornaments ───────────────────────── */

const KIND_SCALE: Record<OrnamentKind, number> = { bauble: 0.12, star: 0.12, bell: 0.16, ribbon: 0.16 }

/**
 * Renders the ornaments placed through the Tree decorator panel. Reads the store with a
 * subscription (not a React selector) and writes instance matrices directly.
 * New ornaments grow in over ~0.5 s.
 */
export function UserOrnaments() {
  const geo = ornamentGeometries()
  const refs = {
    bauble: useRef<THREE.InstancedMesh>(null),
    star: useRef<THREE.InstancedMesh>(null),
    bell: useRef<THREE.InstancedMesh>(null),
    ribbon: useRef<THREE.InstancedMesh>(null),
  }
  const born = useRef(new Map<number, number>()) // ornament id → clock time it appeared
  const clock = useRef(0)

  // Create the per-instance colour buffers up front so the first placed ornament
  // doesn't force a shader recompile mid-interaction.
  useLayoutEffect(() => {
    const white = new THREE.Color(1, 1, 1)
    for (const r of Object.values(refs)) {
      if (!r.current) continue
      r.current.setColorAt(0, white)
      r.current.count = 0
    }
  }, [])

  useEffect(() => {
    const unsub = useWonderStore.subscribe(
      (s) => s.tree.ornaments,
      (orns) => {
        const ids = new Set(orns.map((o) => o.id))
        for (const id of born.current.keys()) if (!ids.has(id)) born.current.delete(id)
        for (const o of orns) if (!born.current.has(o.id)) born.current.set(o.id, clock.current)
      },
      { fireImmediately: true },
    )
    return unsub
  }, [])

  const m = useMemo(() => new THREE.Matrix4(), [])
  const q = useMemo(() => new THREE.Quaternion(), [])
  const s = useMemo(() => new THREE.Vector3(), [])
  const p = useMemo(() => new THREE.Vector3(), [])
  const c = useMemo(() => new THREE.Color(), [])
  const counts = useMemo(() => ({ bauble: 0, star: 0, bell: 0, ribbon: 0 }), [])

  useFrame((state) => {
    clock.current = state.clock.elapsedTime
    const { tree, reducedMotion } = useWonderStore.getState()
    counts.bauble = counts.star = counts.bell = counts.ribbon = 0
    for (const o of tree.ornaments) {
      const mesh = refs[o.kind].current
      if (!mesh) continue
      const age = clock.current - (born.current.get(o.id) ?? 0)
      const grow = reducedMotion ? 1 : Math.min(1, age / 0.5)
      const g1 = grow - 1
      const ease = 1 + 2.70158 * g1 * g1 * g1 + 1.70158 * g1 * g1 // easeOutBack: a small, soft overshoot
      treeSurfacePoint(o.h, o.a, 1.0, p)
      s.setScalar(KIND_SCALE[o.kind] * Math.max(0.001, ease))
      m.compose(p, facing(o.a, q), s)
      const i = counts[o.kind]++
      mesh.setMatrixAt(i, m)
      mesh.setColorAt(i, c.set(ORNAMENT_COLORS[o.color]))
    }
    for (const kind of Object.keys(refs) as OrnamentKind[]) {
      const mesh = refs[kind].current
      if (!mesh) continue
      mesh.count = counts[kind]
      mesh.visible = counts[kind] > 0 // empty instanced meshes still cost a draw call
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  })

  return (
    <group>
      <instancedMesh ref={refs.bauble} args={[geo.bauble, undefined, MAX_ORNAMENTS]} frustumCulled={false}>
        <meshPhongMaterial {...glass()} />
      </instancedMesh>
      <instancedMesh ref={refs.star} args={[geo.star, undefined, MAX_ORNAMENTS]} frustumCulled={false}>
        <meshPhongMaterial {...gold()} emissive="#FFDFA3" emissiveIntensity={0.12} />
      </instancedMesh>
      <instancedMesh ref={refs.bell} args={[geo.bell, undefined, MAX_ORNAMENTS]} frustumCulled={false}>
        <meshPhongMaterial {...gold()} side={THREE.DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={refs.ribbon} args={[geo.bow, undefined, MAX_ORNAMENTS]} frustumCulled={false}>
        <meshPhongMaterial {...satin()} />
      </instancedMesh>
    </group>
  )
}
