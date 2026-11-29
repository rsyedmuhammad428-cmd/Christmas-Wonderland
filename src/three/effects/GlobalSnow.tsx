import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { rng } from '../lib/procedural'
import { TIERS } from '../../quality/tiers'
import { CHOREOGRAPHY } from '../../lib/choreography'
import { useWonderStore } from '../../store/useWonderStore'

/**
 * Global snowfall (§6): one Points draw call, all motion on the GPU.
 *
 *  - Each flake has a fixed world position (seed × box) plus fall/wind/sway over time, then is
 *    wrapped into a 40×24×40 box centred on the camera. Flakes stay put in world space while the
 *    camera moves (no "swimming"), yet there is always snow around the viewer, in every section.
 *  - Size, fall speed and sway come from the seed: small distant flakes drift, large near ones fall
 *    faster, and the largest show a soft six-armed shape that slowly spins.
 *  - Density = base count × user intensity × section density × runtime tier, eased, applied through
 *    the draw range (no remount, no buffer rewrite).
 *  - Cursor: flakes near the pointer are nudged aside in screen space (fine pointers only).
 */

const BOX = new THREE.Vector3(30, 20, 30)

const vertex = /* glsl */ `
  attribute vec4 aSeed;
  uniform float uTime;
  uniform vec3 uCam;
  uniform vec3 uBox;
  uniform vec2 uWind;
  uniform float uFall;
  uniform float uPixelRatio;
  uniform float uViewH;
  uniform vec2 uPointer;
  uniform float uPointerStrength;
  uniform float uAspect;
  varying float vAlpha;
  varying float vSpin;
  varying float vBig;

  void main() {
    float size = mix(0.05, 0.15, pow(aSeed.w, 2.0));       // most flakes small, a few large
    float speed = mix(0.55, 1.5, aSeed.w) * uFall;
    vec3 p = aSeed.xyz * uBox;
    p.y -= uTime * speed;
    p.xz += uWind * uTime * mix(0.6, 1.2, aSeed.w);
    float phase = aSeed.x * 37.0 + aSeed.z * 17.0;
    p.x += sin(uTime * (0.6 + aSeed.y) + phase) * 0.35;
    p.z += cos(uTime * (0.5 + aSeed.x) + phase) * 0.25;
    // Wrap into a box that follows the camera.
    p = uCam + mod(p - uCam + uBox * 0.5, uBox) - uBox * 0.5;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    float dist = -mv.z;
    gl_Position = projectionMatrix * mv;

    // Screen-space cursor push.
    if (uPointerStrength > 0.0) {
      vec2 ndc = gl_Position.xy / gl_Position.w;
      vec2 d = (ndc - uPointer) * vec2(uAspect, 1.0);
      float r = length(d);
      float push = smoothstep(0.28, 0.0, r) * 0.06 * uPointerStrength;
      ndc += (r > 0.0001 ? d / r : vec2(0.0)) * push / vec2(uAspect, 1.0);
      gl_Position.xy = ndc * gl_Position.w;
    }

    gl_PointSize = clamp(size * uViewH * uPixelRatio / max(dist, 0.1), 1.0, 70.0);
    // Fade far flakes into the night (manual fog) and very near ones so they never become blobs.
    // Very near flakes fade (they are large and drift behind text); flakes still pass in front of the camera.
    vAlpha = smoothstep(22.0, 5.0, dist) * smoothstep(0.6, 2.4, dist) * mix(0.7, 1.0, aSeed.w);
    vSpin = uTime * (0.3 + aSeed.y * 0.6) + phase;
    vBig = smoothstep(0.75, 1.0, aSeed.w) * smoothstep(9.0, 2.0, dist);
  }
`

const fragment = /* glsl */ `
  uniform float uOpacity;
  uniform vec3 uColor;
  varying float vAlpha;
  varying float vSpin;
  varying float vBig;

  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float r = length(c);
    float disc = smoothstep(0.5, 0.18, r);
    // Large near flakes: faint six-armed crystal, slowly spinning.
    float a = atan(c.y, c.x) + vSpin;
    float arms = pow(abs(cos(3.0 * a)), 10.0) * smoothstep(0.5, 0.05, r);
    float shape = mix(disc, max(disc * 0.55, arms), vBig * 0.7);
    float alpha = shape * vAlpha * uOpacity;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(uColor, alpha);
    #include <colorspace_fragment>
  }
`

