import * as THREE from 'three'

/**
 * Reflection cube for the glossy materials (baubles, gold, ribbons).
 *
 * Why not drei <Environment> / scene.environment: in three r187 any Standard material, and any
 * Lambert/Phong material *without* an explicit envMap, runs a synchronous PMREM prefilter the first
 * time it compiles. On the test laptop that was a single 415 ms main-thread task (measured).
 * Phong + an explicit cube envMap uses the cube directly: no PMREM, no long task.
 *
 * The cube is rendered once (64 px faces) from four emissive panels: the same warm key,
 * cool moonlight, overhead ring and green ground bounce the Phase 2 Lightformers used.
 */
let target: THREE.WebGLCubeRenderTarget | null = null

export function getEnvCube(): THREE.CubeTexture {
  if (!target) {
    target = new THREE.WebGLCubeRenderTarget(64, { type: THREE.HalfFloatType, generateMipmaps: false })
    target.texture.colorSpace = THREE.LinearSRGBColorSpace
  }
  return target.texture
}

export function renderEnvCube(gl: THREE.WebGLRenderer) {
  getEnvCube()
  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#0B1626')
  const panel = (color: string, intensity: number, w: number, h: number, pos: [number, number, number], lookAt: [number, number, number] = [0, 0, 0]) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide, toneMapped: false }),
    )
    m.position.set(...pos)
    m.lookAt(...lookAt)
    scene.add(m)
  }
  panel('#FFDFA3', 3, 6, 3, [3, 4, 5])
  panel('#B9CBEA', 1.6, 8, 4, [-6, 5, -3])
  panel('#FFE8C2', 2, 5, 5, [0, 8, 0])
  panel('#0F3D2E', 0.8, 20, 20, [0, -3, 0])
  const cam = new THREE.CubeCamera(0.1, 50, target!)
  cam.update(gl, scene)
  scene.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose()
      ;(o.material as THREE.Material).dispose()
    }
  })
}
