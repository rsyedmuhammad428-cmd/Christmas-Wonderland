/** Mirrors the CSS motion tokens in styles/index.css so GSAP and CSS agree. */
export const DURATION = { fast: 0.16, base: 0.28, slow: 0.6, cinematic: 1.6 } as const
export const EASE = {
  outSoft: 'expo.out',
  inOutSoft: 'power3.inOut',
  float: 'sine.inOut',
} as const
