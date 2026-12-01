import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { useWonderStore } from '../../store/useWonderStore'
import { emitScene } from '../../lib/sceneEvents'
import { compileLate, warmDraw } from '../StagedScene'
import { getGlowTexture } from '../lib/procedural'
import { gold } from '../lib/materials'
import { SantaSleigh } from './SantaSleigh'

const MODEL = '/models/stag.glb'
// No Draco/Meshopt needed (the file only uses KHR_mesh_quantization), so no decoder is ever fetched.
useGLTF.preload(MODEL, false, false)

const DURATION = 15 // seconds for the whole crossing
const SIZE = 1.5 // overall size of sleigh + team (reads better against the night sky)

/** Live world position of the sleigh while flying (the camera rig follows it in the Santa section). */
export const santaPosition = new THREE.Vector3()
const TEAM = 4
const TRAIL = 160

/**
 * Flight path (§5.6): enters right → long diagonal across the sky → passes BEHIND the tree
 * (tree at the origin, cameras look toward -z) → toward the village → vanishes into the mountains.
 */
const PATH = new THREE.CatmullRomCurve3(
  [
    new THREE.Vector3(42, 15, -6),
    new THREE.Vector3(22, 12.5, -6),
    new THREE.Vector3(8, 9.8, -5.5),
    new THREE.Vector3(0, 8.6, -5),
    new THREE.Vector3(-9, 8.8, -11),
    new THREE.Vector3(-16, 10, -22),
    new THREE.Vector3(-30, 15, -60),
    new THREE.Vector3(-46, 21, -110),
  ],
  false,
  'centripetal',
)
const PATH_LENGTH = PATH.getLength()

/** Reindeer slots ahead of the sleigh: [arc distance ahead, sideways offset]. */
const SLOTS: [number, number][] = [
  [2.6, -0.45],
  [2.6, 0.45],
  [4.1, -0.45],
  [4.1, 0.45],
]

const trailVertex = /* glsl */ `
  attribute float aBirth;
  attribute float aSeed;
  uniform float uTime;
  uniform float uViewH;
  uniform float uPixelRatio;
  varying float vAlpha;
  void main() {
    float age = uTime - aBirth;
    float life = clamp(age / 2.2, 0.0, 1.0);
    vec3 p = position + vec3(sin(aSeed * 30.0 + age) * 0.15, -age * 0.35, cos(aSeed * 17.0 + age) * 0.15) * life;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(mix(0.11, 0.03, life) * uViewH * uPixelRatio / max(-mv.z, 0.5), 1.0, 12.0);
    vAlpha = (age < 0.0 || age > 2.2) ? 0.0 : pow(1.0 - life, 1.5);
  }
`
const trailFragment = /* glsl */ `
  uniform sampler2D uMap;
  varying float vAlpha;
  void main() {
    float g = pow(texture2D(uMap, gl_PointCoord).r, 1.7);
    float a = g * vAlpha;
    if (a < 0.004) discard;
    gl_FragColor = vec4(vec3(1.0, 0.78, 0.42) * a * 1.25, 1.0);
    #include <colorspace_fragment>
  }
`

/** Clone the CC0 stag into reindeer: shared Lambert materials, normalised size, facing +Z. */
function useReindeerTeam() {
  const gltf = useGLTF(MODEL, false, false)
  return useMemo(() => {
    const materials = new Map<string, THREE.MeshLambertMaterial>()
    const box = new THREE.Box3().setFromObject(gltf.scene)
    const size = box.getSize(new THREE.Vector3())
    const lengthAlongX = size.x > size.z
    const scale = 1.35 / Math.max(size.x, size.z)
    const clip = gltf.animations.find((a) => a.name === 'Gallop') ?? gltf.animations[0]
    const team = Array.from({ length: TEAM }, (_, i) => {
      const model = cloneSkinned(gltf.scene)
      model.traverse((o) => {
        const mesh = o as THREE.SkinnedMesh
        if (!mesh.isMesh) return
        const src = mesh.material as THREE.MeshStandardMaterial
        let mat = materials.get(src.uuid)
        if (!mat) {
          // Faint self-glow from their own colour: readable against the night sky (moonlight is behind them).
          mat = new THREE.MeshLambertMaterial({ color: src.color, emissive: src.color.clone().multiplyScalar(0.55) })
          materials.set(src.uuid, mat)
        }
        mesh.material = mat
        mesh.frustumCulled = false
      })
      // Wrapper normalises size and orientation; the outer holder is what the path moves.
      const wrapper = new THREE.Group()
      model.scale.setScalar(scale)
      model.rotation.y = lengthAlongX ? -Math.PI / 2 : 0
      wrapper.add(model)
      // Sleigh bell on the chest.
      const bell = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshPhongMaterial({ color: '#D4AF72', ...gold() }))
      bell.position.set(0, size.y * scale * 0.55, size.z * scale * 0.32)
      wrapper.add(bell)
      const mixer = new THREE.AnimationMixer(model)
      const action = mixer.clipAction(clip)
      action.play()
      action.time = (i * 0.13) % clip.duration // stagger strides
      return { wrapper, mixer, bell, height: size.y * scale }
    })
    return { team, materials }
  }, [gltf])
}

