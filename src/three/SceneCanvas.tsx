import { Suspense, useEffect, useMemo } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { Sparkles } from '@react-three/drei'
import { gsap } from 'gsap'
import * as THREE from 'three'
import { useWonderStore } from '../store/useWonderStore'
import { TIERS, type QualityTier } from '../quality/tiers'
import { CameraRig, INTRO_CAMERA } from './rig/CameraRig'
import { Sky } from './env/Sky'
import { Ground, Mountains, Pines } from './env/Terrain'
import { Lighting, Reflections } from './env/Lighting'
import { TreeBody } from './tree/TreeBody'
import { DecorOrnaments, UserOrnaments } from './tree/Ornaments'
import { FairyLights } from './tree/FairyLights'
import { BAUBLE_COUNT, GoldenSparkles, LIGHT_COUNT, Topper } from './tree/ChristmasTree'
import { GiftBoxes } from './gifts/GiftBoxes'
import { TreeSpin } from './tree/TreeSpin'
import { SnowGlobe3D } from './village/SnowGlobe3D'
import { Village } from './village/Village'
import { SantaFlight } from './santa/SantaFlight'
import { StagedScene, type SceneStage } from './StagedScene'
import { AdaptiveQuality } from './AdaptiveQuality'
import { GlobalSnow } from './effects/GlobalSnow'
import { Aurora } from './effects/Aurora'
import { Fireflies } from './effects/Fireflies'
import { ArmAntialias, ArmBloom, PostFx } from './effects/PostFx'
import { CursorTrail } from './effects/CursorTrail'
import { MagicBurst } from './effects/MagicBurst'

/**
 * The one persistent WebGL canvas (ARCHITECTURE.md §2).
 * The world is built in stages (StagedScene) so no single main-thread task blocks for long.
 */

/** Advances R3F from gsap.ticker: one rAF for Lenis, ScrollTrigger and WebGL. */
function TickerDriver() {
  const advance = useThree((s) => s.advance)
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  useEffect(() => {
    // With frameloop="never", R3F derives delta from this timestamp (seconds); gsap's `time` is exactly that.
    const tick = (time: number) => advance(time)
    gsap.ticker.add(tick)
    // Debug handle for measurement scripts (?debug in the URL only).
    if (new URLSearchParams(location.search).has('debug'))
      (window as unknown as { __wonder: unknown }).__wonder = { gl, scene, camera, store: useWonderStore, THREE }
    return () => gsap.ticker.remove(tick)
  }, [advance, gl, scene, camera])
  return null
}

/** Ambient floating sparkles. Hidden (not unmounted) when adaptive quality drops to low. */
function AmbientSparkles({ count }: { count: number }) {
  const reduced = useWonderStore((s) => s.reducedMotion)
  const low = useWonderStore((s) => s.quality === 'low')
  return <Sparkles visible={!low} count={count} scale={[16, 7, 12]} position={[0, 3.5, 0]} size={2.2} speed={reduced ? 0 : 0.22} color="#FFDFA3" opacity={0.55} noise={1} />
}

