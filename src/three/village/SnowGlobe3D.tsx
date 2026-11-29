import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { gsap } from 'gsap'
import * as THREE from 'three'
import { useWonderStore } from '../../store/useWonderStore'
import { blocksScene, setSceneCursor, wasSceneDrag } from '../../lib/scenePointer'
import { emitScene } from '../../lib/sceneEvents'
import { triggerBurst } from '../effects/MagicBurst'
import { groundHeight } from '../env/Terrain'
import { rng } from '../lib/procedural'

/** Where the globe stands (keep in sync with the 'snowglobe' shot in lib/choreography.ts). */
export const GLOBE_POS = new THREE.Vector3(8.6, 0, 8.2)
const R = 0.5 // glass radius
const STUMP_H = 0.55
const BASE_H = 0.2
const CENTER_Y = STUMP_H + BASE_H + R * 0.94

const snowVertex = /* glsl */ `
  attribute vec4 aSeed;
  uniform float uTime;
  uniform float uAgit;
  uniform float uSwirl;
  uniform float uViewH;
  uniform float uPixelRatio;
  varying float vAlpha;
  void main() {
    float Rin = 0.43;
    vec3 p0 = position;
    float ang = atan(p0.z, p0.x) + uSwirl * (0.6 + aSeed.x);
    float rad = length(p0.xz);
    float speed = 0.045 + aSeed.y * 0.05;
    // Calm: slow fall, wrapping top to bottom. Shaken: lifted and swirling.
    float y = mod(p0.y + Rin - uTime * speed, 2.0 * Rin) - Rin;
    y = mix(y, p0.y * 0.8 + sin(uTime * 2.3 + aSeed.z * 6.2831) * 0.16 + 0.08, uAgit);
    vec3 p = vec3(cos(ang) * rad * (1.0 + 0.12 * uAgit * sin(uTime * 3.0 + aSeed.w * 6.0)), y, sin(ang) * rad);
    float l = length(p);
    if (l > Rin) p *= Rin / l;
    p.y = max(p.y, -0.15);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(0.016 * uViewH * uPixelRatio / max(-mv.z, 0.2), 1.0, 10.0);
    vAlpha = 0.65 + 0.35 * aSeed.w;
  }
`
const snowFragment = /* glsl */ `
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.15, d) * vAlpha;
    if (a < 0.02) discard;
    gl_FragColor = vec4(vec3(0.96, 0.97, 1.0), a);
    #include <colorspace_fragment>
  }
`

const RIM_VERTEX = /* glsl */ `
  varying vec3 vN;
  varying vec3 vV;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal);
    vV = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`
const RIM_FRAGMENT = /* glsl */ `
  varying vec3 vN;
  varying vec3 vV;
  void main() {
    float rim = pow(1.0 - max(dot(normalize(vN), normalize(vV)), 0.0), 3.0);
    gl_FragColor = vec4(vec3(0.78, 0.86, 0.95) * rim * 0.55, 1.0);
    #include <colorspace_fragment>
  }
`