export function SantaFlight() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const root = useRef<THREE.Group>(null)
  const sleigh = useRef<THREE.Group>(null)
  const arm = useRef<THREE.Group>(null)
  const trailMat = useRef<THREE.ShaderMaterial>(null)
  const { team, materials } = useReindeerTeam()
  const flight = useRef({ active: false, t: 0, lastEnd: -Infinity, bells: 0, whoosh: false, firstVisit: false })
  const clock = useRef(0)
  const head = useRef(0)

  const harness = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TEAM * 2 * 3), 3))
    return g
  }, [])
  const trailGeo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const pos = new THREE.BufferAttribute(new Float32Array(TRAIL * 3), 3)
    pos.setUsage(THREE.DynamicDrawUsage)
    const birth = new THREE.BufferAttribute(new Float32Array(TRAIL).fill(-100), 1)
    birth.setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('position', pos)
    g.setAttribute('aBirth', birth)
    g.setAttribute('aSeed', new THREE.BufferAttribute(Float32Array.from({ length: TRAIL }, (_, i) => (i * 0.618) % 1), 1))
    return g
  }, [])
  const trailUniforms = useMemo(() => ({ uTime: { value: 0 }, uViewH: { value: 800 }, uPixelRatio: { value: 1 }, uMap: { value: getGlowTexture() } }), [])
  useEffect(
    () => () => {
      harness.dispose()
      trailGeo.dispose()
      materials.forEach((m) => m.dispose())
    },
    [harness, trailGeo, materials],
  )

  // The GLB arrives after this stage was built: compile its (skinned) shaders now, off the main thread.
  useEffect(() => {
    const r = root.current
    if (!r) return
    let alive = true
    // Then one hidden draw, so its first visible frame does not stall either (see warmDraw).
    void compileLate(gl, r, camera, scene).then(() => alive && warmDraw(gl, scene, camera, r))
    return () => {
      alive = false
    }
  }, [gl, camera, scene, team])

  // Triggers: the button, a first visit to the Santa section, and rare random fly-bys.
  useEffect(() => {
    const start = (reason: string) => {
      const f = flight.current
      if (f.active || !useWonderStore.getState().sceneReady) return
      f.active = true
      f.t = 0
      f.bells = 0
      f.whoosh = false
      useWonderStore.getState().setSantaFlying(true)
      emitScene('santa:bells', reason)
    }
    const unsubBtn = useWonderStore.subscribe(
      (s) => s.santaFlightRequest,
      () => start('button'),
    )
    const unsubVisit = useWonderStore.subscribe(
      (s) => s.activeSection,
      (sec) => {
        if (sec === 'santa' && !flight.current.firstVisit) {
          flight.current.firstVisit = true
          start('first-visit')
        }
      },
    )
    // Random fly-by: checked every 20 s; needs ≥ 90 s since the last flight, a calm scene and a visible tab.
    const timer = window.setInterval(() => {
      const st = useWonderStore.getState()
      const f = flight.current
      const calm = st.sceneReady && !st.reducedMotion && st.interactionLocks === 0 && !st.cameraFocus && !st.giftCard
      if (calm && document.visibilityState === 'visible' && performance.now() - f.lastEnd > 90_000 && Math.random() < 0.3) start('random')
    }, 20_000)
    return () => {
      unsubBtn()
      unsubVisit()
      clearInterval(timer)
    }
  }, [])

  const p = useMemo(() => new THREE.Vector3(), [])
  const ahead = useMemo(() => new THREE.Vector3(), [])
  const side = useMemo(() => new THREE.Vector3(), [])
  const tan = useMemo(() => new THREE.Vector3(), [])
  const front = useMemo(() => new THREE.Vector3(), [])
  const up = useMemo(() => new THREE.Vector3(0, 1, 0), [])

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.1)
    clock.current += delta
    const f = flight.current
    const r = root.current
    const s = sleigh.current
    if (!r || !s) return
    const u = trailMat.current?.uniforms as typeof trailUniforms | undefined
    if (u) {
      u.uTime.value = clock.current
      u.uPixelRatio.value = state.gl.getPixelRatio()
      const fov = ((camera as THREE.PerspectiveCamera).fov ?? 42) * (Math.PI / 180)
      u.uViewH.value = size.height / (2 * Math.tan(fov / 2))
    }
    if (!f.active) {
      r.visible = false
      return
    }
    r.visible = true
    f.t += delta / DURATION
    if (f.t >= 1) {
      f.active = false
      f.lastEnd = performance.now()
      r.visible = false
      useWonderStore.getState().setSantaFlying(false)
      return
    }
    const t = f.t
    // Sleigh on the curve, facing along it.
    PATH.getPointAt(t, p)
    PATH.getTangentAt(t, tan)
    const bob = Math.sin(clock.current * 3.2) * 0.12
    s.position.set(p.x, p.y + bob, p.z)
    santaPosition.copy(s.position)
    ahead.copy(p).add(tan)
    s.lookAt(ahead.x, ahead.y + bob, ahead.z)
    // Gentle bank into the turns.
    s.rotateZ(-tan.x * 0.15)
    // Fade into the mountains: shrink over the last 15 %.
    const far = THREE.MathUtils.smoothstep(t, 0.82, 1)
    const sc = (1 - far * 0.85) * SIZE
    s.scale.setScalar(sc)

    // Reindeer team ahead on the same curve, two by two.
    side.crossVectors(tan, up).normalize()
    front.set(0, 0, 0)
    team.forEach((m, i) => {
      const [dist, lateral] = SLOTS[i]
      const ut = Math.min(1, t + (dist * sc) / PATH_LENGTH)
      PATH.getPointAt(ut, p)
      PATH.getTangentAt(ut, tan)
      const gallopBob = Math.sin(clock.current * 12.6 + i * 1.3) * 0.06
      m.wrapper.position.set(p.x + side.x * lateral * sc, p.y + gallopBob + 0.15 * sc, p.z + side.z * lateral * sc)
      ahead.copy(m.wrapper.position).add(tan)
      m.wrapper.lookAt(ahead)
      m.wrapper.scale.setScalar(sc)
      m.mixer.update(delta)
      // Bell swing
      m.bell.rotation.x = Math.sin(clock.current * 12.6 + i) * 0.5
      // Harness line: sleigh front → reindeer chest.
      const a = harness.attributes.position as THREE.BufferAttribute
      const sx = s.position.x + Math.sin(s.rotation.y) * 1.25 * sc
      const sz = s.position.z + Math.cos(s.rotation.y) * 1.25 * sc
      a.setXYZ(i * 2, sx + side.x * lateral * 0.5 * sc, s.position.y + 0.45 * sc, sz + side.z * lateral * 0.5 * sc)
      a.setXYZ(i * 2 + 1, m.wrapper.position.x, m.wrapper.position.y + m.height * 0.45 * sc, m.wrapper.position.z)
    })
    harness.attributes.position.needsUpdate = true

    // Santa waves.
    if (arm.current) arm.current.rotation.z = -2.4 + Math.sin(clock.current * 6) * 0.45

    // Golden trail from the back of the sleigh (a few motes per frame).
    const pos = trailGeo.attributes.position as THREE.BufferAttribute
    const birth = trailGeo.attributes.aBirth as THREE.BufferAttribute
    for (let k = 0; k < 2; k++) {
      const i = head.current
      pos.setXYZ(i, s.position.x - Math.sin(s.rotation.y) * 1.1 * sc + (Math.random() - 0.5) * 0.3, s.position.y + 0.1 + (Math.random() - 0.5) * 0.2, s.position.z - Math.cos(s.rotation.y) * 1.1 * sc + (Math.random() - 0.5) * 0.3)
      birth.setX(i, clock.current - k * 0.005)
      head.current = (i + 1) % TRAIL
    }
    pos.needsUpdate = true
    birth.needsUpdate = true

    // Sound cues: bells now and then, a whoosh as he passes behind the tree.
    if (t > f.bells * 0.25 + 0.2) {
      f.bells++
      emitScene('santa:bells')
    }
    if (!f.whoosh && t > 0.38) {
      f.whoosh = true
      emitScene('santa:whoosh')
    }
  })

  return (
    <group ref={root} name="santa-flight" visible={false}>
      <group ref={sleigh}>
        <SantaSleigh ref={arm} />
      </group>
      {team.map((m, i) => (
        <primitive key={i} object={m.wrapper} />
      ))}
      <lineSegments geometry={harness} frustumCulled={false}>
        <lineBasicMaterial color="#D4AF72" transparent opacity={0.8} />
      </lineSegments>
      <points geometry={trailGeo} frustumCulled={false} renderOrder={9}>
        <shaderMaterial ref={trailMat} vertexShader={trailVertex} fragmentShader={trailFragment} uniforms={trailUniforms} transparent depthWrite={false} blending={THREE.AdditiveBlending} fog={false} />
      </points>
    </group>
  )
}
