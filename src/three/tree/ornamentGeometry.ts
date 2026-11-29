import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { starShape } from '../lib/procedural'

/**
 * Ornament geometries, built once and shared by the default decorations and the
 * decorator's user ornaments. All unit-sized; instances scale them.
 */
let cache: Record<'bauble' | 'cap' | 'star' | 'bell' | 'bow', THREE.BufferGeometry> | null = null

export function ornamentGeometries() {
  if (cache) return cache

  const bauble = new THREE.SphereGeometry(1, 16, 11)

  // Metal cap + hook ring sitting on top of a unit bauble.
  const capBody = new THREE.CylinderGeometry(0.26, 0.3, 0.22, 10).translate(0, 1.02, 0)
  const capRing = new THREE.TorusGeometry(0.12, 0.035, 6, 12).translate(0, 1.2, 0)
  const cap = mergeGeometries([capBody, capRing])!
  capBody.dispose()
  capRing.dispose()

  const star = new THREE.ExtrudeGeometry(starShape(1, 0.45), {
    depth: 0.28,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.07,
    bevelSegments: 1,
  }).center()

  // Bell: lathe profile, open mouth at the bottom.
  const profile = [
    [0.0, 1.05],
    [0.18, 1.0],
    [0.34, 0.82],
    [0.42, 0.5],
    [0.5, 0.22],
    [0.72, 0.02],
    [0.7, -0.04],
    [0.0, -0.04],
  ].map(([x, y]) => new THREE.Vector2(x, y))
  const bell = new THREE.LatheGeometry(profile, 16).translate(0, -0.5, 0)

  // Ribbon bow: two flattened loops and a knot.
  const loopL = new THREE.TorusGeometry(0.42, 0.13, 6, 14).scale(1, 0.62, 0.45).rotateZ(0.55).translate(-0.4, 0.06, 0)
  const loopR = new THREE.TorusGeometry(0.42, 0.13, 6, 14).scale(1, 0.62, 0.45).rotateZ(-0.55).translate(0.4, 0.06, 0)
  const knot = new THREE.SphereGeometry(0.2, 10, 8)
  const tailL = new THREE.BoxGeometry(0.14, 0.7, 0.06).rotateZ(0.35).translate(-0.18, -0.38, 0)
  const tailR = new THREE.BoxGeometry(0.14, 0.7, 0.06).rotateZ(-0.35).translate(0.18, -0.38, 0)
  const parts = [loopL, loopR, knot, tailL, tailR]
  const bow = mergeGeometries(parts)!
  parts.forEach((g) => g.dispose())

  cache = { bauble, cap, star, bell, bow }
  return cache
}
