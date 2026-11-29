import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { useWonderStore } from '../../store/useWonderStore'
import { blocksScene, setSceneCursor, wasSceneDrag } from '../../lib/scenePointer'
import { emitScene } from '../../lib/sceneEvents'
import { groundHeight } from '../env/Terrain'
import { getGlowTexture } from '../lib/procedural'

/**
 * The village (§5.3), in the clearing behind the tree that the pines leave open.
 * Five cottages matching COTTAGES in sections/Wonderland.tsx (same ids), each with a snowy roof,
 * chimney, wreathed door and lit windows. Hover = windows brighten ("light reveal").
 * Click/tap = knock: opens that cottage's message (same store value as the HTML list).
 * Chimney smoke: one shared Points system. Lamp posts along the lane: emissive heads + glow sprites.
 * No real-time lights are added (that would recompile every material).
 */

interface CottageSpec {
  id: string
  pos: [number, number]
  rot: number
  w: number
  d: number
  h: number
  wall: string
}
const COTTAGES: CottageSpec[] = [
  { id: 'baker', pos: [-7.5, -10], rot: 0.55, w: 2.2, d: 1.8, h: 1.5, wall: '#8B5E3C' },
  { id: 'clock', pos: [-2.8, -14], rot: 0.15, w: 2.0, d: 1.7, h: 1.9, wall: '#6E4A36' },
  { id: 'lantern', pos: [2.6, -12.5], rot: -0.2, w: 2.3, d: 1.9, h: 1.6, wall: '#7D5A42' },
  { id: 'post', pos: [7.6, -9.5], rot: -0.6, w: 2.1, d: 1.8, h: 1.7, wall: '#5F4636' },
  { id: 'mill', pos: [6.5, -17.5], rot: -0.35, w: 2.6, d: 2.0, h: 2.1, wall: '#74513A' },
]
const LAMPS: [number, number][] = [
  [-4.6, -7.4],
  [0, -9.2],
  [4.8, -7.6],
  [-1.2, -17.6],
  [9.6, -13.4],
]
const WINDOW_BASE = new THREE.Color('#FFC872')

function roofGeometry(w: number, d: number) {
  // Gabled roof as an extruded triangle, with eaves overhanging the walls.
  const s = new THREE.Shape()
  s.moveTo(-w / 2 - 0.2, 0)
  s.lineTo(0, w * 0.42)
  s.lineTo(w / 2 + 0.2, 0)
  s.closePath()
  return new THREE.ExtrudeGeometry(s, { depth: d + 0.3, bevelEnabled: false }).translate(0, 0, -(d + 0.3) / 2)
}

