import { useEffect, useRef, useState } from 'react'
import { Menu, X, Volume2, VolumeX, Snowflake } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { NAV_LINKS, type SectionId } from '../../lib/sections'
import { scrollToSection } from '../../lib/scroll'
import { useWonderStore } from '../../store/useWonderStore'
import { Button } from '../ui/Button'

function TreeMark() {
  return (
    <svg viewBox="0 0 32 32" className="size-7" aria-hidden="true">
      <path d="M16 4 24 17h-4.5L26 27H6l6.5-10H8Z" fill="#0F3D2E" stroke="#D4AF72" strokeWidth="1.4" strokeLinejoin="round" />
      <circle cx="16" cy="4" r="2.2" fill="#FFDFA3" />
    </svg>
  )
}

export function Navbar() {
  const active = useWonderStore((s) => s.activeSection)
  const musicOn = useWonderStore((s) => s.musicOn)
  const setMusicOn = useWonderStore((s) => s.setMusicOn)
  const sfxOn = useWonderStore((s) => s.sfxOn)
  const setSfxOn = useWonderStore((s) => s.setSfxOn)
  const soundOn = musicOn || sfxOn
  const snowEnabled = useWonderStore((s) => s.snowEnabled)
  const setSnowEnabled = useWonderStore((s) => s.setSnowEnabled)
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)
  const menuBtn = useRef<HTMLButtonElement>(null)
  const firstLink = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // Mobile menu: Escape closes and returns focus; focus moves into the menu on open.
  useEffect(() => {
    if (!open) return
    firstLink.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        menuBtn.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const go = (id: SectionId) => {
    setOpen(false)
    scrollToSection(id)
  }

  const linkClass = (id: SectionId) =>
    `relative px-3 py-2 text-sm transition-colors duration-(--duration-base) cursor-pointer rounded-control ${
      active === id ? 'text-warm' : 'text-snow/85 hover:text-snow'
    }`

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 border-b transition-[border-color] duration-(--duration-slow) ${
        scrolled || open ? 'border-gold/15' : 'border-transparent'
      }`}
    >
      {/*
        Glass layer. It exists, blurred, from page load at 1% opacity, and scrolling only fades its opacity.
        Turning backdrop-filter on at the first scroll (and transitioning it) made Chrome build the blur
        layer over the live canvas mid-scroll: 133–216 ms frames on the HD 520 test PC (Phase 6).
      */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 -z-10 bg-emerald-deep/70 backdrop-blur-xl transition-opacity duration-(--duration-slow) ${
          scrolled || open ? 'opacity-100' : 'opacity-[0.01]'
        }`}
      />
      <nav aria-label="Main" className="mx-auto flex h-(--nav-h) max-w-7xl items-center justify-between gap-4 px-4 sm:px-8 lg:px-14">
        <a
          href="#home"
          onClick={(e) => {
            e.preventDefault()
            go('home')
          }}
          className="flex items-center gap-2.5 rounded-control"
        >
          <TreeMark />
          <span className="display whitespace-nowrap text-lg text-snow sm:text-2xl">Christmas Wonderland</span>
        </a>

        <ul className="hidden items-center lg:flex">
          {NAV_LINKS.map((l) => (
            <li key={l.id}>
              <a
                href={`#${l.id}`}
                aria-current={active === l.id ? 'true' : undefined}
                onClick={(e) => {
                  e.preventDefault()
                  go(l.id)
                }}
                className={linkClass(l.id)}
              >
                {l.label}
                {active === l.id && (
                  <motion.span
                    layoutId="nav-active"
                    className="absolute inset-x-3 -bottom-0.5 h-px bg-gold"
                    transition={{ type: 'spring', stiffness: 380, damping: 34 }}
                    aria-hidden="true"
                  />
                )}
              </a>
            </li>
          ))}
        </ul>

        <div className="flex items-center gap-1">
          {/* Snow toggle also lives in Scene settings; hidden on the narrowest screens to keep the brand on one line. */}
          <Button
            variant="icon"
            className="max-[400px]:hidden"
            aria-pressed={snowEnabled}
            aria-label={snowEnabled ? 'Turn snowfall off' : 'Turn snowfall on'}
            onClick={() => setSnowEnabled(!snowEnabled)}
          >
            <Snowflake className="size-5" aria-hidden="true" />
          </Button>
          <Button
            variant="icon"
            aria-pressed={soundOn}
            aria-label={soundOn ? 'Turn sound off' : 'Turn music and sound on'}
            onClick={() => {
              // One speaker for both: music and effects (each can still be set separately in Scene settings).
              const on = !soundOn
              setMusicOn(on)
              setSfxOn(on)
            }}
          >
            {soundOn ? <Volume2 className="size-5" aria-hidden="true" /> : <VolumeX className="size-5" aria-hidden="true" />}
          </Button>
          <Button
            ref={menuBtn}
            variant="icon"
            className="lg:hidden"
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? 'Close menu' : 'Open menu'}
            onClick={() => setOpen((o) => !o)}
          >
            {open ? <X className="size-5" aria-hidden="true" /> : <Menu className="size-5" aria-hidden="true" />}
          </Button>
        </div>
      </nav>

      <AnimatePresence>
        {open && (
          <motion.div
            id="mobile-menu"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="border-t border-gold/10 px-4 pb-6 pt-2 lg:hidden"
          >
            <ul className="flex flex-col">
              {NAV_LINKS.map((l, i) => (
                <li key={l.id}>
                  <button
                    ref={i === 0 ? firstLink : undefined}
                    type="button"
                    aria-current={active === l.id ? 'true' : undefined}
                    onClick={() => go(l.id)}
                    className={`display flex h-12 w-full items-center text-left text-2xl cursor-pointer rounded-control px-2 ${
                      active === l.id ? 'text-warm' : 'text-snow'
                    }`}
                  >
                    {l.label}
                  </button>
                </li>
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  )
}
