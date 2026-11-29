import * as THREE from 'three'
import { getEnvCube } from './envCube'

/**
 * Phong presets for everything glossy. Phong + an explicit cube envMap avoids three's synchronous
 * PMREM step (see envCube.ts), and is cheaper per pixel than MeshStandardMaterial
 * on the integrated GPUs we measure on.
 * Reflections are *added* (AddOperation) so base colours stay true instead of being multiplied toward the dark sky.
 */
export const glass = () => ({
  specular: new THREE.Color('#FFFFFF'),
  shininess: 110,
  envMap: getEnvCube(),
  combine: THREE.AddOperation,
  reflectivity: 0.22,
})

export const gold = () => ({
  specular: new THREE.Color('#FFE2A8'),
  shininess: 70,
  envMap: getEnvCube(),
  combine: THREE.AddOperation,
  reflectivity: 0.2,
})

export const satin = () => ({
  specular: new THREE.Color('#9A9A9A'),
  shininess: 55,
  envMap: getEnvCube(),
  combine: THREE.AddOperation,
  reflectivity: 0.12,
})

export const paper = () => ({
  specular: new THREE.Color('#2A2A2A'),
  shininess: 18,
})
