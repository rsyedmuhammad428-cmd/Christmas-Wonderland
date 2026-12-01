import Lenis from 'lenis'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { setNavTarget } from './cameraPath'
import { SECTION_IDS, type SectionId } from './sections'

gsap.registerPlugin(ScrollTrigger)

let lenis: Lenis | null = null
let tick: ((time: number) => void) | null = null
let navTimer = 0

/**
 * Single RAF source: GSAP's ticker drives Lenis (and, from inside the canvas, R3F).
 * Lenis notifies ScrollTrigger on every scroll so triggers never lag a frame.
 */
export function startSmoothScroll(reducedMotion: boolean): Lenis {
  stopSmoothScroll()
  lenis = new Lenis({
    lerp: reducedMotion ? 1 : 0.1,
    // Wheel scrolling stays native. Lenis-smoothed wheel moves the page from the same main-thread
    // frame as the 3D scene, so on mid-range PCs (measured: i5-6300U / HD 520, ~30% of frames > 33 ms
    // while scrolling) every slow frame froze the page and scrolling looked like a slideshow.
    // The browser's own wheel scrolling runs on the compositor and stays fluid whatever the 3D costs.
    // Lenis still animates navbar jumps (scrollToSection) and feeds ScrollTrigger.
    smoothWheel: false,
    anchors: false, // anchors are handled by scrollToSection for the navbar offset + focus
  })
  lenis.on('scroll', ScrollTrigger.update)
  tick = (time: number) => lenis?.raf(time * 1000)
  gsap.ticker.add(tick)
  gsap.ticker.lagSmoothing(0)
  return lenis
}

export function stopSmoothScroll() {
  if (tick) gsap.ticker.remove(tick)
  lenis?.destroy()
  lenis = null
  tick = null
}

export function getLenis() {
  return lenis
}

function navOffsetPx(): number {
  const root = document.documentElement
  const rem = parseFloat(getComputedStyle(root).getPropertyValue('--nav-h')) || 4.25
  return rem * parseFloat(getComputedStyle(root).fontSize)
}

/** Scroll to a section and move keyboard focus to its heading (focus follows the jump). */
export function scrollToSection(id: string, opts: { immediate?: boolean } = {}) {
  const el = document.getElementById(id)
  if (!el) {
    // Sections below the fold mount progressively after first paint (App.tsx). A click that arrives
    // before its target exists waits for it (up to 6 s) instead of being silently dropped.
    const started = performance.now()
    const retry = () => {
      if (document.getElementById(id)) scrollToSection(id, opts)
      else if (performance.now() - started < 6000) requestAnimationFrame(retry)
    }
    requestAnimationFrame(retry)
    return
  }
  const offset = id === 'home' ? 0 : -navOffsetPx() + 1
  // The camera flies straight to the destination's shot during the jump (cameraPath.ts), instead of
  // racing through every section in between. Cleared on arrival, with a timeout as a safety net in
  // case the jump is interrupted (a wheel or touch scroll cancels Lenis' animation).
  const isSection = (SECTION_IDS as readonly string[]).includes(id)
  if (isSection && !opts.immediate) {
    setNavTarget(id as SectionId)
    clearTimeout(navTimer)
    navTimer = window.setTimeout(() => setNavTarget(null), 2200)
  }
  const arrive = () => {
    clearTimeout(navTimer)
    setNavTarget(null)
  }
  const focus = () => {
    const target = el.querySelector<HTMLElement>('h1, h2') ?? el
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1')
    target.focus({ preventScroll: true })
  }
  if (lenis) {
    // Sections mount progressively, and Lenis re-measures the page asynchronously; refresh its limits
    // first, or a scroll right after a mount gets clamped to the old, shorter page (found in Phase 3 tests).
    lenis.resize()
    // Lenis already honours the section's CSS scroll-margin-top (= --nav-h), so no extra offset here.
    lenis.scrollTo(id === 'home' ? 0 : el, {
      immediate: opts.immediate,
      duration: 1.4,
      onComplete: () => {
        arrive()
        focus()
      },
    })
  } else {
    const top = el.getBoundingClientRect().top + window.scrollY + offset
    window.scrollTo({ top, behavior: opts.immediate ? 'auto' : 'smooth' })
    focus()
    if (opts.immediate) arrive()
  }
  history.replaceState(null, '', `#${id}`)
}
