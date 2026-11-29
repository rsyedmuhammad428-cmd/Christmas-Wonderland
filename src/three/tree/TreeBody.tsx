import { useLayoutEffect, useMemo, useRef } from 'react'
import type { ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { useWonderStore } from '../../store/useWonderStore'
import { blocksScene, setSceneCursor, wasSceneDrag } from '../../lib/scenePointer'
import { emitScene } from '../../lib/sceneEvents'
import { triggerBurst } from '../effects/MagicBurst'
import { rng, TREE, treeDroop, treeRadius, treeSurfacePoint, treeY } from '../lib/procedural'
import type { QualityTier } from '../../quality/tiers'
import { gold } from '../lib/materials'

const DARK = new THREE.Color('#0A2A1F')
const MID = new THREE.Color('#1D5A40')
const TIP = new THREE.Color('#3D7F5C')

/** One fir frond: a flattened cone pointing along +X from the origin, darker at the trunk. */
function makeBranchGeometry() {
  const g = new THREE.ConeGeometry(0.5, 1, 6, 2)
  g.rotateZ(-Math.PI / 2) // apex → +X
  g.translate(0.5, 0, 0) // base at the trunk, tip at x = 1
  g.scale(1, 0.34, 1) // flat, like a real bough
  const pos = g.attributes.position
  const colors = new Float32Array(pos.count * 3)
  const c = new THREE.Color()
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    c.copy(DARK).lerp(MID, Math.min(1, x * 1.4))
    if (x > 0.7) c.lerp(TIP, (x - 0.7) / 0.3)
    if (y > 0) c.multiplyScalar(1.12) // top faces catch the moonlight
    colors.set([c.r, c.g, c.b], i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return g
}

interface BranchData {
  branch: THREE.Matrix4[]
  snow: THREE.Matrix4[]
  tint: THREE.Color[]
}

function buildBranches(quality: QualityTier): BranchData {
  const r = rng(2026)
  const levels = quality === 'low' ? 20 : 30
  const density = quality === 'low' ? 0.7 : 1
  const out: BranchData = { branch: [], snow: [], tint: [] }
  const q = new THREE.Quaternion()
  const e = new THREE.Euler()
  const p = new THREE.Vector3()
  const s = new THREE.Vector3()
  for (let i = 0; i < levels; i++) {
    const h = (i / (levels - 1)) * 0.985
    const radius = treeRadius(h)
    const n = Math.max(5, Math.round((7 + 15 * (1 - h)) * density))
    for (let j = 0; j < n; j++) {
      const a = (j / n) * Math.PI * 2 + i * 0.83 + (r() - 0.5) * 0.35
      const len = radius * (0.82 + r() * 0.3)
      const droop = treeDroop(h) + (r() - 0.5) * 0.14
      e.set(0, a, -droop, 'YZX')
      q.setFromEuler(e)
      p.set(0, treeY(h) + (r() - 0.5) * 0.06, 0)
      const w = Math.max(0.2, len * 0.62)
      s.set(len, w, w)
      out.branch.push(new THREE.Matrix4().compose(p, q, s))
      out.tint.push(new THREE.Color().setHSL(0.4 + (r() - 0.5) * 0.03, 0.4 + r() * 0.15, 0.42 + r() * 0.12))
      // Snow settles on roughly half of the boughs, a little thinner and shorter than the bough.
      if (r() < 0.55) {
        const sp = p.clone().add(new THREE.Vector3(0, 0.05 + len * 0.02, 0))
        const ss = new THREE.Vector3(len * (0.62 + r() * 0.2), w * 0.55, w * 0.62)
        out.snow.push(new THREE.Matrix4().compose(sp, q, ss))
      }
    }
  }
  return out
}

/** Inverse of treeSurfacePoint's height mapping: the normalised h whose hanging height is closest to y. */
function hFromY(y: number) {
  let best = 0
  let bestD = Infinity
  const p = new THREE.Vector3()
  for (let i = 0; i <= 100; i++) {
    const h = i / 100
    const d = Math.abs(treeSurfacePoint(h, 0, 1, p).y - y)
    if (d < bestD) {
      bestD = d
      best = h
    }
  }
  return Math.min(0.92, Math.max(0.03, best))
}

/**
 * Tap / click a bough in the Tree section to hang the chosen ornament there (§5.4).
 * The hit point is converted into tree-local space (the tree may be spun), then into the same
 * (height, angle) coordinates the decorator store uses, so it renders exactly like a button-placed one.
 */
function useHangOnTap() {
  const tmp = useMemo(() => new THREE.Vector3(), [])
  const enabled = () => {
    const st = useWonderStore.getState()
    return st.sceneReady && st.activeSection === 'tree' && !st.cameraFocus
  }
  return {
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      if (!enabled() || blocksScene(e.nativeEvent)) return
      e.stopPropagation()
      setSceneCursor(true)
    },
    onPointerOut: () => setSceneCursor(false),
    onClick: (e: ThreeEvent<MouseEvent>) => {
      if (!enabled() || blocksScene(e.nativeEvent) || wasSceneDrag()) return
      e.stopPropagation()
      // Tree-local point: walk up to the spin group (TreeSpin) and undo its rotation.
      let spin: THREE.Object3D | null = e.object
      while (spin && spin.name !== 'tree-spin') spin = spin.parent
      tmp.copy(e.point)
      if (spin) spin.worldToLocal(tmp)
      const h = hFromY(tmp.y)
      const a = Math.atan2(tmp.x, tmp.z)
      const st = useWonderStore.getState()
      const before = st.tree.ornaments.length
      st.addOrnament(h, a)
      if (useWonderStore.getState().tree.ornaments.length > before) {
        triggerBurst(e.point.clone(), 0.22)
        emitScene('ornament:place')
      }
    },
  }
}

export function TreeBody({ quality }: { quality: QualityTier }) {
  const hang = useHangOnTap()
  const branchGeo = useMemo(makeBranchGeometry, [])
  const data = useMemo(() => buildBranches(quality), [quality])
  const branches = useRef<THREE.InstancedMesh>(null)
  const snow = useRef<THREE.InstancedMesh>(null)

  useLayoutEffect(() => {
    const b = branches.current
    const sn = snow.current
    if (!b || !sn) return
    data.branch.forEach((m, i) => {
      b.setMatrixAt(i, m)
      b.setColorAt(i, data.tint[i])
    })
    data.snow.forEach((m, i) => sn.setMatrixAt(i, m))
    b.instanceMatrix.needsUpdate = true
    if (b.instanceColor) b.instanceColor.needsUpdate = true
    sn.instanceMatrix.needsUpdate = true
    b.computeBoundingSphere()
    sn.computeBoundingSphere()
  }, [data])

  // Gold garland: a ribbon spiralling down the outside of the tree.
  const garland = useMemo(() => {
    const pts: THREE.Vector3[] = []
    const turns = 3.4
    for (let i = 0; i <= 160; i++) {
      const t = i / 160
      const h = 0.05 + t * 0.84
      const a = t * turns * Math.PI * 2
      const sag = Math.sin(t * turns * Math.PI * 2 * 3) * 0.04
      pts.push(treeSurfacePoint(h, a, 1.0).add(new THREE.Vector3(0, sag, 0)))
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 320, 0.019, 5, false)
  }, [])

  useLayoutEffect(
    () => () => {
      branchGeo.dispose()
      garland.dispose()
    },
    [branchGeo, garland],
  )

  const foliageHeight = TREE.foliageTop - TREE.foliageBottom
  return (
    <group>
      {/* Trunk */}
      <mesh position={[0, 0.45, 0]}>
        <cylinderGeometry args={[0.13, 0.24, 1, 8]} />
        <meshLambertMaterial color="#3B2618" />
      </mesh>
      {/* Dark core fills the gaps between boughs so the tree never looks see-through. */}
      <mesh position={[0, TREE.foliageBottom + foliageHeight / 2 - 0.25, 0]} castShadow {...hang}>
        <coneGeometry args={[TREE.baseRadius * 0.6, foliageHeight + 0.2, 10]} />
        <meshLambertMaterial color="#082018" />
      </mesh>
      <instancedMesh ref={branches} args={[branchGeo, undefined, data.branch.length]} frustumCulled={false} castShadow {...hang}>
        <meshLambertMaterial vertexColors flatShading />
      </instancedMesh>
      <instancedMesh ref={snow} args={[branchGeo, undefined, data.snow.length]} frustumCulled={false}>
        <meshLambertMaterial color="#EEF2F8" flatShading />
      </instancedMesh>
      <mesh geometry={garland}>
        <meshPhongMaterial color="#C9A56A" {...gold()} />
      </mesh>
    </group>
  )
}
