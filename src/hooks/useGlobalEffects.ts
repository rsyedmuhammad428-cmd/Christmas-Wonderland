import { useEffect } from 'react'
import { useWonderStore } from '../store/useWonderStore'
import { SECTION_IDS, type SectionId } from '../lib/sections'
import { startSmoothScroll, stopSmoothScroll, scrollToSection } from '../lib/scroll'
import { applyCssTokens } from '../theme/tokens'
import { createCameraPath } from '../lib/cameraPath'

/** Mirrors prefers-reduced-motion into the store so 3D/GSAP systems can read it without React. */
export function useReducedMotionSync() {
  const set = useWonderStore((s) => s.setReducedMotion)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const apply = () => set(mq.matches)
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [set])
}

/** Lenis lifecycle; restarts with instant scrolling when reduced motion is on. */
export function useSmoothScroll() {
  const reduced = useWonderStore((s) => s.reducedMotion)
  const sectionsReady = useWonderStore((s) => s.sectionsReady)
  useEffect(() => {
    startSmoothScroll(reduced)
    return stopSmoothScroll
  }, [reduced])
  // Honour a deep link like /#gifts once every section exists and layout has settled.
  useEffect(() => {
    if (!sectionsReady) return
    const hash = window.location.hash.slice(1)
    if (hash && (SECTION_IDS as readonly string[]).includes(hash)) {
      requestAnimationFrame(() => scrollToSection(hash, { immediate: true }))
    }
  }, [sectionsReady])
}

/** Active section = the one crossing the viewport's centre line. */
export function useActiveSectionTracking() {
  const setActive = useWonderStore((s) => s.setActiveSection)
  const sectionsReady = useWonderStore((s) => s.sectionsReady)
  useEffect(() => {
    const els = SECTION_IDS.map((id) => document.getElementById(id)).filter((e): e is HTMLElement => !!e)
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(e.target.id as SectionId)
      },
      { rootMargin: '-50% 0px -50% 0px', threshold: 0 },
    )
    els.forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [setActive, sectionsReady])
}

/** Phase 5: builds the scroll-scrubbed camera path once every section is in the page. */
export function useCameraPath() {
  const sectionsReady = useWonderStore((s) => s.sectionsReady)
  useEffect(() => {
    if (!sectionsReady) return
    return createCameraPath()
  }, [sectionsReady])
}

/** Publishes palette + active sky preset from theme/tokens.ts onto :root (the 3D scene reads the same object). */
export function useSkyAttribute() {
  const sky = useWonderStore((s) => s.sky)
  useEffect(() => {
    applyCssTokens(sky)
  }, [sky])
}
