import { useId, useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import type { SectionId } from '../../lib/sections'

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
   * Phones only: height of the transparent "stage" window above the card, in svh. The 3D scene shows
   * (and can be touched) through it. 0 = no stage for this section.
   */
  stage?: number
  /** Phones only: a short instruction shown at the bottom of the stage ("Tap a gift to open it"). */
  stageHint?: string
  /** Phones only: interactive DOM placed inside the stage window, over the 3D (e.g. the wish stars in the sky). */
  stageContent?: ReactNode
}

/**
 * Section layout.
 *  - Tablet/desktop (≥ 768 px): unchanged. Reading column over the scene with a soft scrim, the
 *    other side left open for the 3D.
 *  - Phones (< 768 px): "stage + card". A transparent stage window lets the 3D scene show and take
 *    touches (tap, swipe), and the section's content sits in one glass card below it. Scrolling feels
 *    like turning pages: scene, card, next scene. Done in CSS (md: variants), so there is no layout flash.
 */
export function Section({ id, title, intro, align = 'left', children, className = '', minScreen = true, stage = 52, stageHint, stageContent }: SectionProps) {
  const column =
    align === 'center' ? 'mx-auto items-center text-center' : align === 'right' ? 'ml-auto items-start' : 'items-start'
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={`relative z-10 px-4 pb-6 sm:px-8 md:py-(--space-section) lg:px-14 ${minScreen ? 'md:min-h-dvh' : ''} ${className}`}
    >
      {stage > 0 && (
        <div
          className="relative flex items-end justify-center pb-4 md:hidden"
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
      <div className="mx-auto w-full max-w-7xl max-md:glass-strong max-md:rounded-[1.5rem] max-md:px-5 max-md:py-6" data-mobile-card>
        <div className={`flex max-w-2xl flex-col gap-4 md:reading-scrim md:gap-5 ${column}`}>
          <div className="rule-gold max-md:hidden" aria-hidden="true" />
          <h2 id={`${id}-title`} className="display text-[2rem] leading-[1.08] text-snow sm:text-4xl">
            {title}
          </h2>
          {intro && <div className="prose-measure text-base text-ink-muted sm:text-lg">{intro}</div>}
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
        className="mt-4 flex h-11 w-full items-center justify-between rounded-control border border-snow/15 px-4 text-sm text-snow cursor-pointer md:hidden"
      >
        {label}
        <ChevronDown className={`size-4 transition-transform duration-(--duration-base) ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      <div id={id} className={open ? '' : 'max-md:hidden'}>
        {children}
      </div>
    </div>
  )
}

export function GlassPanel({ children, className = '', as: Tag = 'div' }: { children: ReactNode; className?: string; as?: 'div' | 'aside' | 'article' }) {
  return <Tag className={`glass rounded-panel ${className}`}>{children}</Tag>
}

/**
 * PLACEHOLDER marker for regions the 3D scene will occupy in later phases.
 * Visually quiet on purpose; removed once the scene lands.
 */
export function StagePlaceholder({ label, className = '' }: { label: string; className?: string }) {
  return (
    <div
      className={`pointer-events-none flex items-end justify-end rounded-panel border border-dashed border-gold/20 p-4 max-md:hidden ${className}`}
      data-placeholder="3d-stage"
    >
      <span className="rounded-pill bg-emerald-deep/70 px-2.5 py-1 text-xs text-snow/85">{label}</span>
    </div>
  )
}
