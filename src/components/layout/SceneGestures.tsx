import { useEffect } from 'react'
import { useWonderStore } from '../../store/useWonderStore'
import { blocksScene, setSceneDragging } from '../../lib/scenePointer'
import type { SectionId } from '../../lib/sections'

/** Sections where the tree is in frame, so a sideways swipe turning it makes sense. */
const SPIN_SECTIONS: SectionId[] = ['home', 'magic', 'tree', 'gifts', 'countdown', 'finale']
const RAD_PER_PX = 0.009

/**
 * Swipe sideways on open stage area (touch or mouse drag) to spin the tree.
 *  - Starts only on "empty" page (not text, controls or cards): blocksScene().
 *  - Direction lock: a mostly-vertical move is left to the browser for scrolling; a mostly-horizontal
 *    one becomes a spin. The phone stage windows use touch-action: pan-y so the browser hands us
 *    horizontal moves instead of panning.
 *  - Release keeps a little momentum (none under reduced motion).
 * Keyboard/button alternative: "Turn the tree" in the decorator panel (§9).
 */
export function SceneGestures() {
  useEffect(() => {
    let id: number | null = null
    let x0 = 0
    let y0 = 0
    let lastX = 0
    let lastT = 0
    let velocity = 0 // rad per ms
    let mode: 'undecided' | 'spin' | 'scroll' = 'undecided'
    let inertia = 0

    const enabled = () => {
      const st = useWonderStore.getState()
      return st.sceneReady && !st.cameraFocus && SPIN_SECTIONS.includes(st.activeSection)
    }

    const down = (e: PointerEvent) => {
      if (id !== null || (e.pointerType === 'mouse' && e.button !== 0)) return
      if (!enabled() || blocksScene(e)) return
      cancelAnimationFrame(inertia)
      id = e.pointerId
      x0 = lastX = e.clientX
      y0 = e.clientY
      lastT = performance.now()
      velocity = 0
      mode = 'undecided'
    }
    const move = (e: PointerEvent) => {
      if (e.pointerId !== id) return
      const dx = e.clientX - x0
      const dy = e.clientY - y0
      if (mode === 'undecided') {
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) mode = 'scroll'
        else if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) {
          mode = 'spin'
          setSceneDragging(true)
        }
      }
      if (mode !== 'spin') return
      const now = performance.now()
      const step = (e.clientX - lastX) * RAD_PER_PX
      useWonderStore.getState().spinTree(step)
      velocity = step / Math.max(1, now - lastT)
      lastX = e.clientX
      lastT = now
      if (e.pointerType === 'mouse') e.preventDefault() // no text selection while dragging
    }
    const up = (e: PointerEvent) => {
      if (e.pointerId !== id) return
      id = null
      if (mode !== 'spin') return
      setSceneDragging(false)
      if (useWonderStore.getState().reducedMotion) return
      // Momentum: decays over ~0.6 s.
      let v = Math.max(-0.02, Math.min(0.02, velocity)) * 16
      const tick = () => {
        v *= 0.9
        if (Math.abs(v) < 0.0005) return
        useWonderStore.getState().spinTree(v)
        inertia = requestAnimationFrame(tick)
      }
      inertia = requestAnimationFrame(tick)
    }

    window.addEventListener('pointerdown', down, { passive: true })
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up, { passive: true })
    window.addEventListener('pointercancel', up, { passive: true })
    return () => {
      cancelAnimationFrame(inertia)
      window.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
  }, [])
  return null
}
