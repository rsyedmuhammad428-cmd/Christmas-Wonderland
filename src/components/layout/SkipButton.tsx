import { useEffect } from 'react'
import { X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useWonderStore } from '../../store/useWonderStore'

/**
 * Exit for cinematic close-ups (snow globe shake, gift opening): nobody should have to wait for an
 * animation to end. Shows while the camera is in a close-up and no message card is open.
 * Escape does the same. Gift → jumps to the message; globe → back to the scene.
 */
export function SkipButton() {
  const kind = useWonderStore((s) => (s.cameraFocus && !s.giftCard ? (s.cameraFocus.kind ?? 'globe') : null))
  const skip = useWonderStore((s) => s.requestSkip)

  useEffect(() => {
    if (!kind) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') skip()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [kind, skip])

  return (
    <AnimatePresence>
      {kind && (
        <motion.button
          type="button"
          onClick={skip}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 12 }}
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          className="glass-strong fixed bottom-6 left-1/2 z-50 flex h-12 -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-pill px-6 text-sm text-snow cursor-pointer hover:text-warm sm:bottom-10"
        >
          {kind === 'gift' ? 'Skip to the message' : 'Back to the scene'}
          <X className="size-4" aria-hidden="true" />
          <span className="sr-only">(or press Escape)</span>
        </motion.button>
      )}
    </AnimatePresence>
  )
}