/** Miniature village under the glass: a tiny tree, three cottages with lit windows. */
function Miniature() {
  const cottages = useMemo(
    () =>
      [0, 1, 2].map((i) => {
        const a = (i / 3) * Math.PI * 2 + 0.5
        return { x: Math.cos(a) * 0.25, z: Math.sin(a) * 0.25, rot: -a + Math.PI / 2, color: ['#7A5238', '#8C6A4E', '#6E4A3A'][i] }
      }),
    [],
  )
  // Snowy pyramid roof (4-sided cone turned 45°), sitting on the 0.12 × 0.09 body.
  const roofGeo = useMemo(() => new THREE.ConeGeometry(0.085, 0.06, 4).rotateY(Math.PI / 4).scale(1, 1, 0.8).translate(0, 0.03, 0), [])
  useEffect(() => () => roofGeo.dispose(), [roofGeo])
  return (
    <group position-y={-0.17}>
      {/* Snowy floor */}
      <mesh rotation-x={-Math.PI / 2} position-y={0.001}>
        <circleGeometry args={[0.45, 32]} />
        <meshLambertMaterial color="#F2F5FA" />
      </mesh>
      {/* Tiny tree */}
      {[0, 1, 2].map((i) => (
        <mesh key={i} position-y={0.07 + i * 0.055}>
          <coneGeometry args={[0.07 - i * 0.017, 0.09, 7]} />
          <meshLambertMaterial color={['#0F4A36', '#155C43', '#1D6B4E'][i]} emissive={['#0A3424', '#0E3F2E', '#145036'][i]} flatShading />
        </mesh>
      ))}
      <mesh position-y={0.235}>
        <octahedronGeometry args={[0.014]} />
        <meshBasicMaterial color={new THREE.Color('#FFDFA3').multiplyScalar(1.8)} toneMapped={false} />
      </mesh>
      {cottages.map((c, i) => (
        <group key={i} position={[c.x, 0, c.z]} rotation-y={c.rot}>
          <mesh position-y={0.04}>
            <boxGeometry args={[0.12, 0.08, 0.09]} />
            <meshLambertMaterial color={c.color} emissive={c.color} emissiveIntensity={0.45} />
          </mesh>
          <mesh geometry={roofGeo} position-y={0.08}>
            <meshLambertMaterial color="#EEF2F8" emissive="#6A7486" />
          </mesh>
          {/* Lit window (bright enough for bloom) */}
          <mesh position={[0, 0.04, 0.0455]}>
            <planeGeometry args={[0.03, 0.025]} />
            <meshBasicMaterial color={new THREE.Color('#FFD58A').multiplyScalar(1.7)} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

export function SnowGlobe3D() {
  const root = useRef<THREE.Group>(null)
  const globe = useRef<THREE.Group>(null)
  const inner = useRef<THREE.Group>(null)
  const snowMat = useRef<THREE.ShaderMaterial>(null)
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const agit = useRef({ v: 0 })
  const swirl = useRef(0)
  const clock = useRef(0)
  const y0 = useMemo(() => groundHeight(GLOBE_POS.x, GLOBE_POS.z), [])

  const snowGeo = useMemo(() => {
    const r = rng(77777)
    const n = 220
    const pos = new Float32Array(n * 3)
    const seed = new Float32Array(n * 4)
    for (let i = 0; i < n; i++) {
      // Uniform-ish inside the sphere
      let x = 0
      let y = 0
      let z = 0
      do {
        x = r() * 2 - 1
        y = r() * 2 - 1
        z = r() * 2 - 1
      } while (x * x + y * y + z * z > 1)
      pos.set([x * 0.42, y * 0.42, z * 0.42], i * 3)
      seed.set([r(), r(), r(), r()], i * 4)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4))
    return g
  }, [])
  useEffect(() => () => snowGeo.dispose(), [snowGeo])

  const baseGeo = useMemo(() => {
    const profile = [
      [0.0, 0.0],
      [0.52, 0.0],
      [0.5, 0.06],
      [0.44, 0.1],
      [0.46, 0.16],
      [0.4, BASE_H],
      [0.0, BASE_H],
    ].map(([x, y]) => new THREE.Vector2(x, y))
    return new THREE.LatheGeometry(profile, 40)
  }, [])
  useEffect(() => () => baseGeo.dispose(), [baseGeo])

  const uniforms = useMemo(
    () => ({ uTime: { value: 0 }, uAgit: { value: 0 }, uSwirl: { value: 0 }, uViewH: { value: 800 }, uPixelRatio: { value: 1 } }),
    [],
  )

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.1)
    const reduced = useWonderStore.getState().reducedMotion
    clock.current += delta * (reduced ? 0.4 : 1)
    swirl.current += agit.current.v * delta * 4
    const u = snowMat.current?.uniforms as typeof uniforms | undefined
    if (u) {
      u.uTime.value = clock.current
      u.uAgit.value = agit.current.v
      u.uSwirl.value = swirl.current
      u.uPixelRatio.value = state.gl.getPixelRatio()
      const fov = ((camera as THREE.PerspectiveCamera).fov ?? 42) * (Math.PI / 180)
      u.uViewH.value = size.height / (2 * Math.tan(fov / 2))
    }
    // Idle: the miniature turns very slowly.
    if (inner.current && !reduced) inner.current.rotation.y += delta * 0.05
  })

  // Shake sequence (§5.7): wobble → snow surges and swirls → sparkles → gentle turn → camera zoom → eased return.
  useEffect(() => {
    const centre = new THREE.Vector3()
    const dir = new THREE.Vector3()
    let tl: gsap.core.Timeline | null = null
    const play = () => {
      const g = globe.current
      const inn = inner.current
      const st = useWonderStore.getState()
      if (!g || !inn || !st.sceneReady) return
      tl?.kill()
      st.lockInteraction()
      emitScene('globe:shake')
      // Centre of the glass sphere (the group origin is the bottom of the base).
      g.getWorldPosition(centre)
      centre.y += BASE_H + R * 0.94
      let released = false
      const release = () => {
        if (released) return
        released = true
        const s2 = useWonderStore.getState()
        s2.setCameraFocus(null)
        if (s2.interactionLocks > 0) s2.unlockInteraction()
      }
      if (st.reducedMotion) {
        tl = gsap.timeline({ onComplete: release })
        tl.to(agit.current, { v: 0.45, duration: 0.6, ease: 'sine.out' }).to(agit.current, { v: 0, duration: 2.4, ease: 'sine.inOut' })
        return
      }
      dir.set(camera.position.x - centre.x, 0, camera.position.z - centre.z).normalize()
      // Whole globe in frame, slightly from above so the miniature village is visible.
      st.setCameraFocus({
        pos: [centre.x + dir.x * 2.7, centre.y + 0.75, centre.z + dir.z * 2.7],
        look: [centre.x, centre.y - 0.15, centre.z],
        kind: 'globe',
      })
      const wobble = (z: number) => ({ z, duration: 0.09, ease: 'sine.inOut' })
      tl = gsap.timeline({ onComplete: release })
      tl.to(g.rotation, wobble(0.2))
        .to(g.rotation, wobble(-0.2))
        .to(g.rotation, wobble(0.16))
        .to(g.rotation, wobble(-0.16))
        .to(g.rotation, wobble(0.1))
        .to(g.rotation, { z: 0, duration: 0.25, ease: 'power2.out' })
        .to(agit.current, { v: 1, duration: 0.3, ease: 'power2.out' }, 0.05)
        .call(() => triggerBurst(centre.clone().add(new THREE.Vector3(0, -R * 0.15, 0)), 0.12), undefined, 0.35)
        .to(inn.rotation, { y: `+=${Math.PI * 0.6}`, duration: 3.2, ease: 'sine.inOut' }, 0.2)
        .to(agit.current, { v: 0, duration: 3.6, ease: 'sine.inOut' }, 1.1)
    }
    const unsub = useWonderStore.subscribe(
      (s) => s.globeShakeRequest,
      () => play(),
    )
    // Skip button / Escape: jump to the end (snow settled, camera released).
    const unsubSkip = useWonderStore.subscribe(
      (s) => s.skipRequest,
      () => {
        if (tl?.isActive()) tl.progress(1)
      },
    )
    return () => {
      unsub()
      unsubSkip()
      tl?.kill()
    }
  }, [camera])

  const onOver = (e: ThreeEvent<PointerEvent>) => {
    if (blocksScene(e.nativeEvent)) return
    e.stopPropagation()
    setSceneCursor(true)
  }
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (blocksScene(e.nativeEvent) || wasSceneDrag()) return
    e.stopPropagation()
    useWonderStore.getState().requestGlobeShake()
  }

  return (
    <group ref={root} name="snow-globe" position={[GLOBE_POS.x, y0, GLOBE_POS.z]} onPointerOver={onOver} onPointerOut={() => setSceneCursor(false)} onClick={onClick}>
      {/* Tree stump with a snow cap */}
      <mesh position-y={STUMP_H / 2}>
        <cylinderGeometry args={[0.42, 0.52, STUMP_H, 9]} />
        {/* Faceted bark with a faint warm emissive: the moon lights it from behind, and adding a light would recompile every material. */}
        <meshLambertMaterial color="#8A6142" emissive="#3A2414" flatShading />
      </mesh>
      <mesh position-y={STUMP_H + 0.012}>
        <cylinderGeometry args={[0.45, 0.43, 0.04, 18]} />
        <meshLambertMaterial color="#EEF2F8" />
      </mesh>
      <group ref={globe} position-y={STUMP_H}>
        {/* Carved wooden base with a gold ring. No environment reflection here: on this
            shape the reflection cube's light panels showed up as floating bright rectangles. */}
        <mesh geometry={baseGeo}>
          <meshPhongMaterial color="#4A2C1C" emissive="#1A0E08" specular="#6B4A30" shininess={30} />
        </mesh>
        <mesh position-y={BASE_H * 0.55} rotation-x={Math.PI / 2}>
          <torusGeometry args={[0.455, 0.018, 8, 48]} />
          <meshPhongMaterial color="#D4AF72" emissive="#3A2A10" specular="#FFE2A8" shininess={80} />
        </mesh>
        <group position-y={BASE_H + R * 0.94}>
          <group ref={inner}>
            <Miniature />
          </group>
          <points geometry={snowGeo} frustumCulled={false} renderOrder={4}>
            <shaderMaterial ref={snowMat} vertexShader={snowVertex} fragmentShader={snowFragment} uniforms={uniforms} transparent depthWrite={false} />
          </points>
          {/* Fresnel rim so the sphere reads as glass from any angle (additive, no lighting cost). */}
          <mesh renderOrder={6}>
            <sphereGeometry args={[R * 1.002, 40, 28]} />
            <shaderMaterial
              vertexShader={RIM_VERTEX}
              fragmentShader={RIM_FRAGMENT}
              transparent
              depthWrite={false}
              blending={THREE.AdditiveBlending}
            />
          </mesh>
          {/* Glass: reflective, almost clear; drawn after the contents */}
          <mesh renderOrder={5}>
            <sphereGeometry args={[R, 40, 28]} />
            {/* No env reflection on the globe: the reflection cube's bright panels showed up as floating cards. The rim reads as glass. */}
            <meshPhongMaterial color="#DDE8F2" specular="#FFFFFF" shininess={140} transparent opacity={0.1} depthWrite={false} />
          </mesh>
        </group>
      </group>
    </group>
  )
}

export const GLOBE_CENTER_Y = CENTER_Y