export function GlobalSnow() {
  const base = useWonderStore((s) => s.baseQuality)
  const capacity = TIERS[base].snowCount
  const points = useRef<THREE.Points>(null)
  const material = useRef<THREE.ShaderMaterial>(null)
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const fine = useMemo(() => window.matchMedia('(pointer: fine)').matches, [])
  const current = useRef(0)

  const geo = useMemo(() => {
    const r = rng(1224)
    const seeds = new Float32Array(capacity * 4)
    for (let i = 0; i < seeds.length; i++) seeds[i] = r()
    const g = new THREE.BufferGeometry()
    // A position attribute is required by three; the shader positions flakes from aSeed instead.
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(capacity * 3), 3))
    g.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4))
    g.setDrawRange(0, 0)
    return g
  }, [capacity])
  useEffect(() => () => geo.dispose(), [geo])

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uCam: { value: new THREE.Vector3() },
      uBox: { value: BOX.clone() },
      uWind: { value: new THREE.Vector2(0.6, 0.15) },
      uFall: { value: 1 },
      uPixelRatio: { value: 1 },
      uViewH: { value: 800 },
      uPointer: { value: new THREE.Vector2(9, 9) },
      uPointerStrength: { value: 0 },
      uAspect: { value: 1 },
      uOpacity: { value: 0 },
      uColor: { value: new THREE.Color('#F1F4FA') },
    }),
    [],
  )

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.1)
    const st = useWonderStore.getState()
    const t = state.clock.elapsedTime
    // Mutate the material's own uniforms: R3F applies the uniforms prop as new wrapper objects,
    // so assigning .value on the memoised object would never reach the shader (found in Phase 3 testing).
    const u = material.current?.uniforms as typeof uniforms | undefined
    if (!u) return
    u.uTime.value = t
    u.uCam.value.copy(camera.position)
    // Gusting wind: slow, never jerky.
    u.uWind.value.set(0.55 + 0.35 * Math.sin(t * 0.11), 0.18 * Math.sin(t * 0.07 + 1.3))
    u.uFall.value = st.reducedMotion ? 0.35 : 1
    u.uPixelRatio.value = state.gl.getPixelRatio()
    // Projection-aware point size: viewport height / (2·tan(fov/2)).
    const fov = ((camera as THREE.PerspectiveCamera).fov ?? 42) * (Math.PI / 180)
    u.uViewH.value = size.height / (2 * Math.tan(fov / 2))
    u.uAspect.value = size.width / size.height
    const pointerOn = fine && !st.reducedMotion
    u.uPointer.value.copy(state.pointer)
    u.uPointerStrength.value += ((pointerOn ? 1 : 0) - u.uPointerStrength.value) * 0.1

    // Target flake count: base × user intensity × section density × runtime tier share × reduced motion.
    const tierShare = TIERS[st.quality].snowCount / TIERS[base].snowCount
    const target = st.snowEnabled
      ? capacity * st.snowIntensity * CHOREOGRAPHY[st.activeSection].snowDensity * Math.min(1, tierShare) * (st.reducedMotion ? 0.3 : 1)
      : 0
    current.current += (target - current.current) * (1 - Math.exp(-1.5 * delta))
    geo.setDrawRange(0, Math.round(current.current))
    // Fade in after the reveal, out when switched off.
    const wantOpacity = st.snowEnabled && st.sceneReady ? 1 : 0
    u.uOpacity.value += (wantOpacity - u.uOpacity.value) * (1 - Math.exp(-2 * delta))
    if (points.current) points.current.visible = u.uOpacity.value > 0.01 && current.current > 1
  })

  return (
    <points ref={points} name="global-snow" geometry={geo} frustumCulled={false} renderOrder={5}>
      <shaderMaterial ref={material} vertexShader={vertex} fragmentShader={fragment} uniforms={uniforms} transparent depthWrite={false} fog={false} />
    </points>
  )
}
