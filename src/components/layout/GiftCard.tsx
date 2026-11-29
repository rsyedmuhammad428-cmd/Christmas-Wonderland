import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useWonderStore } from '../../store/useWonderStore'
import { giftById } from '../../lib/gifts'

/**
 * The gift message card: the last step of the opening sequence (§5.5).
 * Global (not inside the Gifts section), so a gift opened from any shot shows its message.
 * Accessible dialog: focus moves to Close, Escape closes, focus returns to where it was.
 * Animated entrance (gentle unfold + gold rule drawing in); a plain fade under reduced motion.
 */
export function GiftCard() {
  const id = useWonderStore((s) => s.giftCard)
  const reduced = useWonderStore((s) => s.reducedMotion)
  const show = useWonderStore((s) => s.showGiftCard)
  const closeBtn = useRef<HTMLButtonElement>(null)
  const returnFocus = useRef<HTMLElement | null>(null)
  const gift = id ? giftById(id) : null

  useEffect(() => {
    if (!id) return
    returnFocus.current = document.activeElement as HTMLElement | null
    // Next frame: the element exists after AnimatePresence mounts it.
    const raf = requestAnimationFrame(() => closeBtn.current?.focus())
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') show(null)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('keydown', onKey)
      returnFocus.current?.focus?.()
    }
  }, [id, show])

  return (
    <AnimatePresence>
      {gift && (
        <motion.div
          key={gift.id}
          role="dialog"
          aria-modal="false"
          aria-labelledby="gift-card-title"
          aria-describedby="gift-card-from"
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: 28, rotateX: -18, scale: 0.96 }}
          animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0, rotateX: 0, scale: 1 }}
          exit={reduced ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.98 }}
          transition={{ duration: reduced ? 0.2 : 0.6, ease: [0.22, 1, 0.36, 1] }}
          style={{ transformPerspective: 900 }}
          className="glass-strong fixed inset-x-4 bottom-6 z-50 mx-auto max-w-lg rounded-panel p-7 text-center sm:bottom-10 sm:p-9"
        >
          <button
            ref={closeBtn}
            type="button"
            onClick={() => show(null)}
            aria-label="Close gift message"
            className="absolute right-3 top-3 grid size-11 place-items-center rounded-pill text-snow/85 hover:text-warm cursor-pointer"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
          <p id="gift-card-from" className="text-sm text-gold">
            From {gift.from}
          </p>
          <motion.div
            aria-hidden="true"
            className="mx-auto mt-3 h-px w-16 origin-center bg-gold"
            initial={reduced ? false : { scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ delay: reduced ? 0 : 0.35, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          />
          <h2 id="gift-card-title" className="display mt-4 text-2xl leading-snug text-snow sm:text-3xl">
            {gift.message}
          </h2>
          <button
            type="button"
            onClick={() => show(null)}
            className="mt-6 text-sm text-gold underline decoration-gold/40 underline-offset-4 hover:text-warm cursor-pointer rounded-control"
          >
            Back to the scene
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
