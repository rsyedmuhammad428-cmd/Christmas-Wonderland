import { forwardRef, useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { gold, satin } from '../lib/materials'

/**
 * Code-built Santa in his sleigh (user decision: CC0 reindeer model + procedural Santa and sleigh).
 * Quality bar from the brief: readable silhouette, beard, hat, coat details, an animated arm.
 * Faces +Z (Object3D.lookAt points +Z at the target). About 2.4 units long.
 * The waving arm is exposed through the forwarded ref (a Group whose rotation the flight animates).
 */

const RED = '#A51E22'
const FUR = '#F4F1EA'
const SKIN = '#EDC3A0'
// Faint self-glow so Santa reads at night (the moon lights him from behind on most of the path).
const glow = (c: string, k = 0.28) => ({ emissive: new THREE.Color(c).multiplyScalar(k) })

function sleighBodyGeometry() {
  // Side profile (z forward, y up): low back, high scrolled front.
  const s = new THREE.Shape()
  s.moveTo(-1.0, 0.05)
  s.lineTo(0.75, 0.05)
  s.bezierCurveTo(1.05, 0.05, 1.15, 0.35, 1.05, 0.62)
  s.bezierCurveTo(0.98, 0.82, 0.8, 0.82, 0.78, 0.66)
  s.lineTo(0.6, 0.52)
  s.lineTo(-0.55, 0.52)
  s.bezierCurveTo(-0.7, 0.85, -0.95, 0.95, -1.05, 0.8)
  s.lineTo(-1.0, 0.05)
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.9, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 2, curveSegments: 10 })
  // Extruded along +Z: turn so the profile's x axis becomes the sleigh's length (+Z) and centre the width.
  g.translate(0, 0, -0.45)
  g.rotateY(-Math.PI / 2)
  return g
}

function runnerGeometry(side: number) {
  const pts = [
    new THREE.Vector3(side * 0.42, -0.22, -1.05),
    new THREE.Vector3(side * 0.42, -0.22, 0.9),
    new THREE.Vector3(side * 0.42, -0.05, 1.3),
    new THREE.Vector3(side * 0.42, 0.25, 1.38),
    new THREE.Vector3(side * 0.42, 0.33, 1.2),
  ]
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.035, 6, false)
}

