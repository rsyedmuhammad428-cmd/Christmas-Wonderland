import { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { CHOREOGRAPHY } from '../../lib/choreography'
import { getNavTarget, readCameraPath } from '../../lib/cameraPath'
import type { SectionId } from '../../lib/sections'
import { useWonderStore } from '../../store/useWonderStore'
import { santaPosition } from '../santa/SantaFlight'

/** Where the camera waits before the reveal; it dollies in from here once the scene is ready. */
export const INTRO_CAMERA: [number, number, number] = [-3, 5.5, 30]

const _off = new THREE.Vector3()
const _right = new THREE.Vector3()
const UP = new THREE.Vector3(0, 1, 0)

/**
 * A section's framed shot for this screen shape, written into outPos/outLook.
 *  - Portrait with an authored phone shot: use it.
 *  - Portrait without one: pull back so the whole tree fits, and aim lower so it rides above the card.
 *  - Wide: pan sideways by `shot.lateral` so the subject sits opposite the text column.
 */
function framedShot(id: SectionId, aspect: number, outPos: THREE.Vector3, outLook: THREE.Vector3) {
  const shot = CHOREOGRAPHY[id]
  outPos.set(...shot.camera)
  outLook.set(...shot.target)
  if (aspect < 1 && shot.portrait) {
    outPos.set(...shot.portrait.camera)
    outLook.set(...shot.portrait.target)
  } else if (aspect < 1) {
    const pull = THREE.MathUtils.clamp(1.15 / aspect, 1, 2.2)
    _off.subVectors(outPos, outLook).multiplyScalar(pull)
    outPos.copy(outLook).add(_off)
    outLook.y -= (pull - 1) * 3.4
    outPos.y -= (pull - 1) * 0.4
  } else if (shot.lateral !== 0) {
    const strength = THREE.MathUtils.clamp((aspect - 1) / 0.6, 0, 1)
    _right.subVectors(outLook, outPos).cross(UP).normalize()
    outPos.addScaledVector(_right, -shot.lateral * strength)
    outLook.addScaledVector(_right, -shot.lateral * strength)
  }
}

/**
 * Phase 5 camera: scroll-scrubbed choreography.
 *  - Scrolling: the goal comes from `readCameraPath()` (ScrollTrigger boundary progress). Between two
 *    shots the camera travels on a shallow crane arc (rises and eases back mid-move) instead of a
 *    straight line, so every section change reads as one continuous camera move.
 *  - Navbar jumps: straight to the destination shot (no flight through every section on the way).
 *  - Feature close-ups (`cameraFocus`) and the Santa follow override the path, as before.
 *  - Reduced motion: no sweeps. The shot cuts at the boundary's midpoint, no parallax.
 * A light damping on top smooths stepped (native, unsmoothed) wheel input.
 * All per-frame work mutates the camera directly (r3f skill: perf-never-set-state-in-useframe).
 */
export function CameraRig() {
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const look = useMemo(() => new THREE.Vector3(0, 2.4, 0), [])
  const goalPos = useMemo(() => new THREE.Vector3(), [])
  const goalLook = useMemo(() => new THREE.Vector3(), [])
  const bPos = useMemo(() => new THREE.Vector3(), [])
  const bLook = useMemo(() => new THREE.Vector3(), [])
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
    const aspect = size.width / size.height
    const focus = st.cameraFocus
    const nav = getNavTarget()
    let travelling = false

    if (focus) {
      // A feature asked for a close-up (gift opening, snow globe): use it instead of the section shot.
      goalPos.set(...focus.pos)
      goalLook.set(...focus.look)
      if (aspect < 1) {
        // Portrait: back off a little so the subject and its effects fit the narrow frame.
        offset.subVectors(goalPos, goalLook).multiplyScalar(1.45)
        goalPos.copy(goalLook).add(offset)
      }
    } else if (nav) {
      framedShot(nav, aspect, goalPos, goalLook)
      travelling = true
    } else {
      const path = readCameraPath()
      let t = path.t
      if (st.reducedMotion) t = t < 0.5 ? 0 : 1
      framedShot(path.from, aspect, goalPos, goalLook)
      if (t > 0) {
        framedShot(path.to, aspect, bPos, bLook)
        // Crane arc: lift and pull back in the middle of the move, proportional to the distance travelled.
        const travel = goalPos.distanceTo(bPos)
        const arc = Math.sin(Math.PI * t)
        goalPos.lerp(bPos, t)
        goalLook.lerp(bLook, t)
        offset.subVectors(goalPos, goalLook).normalize()
        goalPos.addScaledVector(offset, arc * travel * 0.12)
        goalPos.y += arc * Math.min(2.2, travel * 0.14)
      }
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

    // Slower, more cinematic easing for the first approach and for navbar jumps. While scrubbing, the
    // scroll position already paces the move, so the rig only smooths it (≈ ScrollTrigger scrub: 0.3 s).
    const rate = !started.current ? 0.9 : travelling || focus ? 1.7 : 3.2
    const k = st.reducedMotion ? 1 : 1 - Math.exp(-rate * delta)
    camera.position.lerp(goalPos, k)
    look.lerp(goalLook, k)
    camera.lookAt(look)
    if (!started.current && camera.position.distanceTo(goalPos) < 0.6) started.current = true
  })
  return null
}
