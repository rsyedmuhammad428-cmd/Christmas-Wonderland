import { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { CHOREOGRAPHY } from '../../lib/choreography'
import { useWonderStore } from '../../store/useWonderStore'
import { santaPosition } from '../santa/SantaFlight'

/** Where the camera waits before the reveal; it dollies in from here once the scene is ready. */
export const INTRO_CAMERA: [number, number, number] = [-3, 5.5, 30]

/**
 * Eases the camera toward the active section's shot (Phase 5 swaps this for ScrollTrigger scrubbing).
 *  - Wide screens: pans sideways by `shot.lateral` so the subject sits opposite the text column.
 *  - Portrait screens: pulls back so the whole tree fits, and lifts it above the bottom-anchored text.
 *  - Fine pointers: subtle parallax. Reduced motion: no parallax, cuts instead of sweeps.
 * All per-frame work mutates the camera directly (r3f skill: perf-never-set-state-in-useframe).
 */
export function CameraRig() {
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const look = useMemo(() => new THREE.Vector3(0, 2.4, 0), [])
  const goalPos = useMemo(() => new THREE.Vector3(), [])
  const goalLook = useMemo(() => new THREE.Vector3(), [])
  const right = useMemo(() => new THREE.Vector3(), [])
  const offset = useMemo(() => new THREE.Vector3(), [])
  const parallax = useRef(new THREE.Vector2())
  const fine = useMemo(() => window.matchMedia('(pointer: fine)').matches, [])
  const started = useRef(false)

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.1)
    const st = useWonderStore.getState()
    if (!st.sceneReady) {
      camera.position.set(...INTRO_CAMERA)
      camera.lookAt(look)
      return
    }
    const shot = CHOREOGRAPHY[st.activeSection]
    goalPos.set(...shot.camera)
    goalLook.set(...shot.target)

    const aspect = size.width / size.height
    const focus = st.cameraFocus
    if (focus) {
      // A feature asked for a close-up (gift opening, snow globe): use it instead of the section shot.
      goalPos.set(...focus.pos)
      goalLook.set(...focus.look)
      if (aspect < 1) {
        // Portrait: back off a little so the subject and its effects fit the narrow frame.
        offset.subVectors(goalPos, goalLook).multiplyScalar(1.45)
        goalPos.copy(goalLook).add(offset)
      }
    } else if (aspect < 1 && shot.portrait) {
      goalPos.set(...shot.portrait.camera)
      goalLook.set(...shot.portrait.target)
    } else if (aspect < 1) {
      // Portrait: back the camera off along its view line, and aim lower so the tree rides higher.
      const pull = THREE.MathUtils.clamp(1.15 / aspect, 1, 2.2)
      offset.subVectors(goalPos, goalLook).multiplyScalar(pull)
      goalPos.copy(goalLook).add(offset)
      goalLook.y -= (pull - 1) * 3.4
      goalPos.y -= (pull - 1) * 0.4
    } else if (shot.lateral !== 0) {
      // Wide: pan sideways. Positive lateral = subject appears right of centre.
      const strength = THREE.MathUtils.clamp((aspect - 1) / 0.6, 0, 1)
      right.subVectors(goalLook, goalPos).cross(camera.up).normalize()
      goalPos.addScaledVector(right, -shot.lateral * strength)
      goalLook.addScaledVector(right, -shot.lateral * strength)
    }

    if (fine && !st.reducedMotion) {
      const kp = 1 - Math.exp(-3 * delta)
      parallax.current.x += (state.pointer.x - parallax.current.x) * kp
      parallax.current.y += (state.pointer.y - parallax.current.y) * kp
      right.subVectors(goalLook, goalPos).cross(camera.up).normalize()
      goalPos.addScaledVector(right, parallax.current.x * 0.45)
      goalPos.y += parallax.current.y * 0.25
    }

    // Santa section during a flight: aim at the sleigh so it stays in view (the camera position keeps its shot).
    if (st.santaFlying && st.activeSection === 'santa' && !focus) {
      goalLook.lerp(santaPosition, aspect < 1 ? 0.92 : 0.55) // phones: narrow frame, follow closely
      if (aspect < 1) {
        // Phones show the scene only in the top ~half (the stage above the card): aim below the sleigh
        // so it sits in the middle of that stage, not at the bottom edge behind the hint.
        const dist = goalPos.distanceTo(goalLook)
        const halfH = Math.tan((((camera as THREE.PerspectiveCamera).fov ?? 42) * Math.PI) / 360) * dist
        goalLook.y -= halfH * 0.45
      }
    }

    // Slower, more cinematic easing for the first approach; brisker between sections afterwards.
    const rate = started.current ? 1.7 : 0.9
    const k = st.reducedMotion ? 1 : 1 - Math.exp(-rate * delta)
    camera.position.lerp(goalPos, k)
    look.lerp(goalLook, k)
    camera.lookAt(look)
    if (!started.current && camera.position.distanceTo(goalPos) < 0.6) started.current = true
  })
  return null
}