export const SantaSleigh = forwardRef<THREE.Group>(function SantaSleigh(_, wavingArm) {
  const geo = useMemo(() => {
    const body = sleighBodyGeometry()
    const runners = [runnerGeometry(-1), runnerGeometry(1)]
    return { body, runners }
  }, [])
  useEffect(
    () => () => {
      geo.body.dispose()
      geo.runners.forEach((r) => r.dispose())
    },
    [geo],
  )

  return (
    <group name="santa-sleigh">
      {/* Sleigh */}
      <mesh geometry={geo.body}>
        <meshPhongMaterial color="#8E1A1D" {...satin()} />
      </mesh>
      {/* Gold trim along both top edges */}
      {[-0.47, 0.47].map((x) => (
        <mesh key={x} position={[x, 0.53, -0.02]}>
          <boxGeometry args={[0.035, 0.035, 1.2]} />
          <meshPhongMaterial color="#D4AF72" {...gold()} />
        </mesh>
      ))}
      {geo.runners.map((r, i) => (
        <mesh key={i} geometry={r}>
          <meshPhongMaterial color="#D4AF72" {...gold()} />
        </mesh>
      ))}
      {/* Struts between body and runners */}
      {[-0.42, 0.42].map((x) =>
        [-0.7, 0.55].map((z) => (
          <mesh key={`${x}${z}`} position={[x, -0.1, z]}>
            <boxGeometry args={[0.04, 0.24, 0.04]} />
            <meshPhongMaterial color="#B8904E" {...gold()} />
          </mesh>
        )),
      )}

      {/* Gift sack behind Santa, with a few presents peeking out */}
      <mesh position={[0, 0.78, -0.62]} scale={[0.42, 0.42, 0.36]}>
        <sphereGeometry args={[1, 14, 10]} />
        <meshLambertMaterial color="#5E2E24" />
      </mesh>
      <mesh position={[0.08, 1.12, -0.6]} rotation={[0.2, 0.4, 0.15]}>
        <boxGeometry args={[0.2, 0.2, 0.2]} />
        <meshLambertMaterial color="#0F3D2E" />
      </mesh>
      <mesh position={[-0.14, 1.08, -0.52]} rotation={[-0.1, -0.3, -0.2]}>
        <boxGeometry args={[0.16, 0.16, 0.16]} />
        <meshLambertMaterial color="#D4AF72" />
      </mesh>

      {/* Santa, seated, facing +Z */}
      <group position={[0, 0.52, -0.05]}>
        {/* Coat: torso */}
        <mesh position-y={0.32}>
          <cylinderGeometry args={[0.24, 0.32, 0.62, 14]} />
          <meshLambertMaterial color={RED} {...glow(RED)} />
        </mesh>
        {/* White fur: hem and front strip */}
        <mesh position-y={0.04} rotation-x={Math.PI / 2}>
          <torusGeometry args={[0.31, 0.05, 8, 20]} />
          <meshLambertMaterial color={FUR} {...glow(FUR, 0.35)} />
        </mesh>
        <mesh position={[0, 0.32, 0.29]}>
          <boxGeometry args={[0.09, 0.56, 0.04]} />
          <meshLambertMaterial color={FUR} {...glow(FUR, 0.35)} />
        </mesh>
        {/* Belt + gold buckle */}
        <mesh position-y={0.22}>
          <cylinderGeometry args={[0.3, 0.3, 0.07, 16]} />
          <meshLambertMaterial color="#1A1412" />
        </mesh>
        <mesh position={[0, 0.22, 0.3]}>
          <boxGeometry args={[0.1, 0.08, 0.02]} />
          <meshPhongMaterial color="#D4AF72" {...gold()} />
        </mesh>
        {/* Head */}
        <group position-y={0.78}>
          <mesh>
            <sphereGeometry args={[0.17, 16, 12]} />
            <meshLambertMaterial color={SKIN} {...glow(SKIN, 0.3)} />
          </mesh>
          {/* Rosy cheeks + nose */}
          {[-0.08, 0.08].map((x) => (
            <mesh key={x} position={[x, -0.01, 0.13]}>
              <sphereGeometry args={[0.035, 8, 6]} />
              <meshLambertMaterial color="#E39A8C" />
            </mesh>
          ))}
          <mesh position={[0, 0.0, 0.17]}>
            <sphereGeometry args={[0.03, 8, 6]} />
            <meshLambertMaterial color="#E7A98F" />
          </mesh>
          {/* Eyes */}
          {[-0.055, 0.055].map((x) => (
            <mesh key={x} position={[x, 0.05, 0.15]}>
              <sphereGeometry args={[0.016, 6, 5]} />
              <meshBasicMaterial color="#1B1B1F" />
            </mesh>
          ))}
          {/* Full beard and moustache */}
          <mesh position={[0, -0.13, 0.07]} scale={[1, 1.25, 0.8]}>
            <sphereGeometry args={[0.16, 14, 10, 0, Math.PI * 2, Math.PI * 0.35, Math.PI * 0.65]} />
            <meshLambertMaterial color={FUR} side={THREE.DoubleSide} {...glow(FUR, 0.35)} />
          </mesh>
          {[-0.05, 0.05].map((x) => (
            <mesh key={x} position={[x, -0.035, 0.155]} rotation-z={x > 0 ? -0.35 : 0.35} scale={[1.4, 0.6, 0.7]}>
              <sphereGeometry args={[0.04, 8, 6]} />
              <meshLambertMaterial color={FUR} {...glow(FUR, 0.35)} />
            </mesh>
          ))}
          {/* Hat: red cone tipped back, fur brim, pompom */}
          <group position-y={0.1} rotation-x={-0.35}>
            <mesh position-y={0.17}>
              <coneGeometry args={[0.16, 0.34, 14]} />
              <meshLambertMaterial color={RED} {...glow(RED)} />
            </mesh>
            <mesh rotation-x={Math.PI / 2}>
              <torusGeometry args={[0.16, 0.045, 8, 18]} />
              <meshLambertMaterial color={FUR} {...glow(FUR, 0.35)} />
            </mesh>
            <mesh position-y={0.36}>
              <sphereGeometry args={[0.055, 10, 8]} />
              <meshLambertMaterial color={FUR} {...glow(FUR, 0.35)} />
            </mesh>
          </group>
        </group>
        {/* Left arm: forward, holding the reins */}
        <group position={[-0.28, 0.5, 0.02]} rotation={[-1.1, 0, 0.15]}>
          <mesh position-y={-0.18}>
            <cylinderGeometry args={[0.065, 0.075, 0.36, 8]} />
            <meshLambertMaterial color={RED} {...glow(RED)} />
          </mesh>
          <mesh position-y={-0.38}>
            <sphereGeometry args={[0.07, 8, 6]} />
            <meshLambertMaterial color="#1F3D2E" />
          </mesh>
        </group>
        {/* Right arm: waving (rotation animated by the flight) */}
        <group ref={wavingArm} position={[0.28, 0.52, 0.0]} rotation={[0, 0, -2.4]}>
          <mesh position-y={-0.18}>
            <cylinderGeometry args={[0.065, 0.075, 0.36, 8]} />
            <meshLambertMaterial color={RED} {...glow(RED)} />
          </mesh>
          <mesh position-y={-0.37} rotation-x={Math.PI / 2}>
            <torusGeometry args={[0.07, 0.025, 6, 12]} />
            <meshLambertMaterial color={FUR} {...glow(FUR, 0.35)} />
          </mesh>
          <mesh position-y={-0.42}>
            <sphereGeometry args={[0.07, 8, 6]} />
            <meshLambertMaterial color="#1F3D2E" />
          </mesh>
        </group>
      </group>
    </group>
  )
})