function buildStages(base: QualityTier): SceneStage[] {
  const tier = TIERS[base]
  return [
    // Lights, fog and environment first, and visible: every later material compiles against the final light setup.
    // Lights, fog and (on medium/high) the post-processing composer first: all of them change shader programs.
    { name: 'lighting', node: <>{tier.postprocessing ? <PostFx /> : null}<Lighting /></>, visibleWhileCompiling: true },
    // Six cube-face renders + a small sync compile: its own task, still before any glossy material appears.
    { name: 'reflections', node: <Reflections />, visibleWhileCompiling: true },
    ...(tier.postprocessing ? [{ name: 'bloom', node: <ArmBloom />, visibleWhileCompiling: true }] : []),
    { name: 'sky', node: <Sky /> },
    ...(base === 'medium' ? [{ name: 'antialias', node: <ArmAntialias />, visibleWhileCompiling: true }] : []),
    { name: 'terrain', node: <><Mountains /><Ground quality={base} /></> },
    { name: 'pines', node: <Pines quality={base} /> },
    { name: 'tree', node: <TreeSpin><TreeBody quality={base} /></TreeSpin> },
    { name: 'ornaments', node: <TreeSpin><DecorOrnaments count={BAUBLE_COUNT[base]} /><UserOrnaments /></TreeSpin> },
    { name: 'tree-lights', node: <TreeSpin><FairyLights count={LIGHT_COUNT[base]} /><Topper /><GoldenSparkles count={Math.round(tier.sparkles * 0.4)} /></TreeSpin> },
    { name: 'gifts', node: <><GiftBoxes /><MagicBurst /></> },
    { name: 'village', node: <Village /> },
    { name: 'snowglobe', node: <SnowGlobe3D /> },
    // The reindeer GLB loads asynchronously; SantaFlight compiles its own shaders once it arrives.
    { name: 'santa', node: <Suspense fallback={null}><SantaFlight /></Suspense> },
    { name: 'ambient', node: <AmbientSparkles count={Math.round(tier.sparkles * 0.35)} /> },
    { name: 'snow', node: <GlobalSnow /> },
    { name: 'aurora', node: <Aurora /> },
    { name: 'fireflies', node: <Fireflies /> },
    { name: 'cursor-trail', node: <CursorTrail /> },
  ]
}

export default function SceneCanvas() {
  // Mark once per mount (not per render) to time WebGL context creation on its own.
  useMemo(() => performance.mark('scene:canvas-mount'), [])
  const base = useWonderStore((s) => s.baseQuality)
  const renderDpr = useWonderStore((s) => s.renderDpr)
  const ready = useWonderStore((s) => s.sceneReady)
  const reduced = useWonderStore((s) => s.reducedMotion)
  // ?aa=0|1 overrides MSAA for A/B measurement. MSAA is a context attribute, so it follows the fixed base tier.
  const aaParam = new URLSearchParams(location.search).get('aa')
  // With the composer (medium/high), MSAA happens inside it; the canvas's own antialias would be wasted work.
  const aa = aaParam === null ? TIERS[base].antialias && !TIERS[base].postprocessing : aaParam === '1'
  const stages = useMemo(() => buildStages(base), [base])

  useEffect(() => {
    useWonderStore.getState().setWebglActive(true)
    return () => {
      const s = useWonderStore.getState()
      s.setWebglActive(false)
      s.setSceneReady(false)
    }
  }, [])

  return (
    <div
      className="fixed inset-0 z-0 transition-opacity ease-(--ease-out-soft)"
      style={{ opacity: ready ? 1 : 0, transitionDuration: reduced ? '200ms' : '1800ms', pointerEvents: 'none' }}
      aria-hidden="true"
    >
      <Canvas
        frameloop="never"
        dpr={renderDpr}
        // Shadow maps only on the high base tier. Casters are static, so the map renders once per stage, not per frame.
        shadows={TIERS[base].shadows}
        gl={{ antialias: aa, powerPreference: 'high-performance' }}
        camera={{ position: INTRO_CAMERA, fov: 42, near: 0.1, far: 400 }}
        // Pointer events are computed from #root, so hovering ornaments works even though the
        // DOM sits on top of the canvas. The canvas itself never captures clicks or scrolling.
        eventSource={document.getElementById('root')!}
        eventPrefix="client"
        style={{ pointerEvents: 'none' }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping
          gl.shadowMap.autoUpdate = false
          performance.mark('scene:context')
          performance.measure('scene:context-creation', 'scene:canvas-mount', 'scene:context')
        }}
      >
        <TickerDriver />
        <CameraRig />
        <AdaptiveQuality />
        <StagedScene
          stages={stages}
          offscreen={TIERS[base].postprocessing}
          onAllReady={() => {
            performance.mark('scene:ready')
            useWonderStore.getState().setSceneReady(true)
          }}
        />
      </Canvas>
    </div>
  )
}
