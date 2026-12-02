import { Component, useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { Navbar } from './components/layout/Navbar'
import { ControlsPanel } from './components/layout/ControlsPanel'
import { GiftCard } from './components/layout/GiftCard'
import { SkipButton } from './components/layout/SkipButton'
import { SceneGestures } from './components/layout/SceneGestures'
import { CssSnow } from './components/layout/CssSnow'
import { Hero } from './sections/Hero'
import { Wonderland } from './sections/Wonderland'
import { SnowGlobe } from './sections/SnowGlobe'
import { Magic } from './sections/Magic'
import { TreeDecorator } from './sections/TreeDecorator'
import { Gifts } from './sections/Gifts'
import { Santa } from './sections/Santa'
import { Countdown } from './sections/Countdown'
import { Wishes } from './sections/Wishes'
import { Finale, Footer } from './sections/Finale'
import { useActiveSectionTracking, useCameraPath, useReducedMotionSync, useSkyAttribute, useSmoothScroll } from './hooks/useGlobalEffects'
import { hasWebGL } from './lib/webgl'
import { useWonderStore } from './store/useWonderStore'
import { useAudio } from './audio/useAudio'
import GpuWarmWorker from './lib/gpuWarm.worker?worker'
import { capTierForGpu, isSoftwareRenderer } from './quality/gpuClass'

/** Below-the-fold sections, mounted one per task after first paint (Phase 3 startup fix). */
const DEFERRED_SECTIONS: ComponentType[] = [Wonderland, SnowGlobe, Magic, TreeDecorator, Gifts, Santa, Countdown, Wishes, Finale]

/**
 * Mounts deferred sections one at a time: a rendered frame, then a fresh macrotask per section,
 * so React render + style + layout for the whole page never lands in a single long task.
 */
function useProgressiveSections() {
  const [count, setCount] = useState(0)
  const setReady = useWonderStore((s) => s.setSectionsReady)
  useEffect(() => {
    if (count >= DEFERRED_SECTIONS.length) {
      performance.mark('app:sections-ready')
      setReady(true)
      return
    }
    let t = 0
    const raf = requestAnimationFrame(() => {
      t = window.setTimeout(() => setCount((c) => c + 1), 0)
    })
    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(t)
    }
  }, [count, setReady])
  return count
}

/**
 * Resolves once a worker has opened a WebGL context (warming the GPU channel), or after 1.5 s /
 * when unsupported. Also applies the GPU-based tier cap before the scene mounts.
 */
function warmGpuChannel(): Promise<boolean> {
  // Unknown (no worker/OffscreenCanvas support): try the real canvas; the error boundary handles failure.
  if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') return Promise.resolve(true)
  return new Promise((resolve) => {
    const w = new GpuWarmWorker()
    let settled = false
    const done = (e?: MessageEvent<{ ok: boolean; renderer: string }>) => {
      if (settled) return
      settled = true
      const workerOk = e?.data ? e.data.ok : true
      const renderer = e?.data?.renderer ?? ''
      const forced = new URLSearchParams(location.search).has('quality')
      if (renderer && !forced) {
        const st = useWonderStore.getState()
        const capped = capTierForGpu(st.baseQuality, renderer)
        if (capped !== st.baseQuality) st.setBaseQuality(capped)
      }
      // Software rendering only (no GPU): the poster page beats a 3D scene drawn on the CPU (see gpuClass.ts).
      if (renderer && !forced && isSoftwareRenderer(renderer)) {
        resolve(false)
        setTimeout(() => w.terminate(), 0)
        return
      }
      // Main-thread probe, in its own task. The worker alone is not proof: WebGL can be blocked on the main
      // thread only (e.g. --disable-3d-apis). With the GPU channel already warm this costs ~20 ms, not ~40–370.
      setTimeout(() => {
        let mainOk = false
        try {
          const ctx = document.createElement('canvas').getContext('webgl2') ?? document.createElement('canvas').getContext('webgl')
          mainOk = !!ctx
          ctx?.getExtension('WEBGL_lose_context')?.loseContext()
        } catch {
          mainOk = false
        }
        // Either check failing means three would fail too: skip the 3D layer (no console errors, poster stays).
        resolve(workerOk && mainOk)
      }, 0)
      // Keep the worker (and its context) alive briefly so the channel is certainly up when three asks.
      setTimeout(() => w.terminate(), 5000)
    }
    w.onmessage = done
    w.onerror = () => done()
    setTimeout(() => done(), 1500)
  })
}

