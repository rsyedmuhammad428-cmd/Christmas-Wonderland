import { useRef, useState } from 'react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useGSAP } from '@gsap/react'
import { Button } from '../components/ui/Button'
import { scrollToSection } from '../lib/scroll'
import { useWonderStore } from '../store/useWonderStore'
import { DURATION, EASE } from '../animations/tokens'

gsap.registerPlugin(useGSAP, ScrollTrigger)

export function Hero() {
  const root = useRef<HTMLElement>(null)
  const reduced = useWonderStore((s) => s.reducedMotion)
  // Read the media query directly for the very first render (the store syncs one effect later).
  const [introPending, setIntroPending] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches)

  // The one orchestrated page-load moment (frontend-design: spend motion in one place).
  // The hidden start state is pure CSS (.hero-intro), and the tweens start after first paint:
  // GSAP's style reads then hit an already laid-out page in a later task, instead of forcing
  // a full-page layout inside React's first commit (measured: ~200 ms of the boot task, Phase 3).
  useGSAP(
    (_, contextSafe) => {
      if (reduced || !introPending) {
        setIntroPending(false)
        return
      }
      const reveal = contextSafe!(() => setIntroPending(false))
      // Safety net: never leave the headline hidden if the animation cannot run.
      const fallback = window.setTimeout(reveal, 3000)
      const raf = requestAnimationFrame(() =>
        requestAnimationFrame(
          contextSafe!(() => {
            gsap
              .timeline({ defaults: { ease: EASE.outSoft }, onComplete: reveal })
              .to('[data-hero="line"]', { yPercent: 0, y: 0, duration: DURATION.cinematic, stagger: 0.12 })
              .to('[data-hero="fade"]', { autoAlpha: 1, y: 0, duration: DURATION.slow * 1.6, stagger: 0.1 }, '-=1.0')
          }),
        ),
      )
      return () => {
        cancelAnimationFrame(raf)
        clearTimeout(fallback)
      }
    },
    { scope: root, dependencies: [reduced] },
  )

  // Phase 5: as the visitor scrolls on, the headline drifts up and dissolves into the scene (scrubbed),
  // handing the screen over to the camera's first move. Reverses when scrolling back up.
  useGSAP(
    () => {
      if (reduced) return
      const scrollTrigger = { trigger: root.current, start: 'top top', end: 'bottom 25%', scrub: true, invalidateOnRefresh: true }
      gsap.to('[data-hero="content"]', { y: () => -window.innerHeight * 0.14, opacity: 0, ease: 'none', scrollTrigger })
      // The reading scrim leaves faster than the copy: it is darkest at the hero's bottom (phones), so a
      // lingering scrim ends in a hard line across the screen during the hand-off.
      gsap.to('[data-hero="scrim"]', { opacity: 0, ease: 'none', scrollTrigger: { ...scrollTrigger, end: 'bottom 60%' } })
    },
    { scope: root, dependencies: [reduced] },
  )

  return (
    <section
      id="home"
      ref={root}
      aria-labelledby="home-title"
      className={`${introPending ? 'hero-intro ' : ''}relative z-10 flex min-h-dvh items-end px-5 pb-[max(6rem,14vh)] pt-(--nav-h) sm:px-8 lg:items-center lg:px-14 lg:pb-0`}
    >
      {/* Scrim keeps the headline at AA contrast whatever the scene does behind it. */}
      <div
        data-hero="scrim"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(0deg,rgba(7,26,20,0.92)_0%,rgba(7,26,20,0.75)_38%,transparent_70%)] lg:bg-[linear-gradient(90deg,rgba(7,26,20,0.88)_0%,rgba(7,26,20,0.7)_34%,rgba(7,26,20,0.25)_52%,transparent_62%)]"
        aria-hidden="true"
      />
      <div data-hero="content" className="relative mx-auto w-full max-w-7xl">
        <div className="max-w-3xl">
          <h1 id="home-title" className="display text-[clamp(3rem,9vw,7.5rem)] leading-[0.92] text-snow">
            <span className="block overflow-hidden pb-[0.06em]">
              <span data-hero="line" className="block">
                Where Christmas
              </span>
            </span>
            <span className="block overflow-hidden pb-[0.06em]">
              <span data-hero="line" className="block">
                Magic Comes
              </span>
            </span>
            <span className="block overflow-hidden pb-[0.08em]">
              <span data-hero="line" className="block">
                Alive
              </span>
            </span>
          </h1>
          <p data-hero="fade" className="prose-measure mt-6 text-lg text-snow/90 sm:text-xl">
            Step into a world of wonder, warmth and holiday magic.
          </p>
          <div data-hero="fade" className="mt-9 flex flex-wrap gap-3">
            <Button size="lg" onClick={() => scrollToSection('wonderland')}>
              Enter Wonderland
            </Button>
            <Button size="lg" variant="secondary" onClick={() => scrollToSection('magic')}>
              Explore the Magic
            </Button>
          </div>
        </div>
      </div>
    </section>
  )
}
