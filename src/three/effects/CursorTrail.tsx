import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { getGlowTexture } from '../lib/procedural'
import { useWonderStore } from '../../store/useWonderStore'

/**
 * Cursor trail (§5.8): a faint line of gold dust following the pointer.
 *
 *  - Ring buffer of 140 motes in one additive Points draw call. New motes are placed along the
 *    pointer's path, 4 units in front of the camera; only the freshly written slots are uploaded.
 *  - Each mote fades and drifts down over ~0.9 s in the vertex shader (no per-mote JS per frame).
 *  - Fine pointers only, never under reduced motion. It renders inside the canvas, i.e. behind all
 *    page content, so it can never cover text or controls.
 */

const COUNT = 140
const LIFE = 0.9
const DEPTH = 4
const SPACING = 0.025 // world units between motes along the path

const vertex = /* glsl */ `
  attribute float aBirth;
  attribute float aSeed;
  uniform float uTime;
  uniform float uViewH;
  uniform float uPixelRatio;
  varying float vAlpha;
  void main() {
    float age = uTime - aBirth;
    float life = clamp(age / ${LIFE.toFixed(2)}, 0.0, 1.0);
    vec3 p = position;
    p.y -= age * 0.18;
    p.x += sin(aSeed * 40.0 + age * 3.0) * 0.02 * life;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float size = mix(0.05, 0.015, life) * (0.7 + aSeed * 0.6);
    gl_PointSize = clamp(size * uViewH * uPixelRatio / max(-mv.z, 0.5), 1.0, 24.0);
    vAlpha = (age < 0.0 || age > ${LIFE.toFixed(2)}) ? 0.0 : pow(1.0 - life, 1.6) * (0.55 + 0.45 * aSeed);
  }
`

const fragment = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uColor;
  varying float vAlpha;
  void main() {
    float g = pow(texture2D(uMap, gl_PointCoord).r, 1.8);
    float a = g * vAlpha;
    if (a < 0.004) discard;
    gl_FragColor = vec4(uColor * a * 0.75, 1.0); // stays under the bloom threshold: faint dust, not a glowing streak
    #include <colorspace_fragment>
  }
`

export function CursorTrail() {
  const points = useRef<THREE.Points>(null)
  const material = useRef<THREE.ShaderMaterial>(null)
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const fine = useMemo(() => window.matchMedia('(pointer: fine)').matches, [])
  const head = useRef(0)
  const last = useRef<THREE.Vector3 | null>(null)
  const lastPointer = useRef(new THREE.Vector2(99, 99))
  const tmp = useMemo(() => ({ ndc: new THREE.Vector3(), dir: new THREE.Vector3(), p: new THREE.Vector3(), step: new THREE.Vector3() }), [])

  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const pos = new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3)
    const birth = new THREE.BufferAttribute(new Float32Array(COUNT).fill(-100), 1)
    const seed = new THREE.BufferAttribute(Float32Array.from({ length: COUNT }, (_, i) => ((i * 0.618034) % 1)), 1)
    pos.setUsage(THREE.DynamicDrawUsage)
    birth.setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('position', pos)
    g.setAttribute('aBirth', birth)
    g.setAttribute('aSeed', seed)
    return g
  }, [])
  useEffect(() => () => geo.dispose(), [geo])

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uViewH: { value: 800 },
      uPixelRatio: { value: 1 },
      uMap: { value: getGlowTexture() },
      uColor: { value: new THREE.Color('#F2CF8A') },
    }),
    [],
  )

  useFrame((state) => {
    const u = material.current?.uniforms as typeof uniforms | undefined
    if (!u || !points.current) return
    const st = useWonderStore.getState()
    const enabled = fine && !st.reducedMotion && st.sceneReady
    points.current.visible = enabled
    if (!enabled) return
    const t = state.clock.elapsedTime
    u.uTime.value = t
    u.uPixelRatio.value = state.gl.getPixelRatio()
    const fov = ((camera as THREE.PerspectiveCamera).fov ?? 42) * (Math.PI / 180)
    u.uViewH.value = size.height / (2 * Math.tan(fov / 2))

    // Only spawn when the pointer actually moved (R3F updates state.pointer from #root's pointermove).
    if (state.pointer.distanceTo(lastPointer.current) < 0.002) {
      last.current = null
      return
    }
    lastPointer.current.copy(state.pointer)
    // Point on the view ray through the pointer, DEPTH units in front of the camera.
    tmp.ndc.set(state.pointer.x, state.pointer.y, 0.5).unproject(camera)
    tmp.dir.subVectors(tmp.ndc, camera.position).normalize()
    tmp.p.copy(camera.position).addScaledVector(tmp.dir, DEPTH)

    const pos = geo.attributes.position as THREE.BufferAttribute
    const birth = geo.attributes.aBirth as THREE.BufferAttribute
    const from = last.current ?? tmp.p
    const dist = from.distanceTo(tmp.p)
    const n = Math.min(20, Math.max(1, Math.floor(dist / SPACING)))
    const start = head.current
    for (let i = 1; i <= n; i++) {
      tmp.step.lerpVectors(from, tmp.p, i / n)
      const k = head.current
      pos.setXYZ(k, tmp.step.x, tmp.step.y, tmp.step.z)
      birth.setX(k, t - (n - i) * 0.004)
      head.current = (k + 1) % COUNT
    }
    // Upload only the slots written this frame (one or two contiguous ranges in the ring).
    pos.clearUpdateRanges()
    birth.clearUpdateRanges()
    const end = start + n
    if (end <= COUNT) {
      pos.addUpdateRange(start * 3, n * 3)
      birth.addUpdateRange(start, n)
    } else {
      pos.addUpdateRange(start * 3, (COUNT - start) * 3)
      pos.addUpdateRange(0, (end - COUNT) * 3)
      birth.addUpdateRange(start, COUNT - start)
      birth.addUpdateRange(0, end - COUNT)
    }
    pos.needsUpdate = true
    birth.needsUpdate = true
    last.current = (last.current ?? new THREE.Vector3()).copy(tmp.p)
  })

  return (
    <points ref={points} name="cursor-trail" geometry={geo} frustumCulled={false} renderOrder={10}>
      <shaderMaterial
        ref={material}
        vertexShader={vertex}
        fragmentShader={fragment}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        depthTest={false}
        blending={THREE.AdditiveBlending}
        fog={false}
      />
    </points>
  )
}
