import { useId, useRef, useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import type { SectionId } from '../../lib/sections'
import { useReveal } from '../../animations/useReveal'

interface SectionProps {
  id: SectionId
  title: string
  intro?: ReactNode
  /** Which side the reading column sits on; the other side is left open for the 3D stage. */
  align?: 'left' | 'right' | 'center'
  children?: ReactNode
  className?: string
  minScreen?: boolean
  /**
   * Narrow layout only (phones, portrait tablets): height of the transparent "stage" window above the card, in svh. The 3D scene shows
   * (and can be touched) through it. 0 = no stage for this section.
   */
  stage?: number
  /** Narrow layout only: a short instruction shown at the bottom of the stage ("Tap a gift to open it"). */
  stageHint?: string
  /** Narrow layout only: interactive DOM placed inside the stage window, over the 3D (e.g. the wish stars in the sky). */
  stageContent?: ReactNode
}

/**
 * Section layout.
 *  - Wide screens (landscape, ≥ 768 px): Reading column over the scene with a soft scrim, the
 *    other side left open for the 3D.
 *  - Narrow screens (phones and any portrait screen): "stage + card". A transparent stage window lets the 3D scene show and take
 *    touches (tap, swipe), and the section's content sits in one glass card below it. Scrolling feels
 *    like turning pages: scene, card, next scene. Done in CSS (wide:/narrow: variants, styles/index.css), so there is no layout flash.
 */
export function Section({ id, title, intro, align = 'left', children, className = '', minScreen = true, stage = 52, stageHint, stageContent }: SectionProps) {
  const column =
    align === 'center' ? 'mx-auto items-center text-center' : align === 'right' ? 'ml-auto items-start' : 'items-start'
  const root = useRef<HTMLElement>(null)
  useReveal(root)
  return (
    <section
      ref={root}
      id={id}
      aria-labelledby={`${id}-title`}
      className={`relative z-10 px-4 pb-6 sm:px-8 wide:py-(--space-section) lg:px-14 ${minScreen ? 'wide:min-h-dvh' : ''} ${className}`}
    >
      {stage > 0 && (
        <div
          className="relative flex items-end justify-center pb-4 wide:hidden"
          // pan-y: vertical swipes scroll; sideways swipes reach the scene (spin the tree).
          style={{ height: `${stage}svh`, touchAction: 'pan-y pinch-zoom' }}
          data-stage
        >
          {stageContent}
          {stageHint && (
            <p className="glass-strong pointer-events-none rounded-pill px-4 py-2 text-sm text-snow" data-scene-block>
              {stageHint}
            </p>
          )}
        </div>
      )}
      <div className="mx-auto w-full max-w-7xl narrow:glass-strong narrow:rounded-[1.5rem] narrow:px-5 narrow:py-6" data-mobile-card>
        <div className={`flex max-w-2xl flex-col gap-4 wide:reading-scrim wide:gap-5 ${column}`}>
          <div className="rule-gold narrow:hidden" aria-hidden="true" data-reveal="rule" />
          <h2 id={`${id}-title`} data-reveal="heading" className="display text-[2rem] leading-[1.08] text-snow sm:text-4xl">
            {title}
          </h2>
          {intro && <div data-reveal="item" className="prose-measure text-base text-ink-muted sm:text-lg">{intro}</div>}
        </div>
        {children}
      </div>
    </section>
  )
}

/**
 * Secondary content that folds away on phones behind a "More" disclosure, and is always shown on
 * larger screens. Keeps phone cards compact so the 3D stage stays the hero.
 */
export function MobileMore({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <div className={className}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className="mt-4 flex h-11 w-full items-center justify-between rounded-control border border-snow/15 px-4 text-sm text-snow cursor-pointer wide:hidden"
      >
        {label}
        <ChevronDown className={`size-4 transition-transform duration-(--duration-base) ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      <div id={id} className={open ? '' : 'narrow:hidden'}>
        {children}
      </div>
    </div>
  )
}

export function GlassPanel({ children, className = '', as: Tag = 'div' }: { children: ReactNode; className?: string; as?: 'div' | 'aside' | 'article' }) {
  return <Tag className={`glass rounded-panel ${className}`}>{children}</Tag>
}
