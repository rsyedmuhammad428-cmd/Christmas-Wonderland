import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { SECTION_IDS, type SectionId } from './sections'

/**
 * Phase 5: ScrollTrigger camera choreography (ARCHITECTURE.md §5).
 *
 * One ScrollTrigger per section boundary. The camera holds a section's shot while that section
 * fills the viewport centre, and scrubs to the next shot while the boundary crosses the middle
 * band of the screen (next section's top travelling from 80% to 20% of the viewport height).
 *
 *   path = Σ ease(progress_k)  → a continuous float in [0, sections − 1]
 *   from = floor(path), to = from + 1, t = fract(path)
 *
 * The rig reads `readCameraPath()` every frame (no React state, no store writes per frame).
 */

const triggers: ScrollTrigger[] = []

/** While a navbar jump runs, the camera heads straight to its destination instead of visiting every shot on the way. */
let navTarget: SectionId | null = null

export function setNavTarget(id: SectionId | null) {
  navTarget = id
}

export function getNavTarget() {
  return navTarget
}

/** Smooth in/out within each boundary so shots start and settle gently (scrub without a hard edge). */
const ease = (x: number) => x * x * (3 - 2 * x)

export interface CameraPathSample {
  from: SectionId
  to: SectionId
  /** 0..1 blend from `from` to `to` (already eased) */
  t: number
}

const sample: CameraPathSample = { from: 'home', to: 'home', t: 0 }

/** Current scroll position along the camera path. Returns a shared object: read it, don't keep it. */
export function readCameraPath(): CameraPathSample {
  if (triggers.length === 0) {
    sample.from = sample.to = 'home'
    sample.t = 0
    return sample
  }
  let path = 0
  for (const st of triggers) path += ease(st.progress)
  const last = SECTION_IDS.length - 1
  const i = Math.min(Math.floor(path), last)
  sample.from = SECTION_IDS[i]
  sample.to = SECTION_IDS[Math.min(i + 1, last)]
  sample.t = i >= last ? 0 : path - i
  return sample
}

/** Builds the boundary triggers once every section exists. Returns a cleanup. */
export function createCameraPath(): () => void {
  destroyCameraPath()
  for (let k = 1; k < SECTION_IDS.length; k++) {
    const el = document.getElementById(SECTION_IDS[k])
    if (!el) continue
    triggers.push(ScrollTrigger.create({ trigger: el, start: 'top 80%', end: 'top 20%' }))
  }
  // Sections change height after mount (phone "More" disclosures, the decorator panel, wishes):
  // re-measure when the page height changes, debounced so a burst of changes costs one refresh.
  let timer = 0
  let lastH = document.documentElement.scrollHeight
  const ro = new ResizeObserver(() => {
    const h = document.documentElement.scrollHeight
    if (h === lastH) return
    lastH = h
    clearTimeout(timer)
    timer = window.setTimeout(() => ScrollTrigger.refresh(), 200)
  })
  ro.observe(document.body)
  return () => {
    ro.disconnect()
    clearTimeout(timer)
    destroyCameraPath()
  }
}

function destroyCameraPath() {
  triggers.forEach((t) => t.kill())
  triggers.length = 0
}
