import { useRef } from 'react'
import { Button } from '../components/ui/Button'
import { scrollToSection } from '../lib/scroll'
import { useWonderStore } from '../store/useWonderStore'
import { useReveal } from '../animations/useReveal'

export function Finale() {
  const resetExperience = useWonderStore((s) => s.resetExperience)
  const root = useRef<HTMLElement>(null)
  useReveal(root)
  const again = () => {
    resetExperience()
    scrollToSection('home')
  }
  return (
    <section
      ref={root}
      id="finale"
      aria-labelledby="finale-title"
      className="relative z-10 flex min-h-dvh flex-col items-center justify-end px-5 pb-[18vh] text-center sm:px-8"
    >
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3 bg-[radial-gradient(70%_60%_at_50%_80%,rgba(7,26,20,0.85),transparent_75%)]"
        aria-hidden="true"
      />
      <div className="relative flex max-w-4xl flex-col items-center">
        <h2 id="finale-title" data-reveal="heading" className="display text-[clamp(2.4rem,6.5vw,5.25rem)] leading-[1.02] text-snow">
          May Your Christmas Be Filled With Magic, Love &amp; Happiness.
        </h2>
        {/* Wrapper carries the reveal: the Button's own CSS transform transition would fight GSAP's y. */}
        <div className="mt-10" data-reveal="item">
          <Button size="lg" onClick={again}>
            Experience the Magic Again
          </Button>
        </div>
      </div>
    </section>
  )
}

export function Footer() {
  return (
    <footer className="relative z-10 border-t border-gold/12 px-5 py-8 text-sm text-snow/75 sm:px-8 lg:px-14">
      <div className="mx-auto flex max-w-7xl flex-col justify-between gap-3 sm:flex-row">
        <p>Christmas Wonderland. Made with care for the season.</p>
        <a href="/CREDITS.md" className="text-gold underline decoration-gold/40 underline-offset-4 hover:text-warm rounded-control">
          Asset credits and licences
        </a>
      </div>
    </footer>
  )
}
