import * as THREE from 'three'

/** Deterministic PRNG (mulberry32) so the procedural world is identical on every load. */
export function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

let glowTex: THREE.Texture | null = null
/** Soft radial glow drawn on a canvas once and shared by every halo, star and bulb sprite. */
export function getGlowTexture(): THREE.Texture {
  if (glowTex) return glowTex
  const size = 128
  const c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.18, 'rgba(255,255,255,0.75)')
  g.addColorStop(0.45, 'rgba(255,255,255,0.18)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  glowTex = new THREE.CanvasTexture(c)
  glowTex.colorSpace = THREE.SRGBColorSpace
  return glowTex
}

let shadowTex: THREE.Texture | null = null
/** Baked "contact shadow" blob: real-time shadows are skipped (§8), this fakes the grounding. */
export function getShadowTexture(): THREE.Texture {
  if (shadowTex) return shadowTex
  const size = 256
  const c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  g.addColorStop(0, 'rgba(0,0,0,0.55)')
  g.addColorStop(0.5, 'rgba(0,0,0,0.28)')
  g.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  shadowTex = new THREE.CanvasTexture(c)
  return shadowTex
}

/** Five-pointed star outline, used for the topper and the small star ornaments. */
export function starShape(outer = 1, inner = 0.42, points = 5): THREE.Shape {
  const s = new THREE.Shape()
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner
    const a = (i / (points * 2)) * Math.PI * 2 + Math.PI / 2
    const x = Math.cos(a) * r
    const y = Math.sin(a) * r
    if (i === 0) s.moveTo(x, y)
    else s.lineTo(x, y)
  }
  s.closePath()
  return s
}

/* ── Hero tree proportions (shared by branches, lights and ornaments) ── */
export const TREE = {
  foliageBottom: 0.55,
  foliageTop: 5.05,
  baseRadius: 2.05,
  topperY: 5.42,
} as const

/** 0..1 → world Y on the foliage. */
export const treeY = (h: number) => TREE.foliageBottom + h * (TREE.foliageTop - TREE.foliageBottom)

/** Branch length (≈ outer radius) at normalised height h. Slightly concave silhouette like a real fir. */
export const treeRadius = (h: number) => TREE.baseRadius * Math.pow(1 - h, 0.92) + 0.12

/** Downward droop of branches (radians) at normalised height h: heavier at the bottom. */
export const treeDroop = (h: number) => 0.22 + 0.28 * (1 - h)

/** Point on the visible outer surface where an ornament can hang. */
export function treeSurfacePoint(h: number, angle: number, inset = 0.9, out = new THREE.Vector3()) {
  const r = treeRadius(h) * Math.cos(treeDroop(h)) * inset
  const y = treeY(h) - treeRadius(h) * Math.sin(treeDroop(h)) * inset * 0.85
  return out.set(Math.sin(angle) * r, y, Math.cos(angle) * r)
}
