import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Billboard } from '@react-three/drei'
import * as THREE from 'three'
import { getGlowTexture, rng } from '../lib/procedural'
import { SKY_PRESETS } from '../../theme/tokens'
import { useWonderStore } from '../../store/useWonderStore'

export const MOON_DIR = new THREE.Vector3(-0.38, 0.5, -0.78).normalize()

const skyVertex = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`
const skyFragment = /* glsl */ `
  uniform vec3 zenith;
  uniform vec3 horizon;
  uniform vec3 fogColor;
  uniform vec3 moonDir;
  uniform vec3 moonColor;
  varying vec3 vDir;
  void main() {
    vec3 d = normalize(vDir);
    float h = clamp(d.y, -1.0, 1.0);
    // Below/at the horizon the dome matches the fog so ground and sky meet without a seam.
    vec3 col = mix(fogColor, horizon, smoothstep(-0.02, 0.08, h));
    col = mix(col, zenith, smoothstep(0.05, 0.75, h));
    // Wide, faint moon haze.
    float m = max(dot(d, moonDir), 0.0);
    col += moonColor * pow(m, 24.0) * 0.18;
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

/** Gradient dome + moon haze. Follows the camera so it can never be reached. */
function SkyDome() {
  const mesh = useRef<THREE.Mesh>(null)
  const uniforms = useMemo(
    () => ({
      zenith: { value: new THREE.Color(SKY_PRESETS.night.zenith) },
      horizon: { value: new THREE.Color(SKY_PRESETS.night.horizon) },
      fogColor: { value: new THREE.Color(SKY_PRESETS.night.fog) },
      moonDir: { value: MOON_DIR.clone() },
      moonColor: { value: new THREE.Color(SKY_PRESETS.night.moonColor) },
    }),
    [],
  )
  const tmp = useMemo(() => new THREE.Color(), [])
  useFrame((state, delta) => {
    const p = SKY_PRESETS[useWonderStore.getState().sky]
    const k = 1 - Math.exp(-2.5 * Math.min(delta, 0.1))
    uniforms.zenith.value.lerp(tmp.set(p.zenith), k)
    uniforms.horizon.value.lerp(tmp.set(p.horizon), k)
    uniforms.fogColor.value.lerp(tmp.set(p.fog), k)
    uniforms.moonColor.value.lerp(tmp.set(p.moonColor), k)
    mesh.current?.position.copy(state.camera.position)
  })
  return (
    <mesh ref={mesh} renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[180, 32, 16]} />
      <shaderMaterial
        vertexShader={skyVertex}
        fragmentShader={skyFragment}
        uniforms={uniforms}
        side={THREE.BackSide}
        depthWrite={false}
        fog={false}
      />
    </mesh>
  )
}

/** Two star layers: many faint, a few bright. Round via the shared glow sprite. */
function Stars() {
  const faint = useRef<THREE.PointsMaterial>(null)
  const bright = useRef<THREE.PointsMaterial>(null)
  const group = useRef<THREE.Group>(null)
  const [geoFaint, geoBright] = useMemo(() => {
    const make = (n: number, seed: number) => {
      const r = rng(seed)
      const pos = new Float32Array(n * 3)
      for (let i = 0; i < n; i++) {
        const theta = r() * Math.PI * 2
        const y = 0.06 + Math.pow(r(), 0.8) * 0.94 // above the horizon
        const rad = Math.sqrt(1 - y * y)
        pos.set([Math.cos(theta) * rad * 150, y * 150, Math.sin(theta) * rad * 150], i * 3)
      }
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
      return g
    }
    return [make(1800, 11), make(140, 12)]
  }, [])
  useEffect(
    () => () => {
      geoFaint.dispose()
      geoBright.dispose()
    },
    [geoFaint, geoBright],
  )
  useFrame((state, delta) => {
    const { sky, reducedMotion } = useWonderStore.getState()
    const o = SKY_PRESETS[sky].starOpacity
    const k = 1 - Math.exp(-2 * Math.min(delta, 0.1))
    if (faint.current) faint.current.opacity += (o * 0.75 - faint.current.opacity) * k
    if (bright.current) {
      const tw = reducedMotion ? 1 : 0.85 + 0.15 * Math.sin(state.clock.elapsedTime * 0.9)
      bright.current.opacity += (o * tw - bright.current.opacity) * k
    }
    if (group.current) {
      group.current.position.copy(state.camera.position)
      if (!reducedMotion) group.current.rotation.y += delta * 0.003
    }
  })
  const tex = getGlowTexture()
  return (
    <group ref={group}>
      <points geometry={geoFaint} frustumCulled={false}>
        <pointsMaterial ref={faint} map={tex} color="#F5F1E8" size={0.9} sizeAttenuation transparent opacity={0.6} depthWrite={false} fog={false} blending={THREE.AdditiveBlending} />
      </points>
      <points geometry={geoBright} frustumCulled={false}>
        <pointsMaterial ref={bright} map={tex} color="#FFF4DC" size={2.6} sizeAttenuation transparent opacity={0.9} depthWrite={false} fog={false} blending={THREE.AdditiveBlending} />
      </points>
    </group>
  )
}

function Moon() {
  const group = useRef<THREE.Group>(null)
  useFrame((state) => {
    group.current?.position.copy(state.camera.position).addScaledVector(MOON_DIR, 140)
  })
  return (
    <group ref={group}>
      <Billboard>
        <mesh>
          <circleGeometry args={[3.2, 40]} />
          <meshBasicMaterial color="#F3EEDF" fog={false} toneMapped={false} />
        </mesh>
        <sprite scale={26} position={[0, 0, -0.1]}>
          <spriteMaterial map={getGlowTexture()} color="#B9CBEA" transparent opacity={0.35} depthWrite={false} fog={false} blending={THREE.AdditiveBlending} />
        </sprite>
      </Billboard>
    </group>
  )
}

export function Sky() {
  return (
    <>
      <SkyDome />
      <Stars />
      <Moon />
    </>
  )
}
