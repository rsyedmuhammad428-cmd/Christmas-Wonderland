import type { RefObject } from 'react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { SplitText } from 'gsap/SplitText'
import { useGSAP } from '@gsap/react'
import { useWonderStore } from '../store/useWonderStore'
import { DURATION, EASE } from './tokens'

gsap.registerPlugin(useGSAP, ScrollTrigger, SplitText)

/**
 * Phase 5 text reveal, played once when the section's top reaches 82% of the viewport.
 *
 * Inside `scope`:
 *  - `[data-reveal="heading"]`: split into lines; each line rises out of its own mask (SplitText).
 *    The split is reverted when done, so the DOM and its accessible name go back to the original.
 *  - `[data-reveal="rule"]`: the gold hairline draws in from the left.
 *  - `[data-reveal="item"]` and, for Section cards, every block after the header: fade up, staggered.
 *
 * Accessibility: the hidden state is opacity only (never `visibility`), so unrevealed content stays
 * focusable and readable by screen readers. Keyboard focus entering the section completes the reveal
 * at once. Reduced motion: nothing is hidden or animated.
 */
export function useReveal(scope: RefObject<HTMLElement | null>) {
  const reduced = useWonderStore((s) => s.reducedMotion)

  useGSAP(
    (_, contextSafe) => {
      const root = scope.current
      if (!root || reduced || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

      const heading = root.querySelector<HTMLElement>('[data-reveal="heading"]')
      const rules = gsap.utils.toArray<HTMLElement>(root.querySelectorAll('[data-reveal="rule"]'))
      const items = gsap.utils.toArray<HTMLElement>(
        root.querySelectorAll('[data-reveal="item"], :scope > [data-mobile-card] > :not(:first-child)'),
      )

      if (heading) gsap.set(heading, { opacity: 0 })
      if (rules.length) gsap.set(rules, { scaleX: 0, transformOrigin: '0% 50%' })
      if (items.length) gsap.set(items, { opacity: 0, y: 28 })

      let tl: gsap.core.Timeline | null = null
      const play = contextSafe!(() => {
        if (tl) return tl
        tl = gsap.timeline({ defaults: { ease: EASE.outSoft } })
        if (heading) {
          const split = SplitText.create(heading, { type: 'lines', mask: 'lines', linesClass: 'reveal-line' })
          tl.set(heading, { opacity: 1 }, 0).from(
            split.lines,
            { yPercent: 108, duration: DURATION.cinematic * 0.75, stagger: 0.09, onComplete: () => split.revert() },
            0,
          )
        }
        if (rules.length) tl.to(rules, { scaleX: 1, duration: DURATION.cinematic * 0.6 }, 0.05)
        if (items.length) tl.to(items, { opacity: 1, y: 0, duration: DURATION.slow * 1.5, stagger: 0.08, clearProps: 'opacity,transform' }, 0.18)
        return tl
      })

      const trigger = ScrollTrigger.create({ trigger: root, start: 'top 82%', once: true, onEnter: () => play() })
      // Tabbing into a section that has not revealed yet: show everything now, no waiting on a stagger.
      const onFocus = () => play().progress(1)
      root.addEventListener('focusin', onFocus)
      return () => {
        trigger.kill()
        root.removeEventListener('focusin', onFocus)
      }
    },
    { scope, dependencies: [reduced] },
  )
}
