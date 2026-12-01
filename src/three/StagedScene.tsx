import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'

export interface SceneStage {
  name: string
  node: ReactNode
  /** Stage 0 (lights, fog, environment) must stay visible so later stages compile against the final lighting. */
  visibleWhileCompiling?: boolean
}

/**
 * Builds the scene one stage per task instead of all at once (Phase 3 fix for the startup freeze).
 *
 *  1. React mounts the stage's subtree (geometry is generated in useMemo during this task).
 *  2. The stage stays hidden while `gl.compileAsync` compiles its shaders. With
 *     KHR_parallel_shader_compile the driver compiles off the main thread and three only polls.
 *  3. The stage becomes visible, then the next stage is scheduled after a frame plus a macrotask,
 *     so each stage's work lands in its own task, with rendering in between.
 *
 * Each stage leaves `stage:<name>:ready` in performance marks for measurement.
 */
/**
 * When a post-processing composer is active, the scene renders into an offscreen linear target with
 * tone mapping off, and three keys shader programs on that (output colour space, tone mapping).
 * Compiling against the canvas would produce the wrong programs and force a synchronous recompile at
 * first draw (measured: ~250 ms per stage). So compile with an equivalent target bound.
 */
let compileTarget: THREE.WebGLRenderTarget | null = null
const getCompileTarget = () => (compileTarget ??= new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }))
let offscreenCompile = false

/**
 * For content that appears after its stage (e.g. a GLB that finishes loading later): compile it
 * asynchronously with the same render-target setup the stages use, before it is first drawn.
 */
export function compileLate(gl: THREE.WebGLRenderer, object: THREE.Object3D, camera: THREE.Camera, scene: THREE.Scene) {
  const previous = gl.getRenderTarget()
  if (offscreenCompile) gl.setRenderTarget(getCompileTarget())
  const pending = gl.compileAsync(object, camera, scene)
  if (offscreenCompile) gl.setRenderTarget(previous)
  return pending
}

function effectivelyVisible(o: THREE.Object3D) {
  for (let n: THREE.Object3D | null = o; n; n = n.parent) if (!n.visible) return false
  return true
}

/** Spare layer used only for the duration of a warm draw. */
const WARM_LAYER = 31

/**
 * Phase 5 fix for a first-appearance stutter. Compiling is not the whole cost: on ANGLE (Chrome on
 * Windows) a program's first real draw still blocks. Measured on the Santa flight: `getProgramInfoLog`
 * took 177 ms inside its first frame, which, with the scroll-scrubbed camera, landed mid-sweep.
 *
 * So draw `subject` once, hidden, into a 1×1 target set up exactly like the real frames: the subject
 * forced visible and unculled, the scene's lit lights included (the light count is part of every
 * program's key) and nothing else drawn (a camera layer selects them). All flags are restored after.
 * A/B on this machine: removes the 133–150 ms Santa stall. Warming the *whole* scene at startup was
 * also tried and dropped: it cost a 220–250 ms task during loading for no other measurable gain.
 */
