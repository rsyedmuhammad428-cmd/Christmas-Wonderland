import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { LIGHTING_MODES, SKY_PRESETS } from '../../theme/tokens'
import { CHOREOGRAPHY } from '../../lib/choreography'
import { useWonderStore } from '../../store/useWonderStore'

/**
 * Aurora: soft green-and-gold curtains low over the northern mountains (§5.3, §5.8).
 * One open cylinder segment drawn from the inside, additive, following the camera like the sky.
 * Brightness = sky preset × the section's lighting mode (strongest in the Magic and Wishes shots).
 * Motion is slow drift only (no flashing); reduced motion slows it to a near-still glow.
 */

const vertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const fragment = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  varying vec2 vUv;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
    return v;
  }

  void main() {
    float x = vUv.x;
    float y = vUv.y;
    float t = uTime;
    // Two ribbons whose height wanders along the arc.
    float n1 = fbm(vec2(x * 3.0 + t * 0.015, t * 0.02));
    float n2 = fbm(vec2(x * 2.2 - t * 0.012 + 7.3, t * 0.017 + 3.1));
    float band1 = exp(-pow((y - (0.32 + 0.28 * n1)) * 4.2, 2.0));
    float band2 = exp(-pow((y - (0.55 + 0.22 * n2)) * 5.5, 2.0)) * 0.6;
    // Vertical curtain rays, moving slowly sideways.
    float rays = 0.55 + 0.45 * fbm(vec2(x * 60.0 + n1 * 6.0, y * 1.5 - t * 0.05));
    // Fade out at the ends of the arc, the top, and into the horizon.
    float edges = smoothstep(0.0, 0.18, x) * smoothstep(1.0, 0.82, x) * smoothstep(0.0, 0.12, y) * smoothstep(1.0, 0.6, y);
    float a = (band1 + band2) * rays * edges * uIntensity;
    // Green low, gold toward the upper fringe.
    vec3 col = mix(uColorA, uColorB * 0.7, smoothstep(0.45, 0.9, y + n2 * 0.15));
    gl_FragColor = vec4(col * a, 1.0);
    #include <colorspace_fragment>
  }
`

export function Aurora() {
  const mesh = useRef<THREE.Mesh>(null)
  const material = useRef<THREE.ShaderMaterial>(null)
  const geo = useMemo(() => {
    // 150° arc centred on -Z (north, behind the tree), radius inside the sky dome (180).
    const g = new THREE.CylinderGeometry(165, 165, 70, 72, 1, true, Math.PI * 0.58, Math.PI * 0.84)
    g.translate(0, 42, 0)
    return g
  }, [])
  useEffect(() => () => geo.dispose(), [geo])

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uIntensity: { value: 0 },
      uColorA: { value: new THREE.Color(SKY_PRESETS.night.aurora.a) },
      uColorB: { value: new THREE.Color(SKY_PRESETS.night.aurora.b) },
    }),
    [],
  )
  const tmp = useMemo(() => new THREE.Color(), [])
  const clock = useRef(0)

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.1)
    // Mutate the material's own uniforms (see GlobalSnow for why).
    const u = material.current?.uniforms as typeof uniforms | undefined
    if (!u) return
    const st = useWonderStore.getState()
    const preset = SKY_PRESETS[st.sky].aurora
    const mode = LIGHTING_MODES[CHOREOGRAPHY[st.activeSection].lighting]
    clock.current += delta * (st.reducedMotion ? 0.15 : 1)
    u.uTime.value = clock.current
    const k = 1 - Math.exp(-1.2 * delta)
    const target = st.sceneReady ? preset.intensity * mode.aurora : 0
    u.uIntensity.value += (target - u.uIntensity.value) * k
    u.uColorA.value.lerp(tmp.set(preset.a), k)
    u.uColorB.value.lerp(tmp.set(preset.b), k)
    if (mesh.current) {
      mesh.current.position.copy(state.camera.position)
      mesh.current.visible = u.uIntensity.value > 0.005
    }
  })

  return (
    <mesh ref={mesh} name="aurora" geometry={geo} renderOrder={-5} frustumCulled={false}>
      <shaderMaterial
        ref={material}
        vertexShader={vertex}
        fragmentShader={fragment}
        uniforms={uniforms}
        side={THREE.BackSide}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        fog={false}
      />
    </mesh>
  )
}