function Cottage({ spec }: { spec: CottageSpec }) {
  // One window material per cottage, shared by its three windows, so hover brightens just this cottage.
  const windowMat = useMemo(() => new THREE.MeshBasicMaterial({ color: WINDOW_BASE.clone(), toneMapped: false }), [])
  const hover = useRef(0)
  const target = useRef(0)
  const y = useMemo(() => groundHeight(spec.pos[0], spec.pos[1]), [spec])
  const roof = useMemo(() => roofGeometry(spec.w, spec.d), [spec])
  useEffect(
    () => () => {
      roof.dispose()
      windowMat.dispose()
    },
    [roof, windowMat],
  )
  const tmp = useMemo(() => new THREE.Color(), [])

  useFrame((state, delta) => {
    const st = useWonderStore.getState()
    const open = st.openCottage === spec.id ? 1 : 0
    const k = 1 - Math.exp(-6 * Math.min(delta, 0.1))
    hover.current += (Math.max(target.current, open) - hover.current) * k
    const flicker = st.reducedMotion ? 1 : 0.93 + 0.07 * Math.sin(state.clock.elapsedTime * 2.1 + spec.pos[0])
    // Above 1.0 → caught by bloom; brighter still on hover / when knocked.
    windowMat.color.copy(tmp.copy(WINDOW_BASE).multiplyScalar((1.15 + hover.current * 1.5) * flicker))
  })

  const onOver = (e: ThreeEvent<PointerEvent>) => {
    if (blocksScene(e.nativeEvent)) return
    e.stopPropagation()
    target.current = 1
    setSceneCursor(true)
  }
  const onOut = () => {
    target.current = 0
    setSceneCursor(false)
  }
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (blocksScene(e.nativeEvent) || wasSceneDrag()) return
    e.stopPropagation()
    const st = useWonderStore.getState()
    st.setOpenCottage(spec.id)
    emitScene('cottage:knock', spec.id)
  }

  const { w, d, h } = spec
  const winY = h * 0.55
  return (
    <group name={`cottage-${spec.id}`} position={[spec.pos[0], y, spec.pos[1]]} rotation-y={spec.rot} onPointerOver={onOver} onPointerOut={onOut} onClick={onClick}>
      {/* Walls */}
      <mesh position-y={h / 2}>
        <boxGeometry args={[w, h, d]} />
        <meshLambertMaterial color={spec.wall} />
      </mesh>
      {/* Snowy roof */}
      <mesh geometry={roof} position-y={h}>
        <meshLambertMaterial color="#EEF2F8" />
      </mesh>
      {/* Chimney */}
      <mesh position={[w * 0.28, h + w * 0.32, -d * 0.15]}>
        <boxGeometry args={[0.28, 0.7, 0.28]} />
        <meshLambertMaterial color="#5A4034" />
      </mesh>
      {/* Door */}
      <mesh position={[0, 0.5, d / 2 + 0.01]}>
        <planeGeometry args={[0.55, 1]} />
        <meshLambertMaterial color="#4A2A1C" />
      </mesh>
      {/* Wreath on the door: evergreen ring, red bow */}
      <mesh position={[0, 0.72, d / 2 + 0.05]}>
        <torusGeometry args={[0.14, 0.05, 8, 18]} />
        <meshLambertMaterial color="#1D5A40" emissive="#0B2219" />
      </mesh>
      <mesh position={[0, 0.6, d / 2 + 0.08]}>
        <sphereGeometry args={[0.045, 8, 6]} />
        <meshLambertMaterial color="#C62828" emissive="#3A0A0A" />
      </mesh>
      {/* Lit windows (front ×2, side ×1): one material per cottage so hover brightens only this one */}
      <group>
        {[
          [-w * 0.3, winY, d / 2 + 0.012, 0],
          [w * 0.3, winY, d / 2 + 0.012, 0],
          [w / 2 + 0.012, winY, 0, Math.PI / 2],
        ].map(([x, yy, z, r], i) => (
          <mesh key={i} position={[x, yy, z]} rotation-y={r} material={windowMat}>
            <planeGeometry args={[0.42, 0.42]} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

const smokeVertex = /* glsl */ `
  attribute vec4 aSeed;
  uniform float uTime;
  uniform float uViewH;
  uniform float uPixelRatio;
  varying float vAlpha;
  void main() {
    float life = fract(uTime * (0.12 + aSeed.y * 0.05) + aSeed.x);
    vec3 p = position + vec3(sin(life * 4.0 + aSeed.z * 6.0) * 0.25 * life + life * 0.6, life * 3.2, cos(life * 3.0 + aSeed.w * 6.0) * 0.2 * life);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(mix(0.2, 0.75, life) * uViewH * uPixelRatio / max(-mv.z, 0.5), 1.0, 80.0);
    vAlpha = smoothstep(0.0, 0.12, life) * (1.0 - life) * 0.2;
  }
`
const smokeFragment = /* glsl */ `
  uniform sampler2D uMap;
  varying float vAlpha;
  void main() {
    float a = texture2D(uMap, gl_PointCoord).r * vAlpha;
    if (a < 0.003) discard;
    gl_FragColor = vec4(vec3(0.72, 0.76, 0.84), a);
    #include <colorspace_fragment>
  }
`

function ChimneySmoke() {
  const mat = useRef<THREE.ShaderMaterial>(null)
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const geo = useMemo(() => {
    const per = 14
    const pos = new Float32Array(COTTAGES.length * per * 3)
    const seed = new Float32Array(COTTAGES.length * per * 4)
    const v = new THREE.Vector3()
    COTTAGES.forEach((c, ci) => {
      // Chimney top in world space (matches the chimney mesh in Cottage).
      v.set(c.w * 0.28, c.h + c.w * 0.32 + 0.4, -c.d * 0.15).applyAxisAngle(new THREE.Vector3(0, 1, 0), c.rot)
      const y = groundHeight(c.pos[0], c.pos[1])
      for (let i = 0; i < per; i++) {
        const k = ci * per + i
        pos.set([c.pos[0] + v.x, y + v.y, c.pos[1] + v.z], k * 3)
        seed.set([i / per, ((i * 7) % per) / per, ((i * 3) % per) / per, ((i * 5) % per) / per], k * 4)
      }
    })
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4))
    return g
  }, [])
  useEffect(() => () => geo.dispose(), [geo])
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uViewH: { value: 800 }, uPixelRatio: { value: 1 }, uMap: { value: getGlowTexture() } }), [])
  const clock = useRef(0)
  useFrame((state, delta) => {
    const u = mat.current?.uniforms as typeof uniforms | undefined
    if (!u) return
    clock.current += Math.min(delta, 0.1) * (useWonderStore.getState().reducedMotion ? 0.25 : 1)
    u.uTime.value = clock.current
    u.uPixelRatio.value = state.gl.getPixelRatio()
    const fov = ((camera as THREE.PerspectiveCamera).fov ?? 42) * (Math.PI / 180)
    u.uViewH.value = size.height / (2 * Math.tan(fov / 2))
  })
  return (
    <points geometry={geo} frustumCulled={false} renderOrder={3}>
      <shaderMaterial ref={mat} vertexShader={smokeVertex} fragmentShader={smokeFragment} uniforms={uniforms} transparent depthWrite={false} />
    </points>
  )
}

function Lamps() {
  return (
    <group>
      {LAMPS.map(([x, z], i) => {
        const y = groundHeight(x, z)
        return (
          <group key={i} position={[x, y, z]}>
            <mesh position-y={0.9}>
              <cylinderGeometry args={[0.04, 0.06, 1.8, 6]} />
              <meshLambertMaterial color="#2A2420" />
            </mesh>
            <mesh position-y={1.88}>
              <boxGeometry args={[0.2, 0.26, 0.2]} />
              <meshBasicMaterial color={new THREE.Color('#FFD58A').multiplyScalar(1.6)} toneMapped={false} />
            </mesh>
            <sprite position-y={1.88} scale={1.6} raycast={() => null}>
              <spriteMaterial map={getGlowTexture()} color="#FFCF80" transparent opacity={0.55} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
            </sprite>
          </group>
        )
      })}
    </group>
  )
}

export function Village() {
  return (
    <group name="village">
      {COTTAGES.map((c) => (
        <Cottage key={c.id} spec={c} />
      ))}
      <ChimneySmoke />
      <Lamps />
    </group>
  )
}