export function warmDraw(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, subject: THREE.Object3D) {
  const t0 = performance.now()
  const shown: THREE.Object3D[] = []
  const unculled: THREE.Object3D[] = []
  const layered: THREE.Object3D[] = []
  const darkLights: THREE.Object3D[] = []
  const tag = (o: THREE.Object3D) => {
    if (!o.layers.isEnabled(WARM_LAYER)) {
      o.layers.enable(WARM_LAYER)
      layered.push(o)
    }
  }
  scene.traverse((o) => {
    if (!(o as THREE.Light).isLight || !o.visible) return
    if (effectivelyVisible(o)) tag(o)
    else darkLights.push(o) // stays dark even if the path below makes its parent visible
  })
  for (let n: THREE.Object3D | null = subject; n; n = n.parent) {
    if (!n.visible) {
      n.visible = true
      shown.push(n)
    }
  }
  subject.traverse((o) => {
    if ((o as THREE.Light).isLight) return
    if (!o.visible) {
      o.visible = true
      shown.push(o)
    }
    if (o.frustumCulled) {
      o.frustumCulled = false
      unculled.push(o)
    }
    tag(o)
  })
  darkLights.forEach((l) => (l.visible = false))

  const mask = camera.layers.mask
  camera.layers.set(WARM_LAYER)
  const previous = gl.getRenderTarget()
  if (offscreenCompile) {
    gl.setRenderTarget(getCompileTarget())
    gl.render(scene, camera)
  } else {
    // No composer: real frames go to the canvas, so warm there too, touching a single pixel
    // (the next frame repaints the whole canvas).
    const size = gl.getSize(new THREE.Vector2())
    gl.setRenderTarget(null)
    gl.setScissorTest(true)
    gl.setScissor(0, 0, 1, 1)
    gl.setViewport(0, 0, 1, 1)
    gl.render(scene, camera)
    gl.setScissorTest(false)
    gl.setViewport(0, 0, size.x, size.y)
  }
  gl.setRenderTarget(previous)
  camera.layers.mask = mask

  shown.forEach((o) => (o.visible = false))
  unculled.forEach((o) => (o.frustumCulled = true))
  layered.forEach((o) => o.layers.disable(WARM_LAYER))
  darkLights.forEach((l) => (l.visible = true))
  performance.measure('scene:warm-draw', { start: t0, end: performance.now() })
}

function Stage({ name, hide, offscreen, onReady, children }: { name: string; hide: boolean; offscreen: boolean; onReady: () => void; children: ReactNode }) {
  const ref = useRef<THREE.Group>(null)
  const gl = useThree((s) => s.gl)
  const camera = useThree((s) => s.camera)
  const scene = useThree((s) => s.scene)
  const done = useRef(onReady)
  done.current = onReady

  useLayoutEffect(() => {
    if (hide && ref.current) ref.current.visible = false
  }, [hide])

  useEffect(() => {
    const g = ref.current
    if (!g) return
    let cancelled = false
    performance.mark(`stage:${name}:mounted`)
    const t0 = performance.now()
    const previous = gl.getRenderTarget()
    if (offscreen) gl.setRenderTarget(getCompileTarget())
    const pending = gl.compileAsync(g, camera, scene) // program parameters are captured synchronously here
    if (offscreen) gl.setRenderTarget(previous)
    performance.measure(`stage:${name}:compile-sync`, { start: t0, end: performance.now() })
    pending.then(() => {
      if (cancelled) return
      g.visible = true
      // Static shadow casters: refresh the shadow map once per stage instead of every frame.
      if (gl.shadowMap.enabled) gl.shadowMap.needsUpdate = true
      performance.mark(`stage:${name}:ready`)
      done.current()
    })
    return () => {
      cancelled = true
    }
    // Compile once per mount; camera/scene/gl are stable for the canvas lifetime.
  }, [name, gl, camera, scene, offscreen])

  return <group ref={ref}>{children}</group>
}

export function StagedScene({ stages, onAllReady, offscreen = false }: { stages: SceneStage[]; onAllReady: () => void; offscreen?: boolean }) {
  offscreenCompile = offscreen
  const [mounted, setMounted] = useState(1)
  const readyCount = useRef(0)
  const all = useRef(onAllReady)
  all.current = onAllReady

  const stageReady = (index: number) => {
    if (index + 1 <= readyCount.current) return
    readyCount.current = index + 1
    if (index + 1 >= stages.length) {
      // Two more frames so the last stage has actually been drawn before the reveal starts.
      requestAnimationFrame(() => requestAnimationFrame(() => all.current()))
      return
    }
    // Yield: one rendered frame, then a fresh macrotask for the next stage.
    requestAnimationFrame(() => setTimeout(() => setMounted((m) => Math.max(m, index + 2)), 0))
  }

  useEffect(() => {
    performance.mark('stage:start')
  }, [])

  return (
    <>
      {stages.slice(0, mounted).map((s, i) => (
        <Stage key={s.name} name={s.name} hide={!s.visibleWhileCompiling} offscreen={offscreen} onReady={() => stageReady(i)}>
          {s.node}
        </Stage>
      ))}
    </>
  )
}
