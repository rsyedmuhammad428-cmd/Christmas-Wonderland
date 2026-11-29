import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { getGlowTexture, rng } from '../lib/procedural'
import { useWonderStore } from '../../store/useWonderStore'

/**
 * Fireflies of light (§5.8): small warm lights drifting between the pines around the clearing.
 * One additive Points draw call; every light wanders on its own slow Lissajous path in the vertex
 * shader and pulses gently (smooth sine, never an on/off blink). Hidden on the low runtime tier.
 */

const COUNT = { low: 30, medium: 60, high: 100 } as const

const vertex = /* glsl */ `
  attribute vec4 aSeed;
  uniform float uTime;
  uniform float uViewH;
  uniform float uPixelRatio;
  varying float vAlpha;

  void main() {
    float t = uTime;
    vec3 base = position;
    float ph = aSeed.x * 6.2831;
    // Slow wandering path, ~1.5 m each way.
    vec3 p = base + vec3(
      sin(t * (0.13 + aSeed.y * 0.12) + ph) * 1.6,
      sin(t * (0.21 + aSeed.z * 0.15) + ph * 1.7) * 0.45,
      cos(t * (0.11 + aSeed.w * 0.1) + ph * 0.6) * 1.4
    );
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    float dist = -mv.z;
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(0.12 * uViewH * uPixelRatio / max(dist, 0.5), 2.0, 18.0);
    // Gentle pulse + distance fade.
    float pulse = 0.35 + 0.65 * smoothstep(-0.4, 1.0, sin(t * (0.5 + aSeed.w * 0.6) + ph * 3.0));
    vAlpha = pulse * smoothstep(34.0, 10.0, dist) * smoothstep(0.8, 2.5, dist);
  }
`

const fragment = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vAlpha;
  void main() {
    // Tight bright core with a soft halo (the shared glow sprite is broad, so sharpen it).
    float g = pow(texture2D(uMap, gl_PointCoord).r, 2.4) * 1.6;
    float a = g * vAlpha * uOpacity;
    if (a < 0.004) discard;
    gl_FragColor = vec4(uColor * a, 1.0);
    #include <colorspace_fragment>
  }
`

export function Fireflies() {
  const base = useWonderStore((s) => s.baseQuality)
  const count = COUNT[base]
  const points = useRef<THREE.Points>(null)
  const material = useRef<THREE.ShaderMaterial>(null)
  const size = useThree((s) => s.size)
  const camera = useThree((s) => s.camera)

  const geo = useMemo(() => {
    const r = rng(512)
    const pos = new Float32Array(count * 3)
    const seed = new Float32Array(count * 4)
    for (let i = 0; i < count; i++) {
      // A ring between the tree and the forest edge, plus a few out by the far pines.
      const a = r() * Math.PI * 2
      const rad = 3.5 + Math.pow(r(), 0.8) * 13
      pos.set([Math.cos(a) * rad, 0.6 + r() * 2.6, Math.sin(a) * rad - 1], i * 3)
      seed.set([r(), r(), r(), r()], i * 4)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4))
    return g
  }, [count])
  useEffect(() => () => geo.dispose(), [geo])

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uViewH: { value: 800 },
      uPixelRatio: { value: 1 },
      uMap: { value: getGlowTexture() },
      uColor: { value: new THREE.Color('#FFD58A') },
      uOpacity: { value: 0 },
    }),
    [],
  )
  const clock = useRef(0)

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.1)
    const u = material.current?.uniforms as typeof uniforms | undefined
    if (!u) return
    const st = useWonderStore.getState()
    clock.current += delta * (st.reducedMotion ? 0.12 : 1)
    u.uTime.value = clock.current
    u.uPixelRatio.value = state.gl.getPixelRatio()
    const fov = ((camera as THREE.PerspectiveCamera).fov ?? 42) * (Math.PI / 180)
    u.uViewH.value = size.height / (2 * Math.tan(fov / 2))
    const want = st.sceneReady && st.quality !== 'low' ? 1 : 0
    u.uOpacity.value += (want - u.uOpacity.value) * (1 - Math.exp(-1.5 * delta))
    if (points.current) points.current.visible = u.uOpacity.value > 0.01
  })

  return (
    <points ref={points} name="fireflies" geometry={geo} frustumCulled={false} renderOrder={6}>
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
