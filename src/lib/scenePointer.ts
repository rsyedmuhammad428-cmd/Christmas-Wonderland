import { isNarrowLayout } from './layout'
/**
 * Pointer events reach the 3D scene through the page (R3F eventSource = #root), so a click on a
 * button or a paragraph would otherwise also click whatever 3D object is behind it.
 *
 * A pointer event only counts for the scene when it lands on "empty" page: not on an interactive
 * control, a panel, the navbar, or text. Every 3D interaction also has an HTML control (§9), so
 * nothing is lost by being strict.
 */
const BLOCKING =
  'button, a, input, textarea, select, label, summary, [role="dialog"], [role="radiogroup"], [role="switch"], .glass, .glass-strong, header, footer, [data-scene-block]'

export function blocksScene(native: Event | undefined): boolean {
  const target = native?.target as Element | null | undefined
  if (!target || !(target instanceof Element)) return false
  if (target.closest(BLOCKING)) return true
  // "Stage + card" layout (phones, portrait tablets): the section card is solid glass there (see Section.tsx).
  if (target.closest('[data-mobile-card]') && isNarrowLayout()) return true
  // Text: an element with its own visible text nodes (headings, paragraphs, list items).
  for (const node of Array.from(target.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE && node.textContent && node.textContent.trim().length > 0) return true
  }
  return false
}

/** Cursor feedback for hoverable 3D objects (the canvas itself never receives pointer events). */
export function setSceneCursor(pointer: boolean) {
  document.documentElement.style.cursor = pointer ? 'pointer' : ''
}

/* Drag vs tap: after a spin gesture, the click that ends it must not also tap the scene. */
let dragging = false
let lastDragEnd = -Infinity
export function setSceneDragging(v: boolean) {
  if (dragging && !v) lastDragEnd = performance.now()
  dragging = v
}
export function wasSceneDrag(): boolean {
  return dragging || performance.now() - lastDragEnd < 300
}
