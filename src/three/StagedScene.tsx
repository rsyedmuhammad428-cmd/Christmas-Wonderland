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
