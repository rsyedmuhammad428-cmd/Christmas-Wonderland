import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { getGlowTexture, rng } from '../lib/procedural'
import { useWonderStore } from '../../store/useWonderStore'

/**
 * Golden bursts (§5.8): one shared one-shot particle system, triggered at a world position by any
 * feature (gift opening now; snow globe, ornament placement later).
 *  - First half of the particles: a radial burst that arcs out and falls back under gravity (~1.3 s).
 *  - Second half: slow motes rising and swaying upward (~3.2 s), the "rising particles" step.
 * One Points draw call; everything is computed in the vertex shader from a per-particle seed.
 * A new trigger simply restarts it at the new origin.
 */

const COUNT = 220
let trigger: ((origin: THREE.Vector3, scale?: number) => void) | null = null

/** Start a burst at `origin` (world space). No-op until the system has mounted. */
export function triggerBurst(origin: THREE.Vector3, scale = 1) {
  trigger?.(origin, scale)
}

const vertex = /* glsl */ `
  attribute vec4 aSeed;   // x,y,z: direction seed, w: kind (<0.5 burst, >=0.5 rising mote)
  uniform float uTime;
  uniform float uStart;
  uniform vec3 uOrigin;
  uniform float uScale;
  uniform float uViewH;
  uniform float uPixelRatio;
  varying float vAlpha;
  void main() {
    float age = uTime - uStart;
    vec3 p = uOrigin;
    float alpha = 0.0;
    float size = 0.06;
    if (aSeed.w < 0.5) {
      // Burst: random direction biased upward, outward speed, gravity.
      vec3 dir = normalize(vec3(aSeed.x * 2.0 - 1.0, aSeed.y * 1.2 + 0.25, aSeed.z * 2.0 - 1.0));
      float speed = (1.4 + aSeed.y * 1.6) * uScale;
      float t = clamp(age, 0.0, 1.4);
      p += dir * speed * t + vec3(0.0, -1.6 * t * t, 0.0) * uScale;
      alpha = (age >= 0.0 && age < 1.4) ? pow(1.0 - age / 1.4, 1.4) : 0.0;
      size = mix(0.075, 0.03, clamp(age / 1.4, 0.0, 1.0));
    } else {
      // Rising motes: start after the burst begins, drift up with a gentle sway.
      float t = age - 0.25 - aSeed.y * 0.6;
      float life = 3.2;
      float u = clamp(t / life, 0.0, 1.0);
      float ang = aSeed.x * 6.2831;
      float r = (0.15 + aSeed.z * 0.45) * uScale;
      p += vec3(cos(ang + t * 0.8) * r, t * (0.55 + aSeed.z * 0.4) * uScale, sin(ang + t * 0.8) * r);
      alpha = (t >= 0.0 && t < life) ? smoothstep(0.0, 0.15, u) * (1.0 - u) : 0.0;
      size = 0.045;
    }
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(size * uViewH * uPixelRatio / max(-mv.z, 0.3), 1.0, 40.0);
    vAlpha = alpha;
  }
`

const fragment = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uColor;
  varying float vAlpha;
  void main() {
    float g = pow(texture2D(uMap, gl_PointCoord).r, 1.6);
    float a = g * vAlpha;
    if (a < 0.004) discard;
    gl_FragColor = vec4(uColor * a * 1.6, 1.0); // above the bloom threshold: these should glow
    #include <colorspace_fragment>
  }
`

export function MagicBurst() {
  const points = useRef<THREE.Points>(null)
  const material = useRef<THREE.ShaderMaterial>(null)
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const clock = useRef(0)
  const active = useRef(false)

  const geo = useMemo(() => {
    const r = rng(2512)
    const seed = new Float32Array(COUNT * 4)
    for (let i = 0; i < COUNT; i++) seed.set([r(), r(), r(), i < COUNT * 0.55 ? 0 : 1], i * 4)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3))
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4))
    return g
  }, [])
  useEffect(() => () => geo.dispose(), [geo])

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uStart: { value: -100 },
      uOrigin: { value: new THREE.Vector3() },
      uScale: { value: 1 },
      uViewH: { value: 800 },
      uPixelRatio: { value: 1 },
      uMap: { value: getGlowTexture() },
      uColor: { value: new THREE.Color('#FFD98F') },
    }),
    [],
  )

  useEffect(() => {
    trigger = (origin, scale = 1) => {
      const u = material.current?.uniforms as typeof uniforms | undefined
      if (!u) return
      // Reduced motion: no burst at all (the gift still opens and glows).
      if (useWonderStore.getState().reducedMotion) return
      u.uOrigin.value.copy(origin)
      u.uScale.value = scale
      u.uStart.value = clock.current
      active.current = true
    }
    return () => {
      trigger = null
    }
  }, [uniforms])

  useFrame((state, delta) => {
    clock.current += Math.min(delta, 0.1)
    const u = material.current?.uniforms as typeof uniforms | undefined
    if (!u || !points.current) return
    u.uTime.value = clock.current
    // Only draw while a burst is alive (~4.5 s): zero cost otherwise.
    if (active.current && clock.current - u.uStart.value > 4.6) active.current = false
    points.current.visible = active.current
    if (!active.current) return
    u.uPixelRatio.value = state.gl.getPixelRatio()
    const fov = ((camera as THREE.PerspectiveCamera).fov ?? 42) * (Math.PI / 180)
    u.uViewH.value = size.height / (2 * Math.tan(fov / 2))
  })

  return (
    <points ref={points} name="magic-burst" geometry={geo} frustumCulled={false} renderOrder={11}>
      <shaderMaterial
        ref={material}
        vertexShader={vertex}
        fragmentShader={fragment}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        fog={false}
      />
    </points>
  )
}
