import { useRef, type ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import type * as THREE from 'three'
import { useWonderStore } from '../../store/useWonderStore'

/**
 * Wraps each tree build stage (boughs, ornaments, lights) so the whole tree turns together.
 * Eases toward store.treeSpin (set by swipes on the stage or the Turn buttons). Reduced motion: snaps.
 * Everything placed on the tree uses tree-local coordinates, so ornaments turn with their branches.
 */
export function TreeSpin({ children }: { children: ReactNode }) {
  const group = useRef<THREE.Group>(null)
  useFrame((_, delta) => {
    const g = group.current
    if (!g) return
    const { treeSpin, reducedMotion } = useWonderStore.getState()
    const k = reducedMotion ? 1 : 1 - Math.exp(-7 * Math.min(delta, 0.1))
    g.rotation.y += (treeSpin - g.rotation.y) * k
  })
  return (
    <group ref={group} name="tree-spin">
      {children}
    </group>
  )
}