/**
 * Loads the 3D layer in two separate tasks: evaluate the chunk (three + R3F) first,
 * then mount the canvas (WebGL context creation) a frame later. They were one 260 ms task before.
 */
function useSceneComponent(enabled: boolean, onUnavailable: () => void) {
  const [Scene, setScene] = useState<ComponentType | null>(null)
  const unavailable = useRef(onUnavailable)
  unavailable.current = onUnavailable
  useEffect(() => {
    if (!enabled) return
    let alive = true
    warmGpuChannel()
      .then((ok) => {
        if (!ok) throw new Error('webgl-unavailable')
        return import('./three/SceneCanvas')
      })
      .then((m) => {
        performance.mark('scene:module')
        requestAnimationFrame(() =>
          setTimeout(() => {
            if (alive) setScene(() => m.default)
          }, 0),
        )
      })
      .catch(() => {
        // No WebGL (or the chunk failed to load): stay on the poster fallback.
        if (alive) unavailable.current()
      })
    return () => {
      alive = false
    }
  }, [enabled])
  return Scene
}

/** If the 3D layer throws (context loss, driver bug), fall back to the static poster instead of a blank page. */
class SceneBoundary extends Component<{ children: ReactNode; onError: () => void }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch() {
    this.props.onError()
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

/** Defers the 3D layer until the main thread is idle so it never competes with first paint / LCP. */
function useIdleReady(timeout = 1200) {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(() => setReady(true), { timeout })
      return () => window.cancelIdleCallback(id)
    }
    const id = setTimeout(() => setReady(true), 300)
    return () => clearTimeout(id)
  }, [timeout])
  return ready
}

/** Small, non-blocking status while the 3D world compiles. Text content stays usable underneath. */
function SceneLoadingStatus() {
  const ready = useWonderStore((s) => s.sceneReady)
  return (
    <div
      role="status"
      className={`glass pointer-events-none fixed bottom-4 left-4 z-40 flex items-center gap-2.5 rounded-pill px-4 py-2.5 text-sm text-snow transition-opacity duration-(--duration-slow) sm:bottom-6 sm:left-6 ${
        ready ? 'opacity-0' : 'opacity-100'
      }`}
    >
      <span className="size-2 animate-pulse rounded-full bg-warm" aria-hidden="true" />
      {ready ? 'The scene is ready' : 'Lighting the tree…'}
    </div>
  )
}

export default function App() {
  const [webgl, setWebgl] = useState(hasWebGL)
  const idle = useIdleReady()
  const sectionCount = useProgressiveSections()
  const sectionsReady = useWonderStore((s) => s.sectionsReady)
  // Cinematic moments (gift opening, snow globe close-up): page content steps aside so the 3D is visible.
  const sceneFocus = useWonderStore((s) => s.cameraFocus !== null)
  // 3D starts only after the page is complete and the main thread is idle.
  const SceneCanvas = useSceneComponent(webgl && idle && sectionsReady, () => setWebgl(false))
  useEffect(() => {
    performance.mark('app:mounted')
  }, [])
  useReducedMotionSync()
  useSmoothScroll()
  useActiveSectionTracking()
  useCameraPath()
  useSkyAttribute()
  useAudio()

  return (
    <>
      <a
        href="#main"
        className="fixed left-4 top-3 z-[60] -translate-y-24 rounded-pill bg-gold px-5 py-3 text-sm font-medium text-emerald-deep focus:translate-y-0"
      >
        Skip to content
      </a>

      {/* Persistent background layer: poster first (also the no-WebGL fallback), canvas on top once loaded. */}
      <div className="poster-sky fixed inset-0 z-0" aria-hidden="true" />
      {webgl && SceneCanvas && (
        <SceneBoundary onError={() => setWebgl(false)}>
          <SceneCanvas />
        </SceneBoundary>
      )}
      {webgl && <SceneLoadingStatus />}
      <CssSnow />

      <Navbar />
      {/* overflow-x: clip keeps the blurred reading scrims from widening the page on phones. */}
      <main
        id="main"
        tabIndex={-1}
        className={`relative overflow-x-clip outline-none transition-opacity duration-700 ease-(--ease-out-soft) ${sceneFocus ? 'pointer-events-none opacity-0' : 'opacity-100'}`}
      >
        <Hero />
        {DEFERRED_SECTIONS.slice(0, sectionCount).map((S, i) => (
          <S key={i} />
        ))}
      </main>
      {sectionsReady && <Footer />}
      <ControlsPanel />
      <GiftCard />
      <SkipButton />
      {webgl && <SceneGestures />}
    </>
  )
}
