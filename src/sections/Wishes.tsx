import { useId, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { emitScene } from '../lib/sceneEvents'
import { useWonderStore } from '../store/useWonderStore'
import { Copy, Share2, Star, Check } from 'lucide-react'
import { Section, GlassPanel, MobileMore } from '../components/ui/Section'
import { Button } from '../components/ui/Button'
import { WISHES, randomWishIndex, cleanName, cardToText } from '../lib/wishes'

// Star positions in a 100×60 sky; purely decorative layout for the wish buttons.
const STARS = [
  { x: 8, y: 30, s: 1 },
  { x: 22, y: 12, s: 0.8 },
  { x: 37, y: 40, s: 1.15 },
  { x: 52, y: 18, s: 0.9 },
  { x: 66, y: 44, s: 1 },
  { x: 80, y: 14, s: 1.2 },
  { x: 92, y: 36, s: 0.85 },
]

type Feedback = { kind: 'copied' | 'shared' | 'error'; text: string } | null

export function Wishes() {
  const [index, setIndex] = useState<number>(0)
  const [to, setTo] = useState('')
  const [from, setFrom] = useState('')
  const [feedback, setFeedback] = useState<Feedback>(null)
  const [showAll, setShowAll] = useState(false)
  // Which star was tapped last, and a counter so tapping the same star again replays its flare.
  const [lit, setLit] = useState<{ star: number; n: number } | null>(null)
  const reduced = useWonderStore((s) => s.reducedMotion)
  const toId = useId()
  const fromId = useId()

  const wish = WISHES[index]
  const card = { to: cleanName(to, 'friend'), from: cleanName(from, 'a friend in Christmas Wonderland'), wish }
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  const pickStar = (star: number) => {
    setIndex((prev) => randomWishIndex(prev))
    setFeedback(null)
    setLit((l) => ({ star, n: (l?.n ?? 0) + 1 }))
    emitScene('wish:star')
  }

  const copy = async (): Promise<boolean> => {
    try {
      await navigator.clipboard.writeText(cardToText(card))
      setFeedback({ kind: 'copied', text: 'Card copied. Paste it anywhere you like.' })
      emitScene('wish:copied')
      return true
    } catch {
      setFeedback({ kind: 'error', text: 'Copying was blocked by the browser. Select the card text and copy it by hand.' })
      return false
    }
  }

  const share = async () => {
    if (!canShare) return void copy()
    try {
      await navigator.share({ title: 'A Christmas wish for you', text: cardToText(card), url: location.origin })
      setFeedback({ kind: 'shared', text: 'Card shared.' })
      emitScene('wish:copied')
    } catch (e) {
      // AbortError = the person closed the share sheet; that is not a failure.
      if (e instanceof DOMException && e.name === 'AbortError') return
      await copy()
    }
  }

  // The same star field renders in two places: in the sky (phone stage) or in the reading column (larger screens).
  // Only one is ever displayed, so assistive tech sees one set of buttons.
  const starField = (big: boolean) => (
    <div className={big ? 'absolute inset-x-2 top-[6%] bottom-[24%]' : 'relative aspect-[100/60] w-full'} role="group" aria-label="Wishing stars">
      {STARS.map((st, i) => (
              <button
                key={i}
                type="button"
                onClick={() => pickStar(i)}
                aria-label={`Wishing star ${i + 1} of ${STARS.length}`}
                className="group absolute grid size-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full cursor-pointer"
                style={{ left: `${st.x}%`, top: `${(st.y / 60) * 100}%` }}
              >
                {/* Flare on the tapped star: a soft gold ring that expands and fades (none under reduced motion). */}
                {lit?.star === i && !reduced && (
                  <motion.span
                    key={lit.n}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-full border border-warm/80 shadow-[0_0_18px_4px_rgba(255,223,163,0.55)]"
                    initial={{ scale: 0.4, opacity: 0.9 }}
                    animate={{ scale: 1.9, opacity: 0 }}
                    transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
                  />
                )}
                <Star
                  className={`${lit?.star === i ? 'scale-125 text-warm drop-shadow-[0_0_10px_rgba(255,223,163,0.8)]' : 'text-gold'} transition-[transform,color,filter] duration-(--duration-slow) ease-(--ease-out-soft) group-hover:scale-125 group-hover:text-warm group-hover:drop-shadow-[0_0_10px_rgba(255,223,163,0.8)]`}
                  style={{ width: (big ? 28 : 22) * st.s, height: (big ? 28 : 22) * st.s }}
                  fill="currentColor"
                  aria-hidden="true"
                />
              </button>
            ))}
    </div>
  )

  return (
    <Section
      id="wishes"
      title="Make a wish on a star"
      intro={<p>Choose any star to hear a wish, then turn it into a card for someone you are thinking of tonight.</p>}
      stageHint="Tap a star in the sky"
      stageContent={starField(true)}
    >
      <div className="mt-12 grid gap-10 narrow:mt-3 narrow:gap-2 lg:grid-cols-2 lg:items-start">
        <div>
          <div className="narrow:hidden">{starField(false)}</div>
          <figure className="mt-4" aria-live="polite">
            <AnimatePresence mode="wait" initial={false}>
              <motion.blockquote
                key={index}
                className="display text-2xl leading-snug text-snow sm:text-3xl narrow:text-[1.6rem]"
                initial={reduced ? false : { opacity: 0, y: 8, filter: 'blur(4px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                exit={reduced ? { opacity: 1 } : { opacity: 0, y: -6, filter: 'blur(4px)' }}
                transition={{ duration: reduced ? 0 : 0.35, ease: [0.22, 1, 0.36, 1] }}
              >
                {wish}
              </motion.blockquote>
            </AnimatePresence>
          </figure>
          <button
            type="button"
            aria-expanded={showAll}
            aria-controls="all-wishes"
            onClick={() => setShowAll((v) => !v)}
            className="mt-6 text-sm text-gold underline decoration-gold/40 underline-offset-4 hover:text-warm cursor-pointer rounded-control"
          >
            {showAll ? 'Hide all wishes' : `Read all ${WISHES.length} wishes`}
          </button>
          {showAll && (
            <ul id="all-wishes" className="mt-4 flex flex-col divide-y divide-gold/10 border-y border-gold/10">
              {WISHES.map((w, i) => (
                <li key={i}>
                  <button
                    type="button"
                    onClick={() => setIndex(i)}
                    aria-current={i === index ? 'true' : undefined}
                    className={`w-full py-3 text-left text-sm cursor-pointer ${i === index ? 'text-warm' : 'text-ink-muted hover:text-snow'}`}
                  >
                    {w}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <MobileMore label="Turn it into a greeting card">
        <GlassPanel as="article" className="p-5 sm:p-7 narrow:mt-3 narrow:border-0 narrow:bg-transparent narrow:p-0 narrow:shadow-none narrow:backdrop-blur-none">
          <h3 className="display text-2xl text-snow">Your greeting card</h3>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor={toId} className="text-sm text-snow">
                To
              </label>
              <input
                id={toId}
                value={to}
                maxLength={40}
                onChange={(e) => setTo(e.target.value)}
                placeholder="Grandma"
                autoComplete="off"
                className="h-11 rounded-control border border-snow/20 bg-emerald-deep/60 px-3 text-base text-snow placeholder:text-snow/45 focus:border-gold"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor={fromId} className="text-sm text-snow">
                From
              </label>
              <input
                id={fromId}
                value={from}
                maxLength={40}
                onChange={(e) => setFrom(e.target.value)}
                placeholder="Sam"
                autoComplete="name"
                className="h-11 rounded-control border border-snow/20 bg-emerald-deep/60 px-3 text-base text-snow placeholder:text-snow/45 focus:border-gold"
              />
            </div>
          </div>

          <div className="mt-6 rounded-card border border-gold/30 bg-[linear-gradient(160deg,rgba(15,61,46,0.9),rgba(7,26,20,0.95))] p-6 shadow-[inset_0_0_0_6px_rgba(7,26,20,0.6),inset_0_0_0_7px_rgba(212,175,114,0.25)]">
            <p className="display text-xl text-gold">Dear {card.to},</p>
            <p className="display mt-3 text-xl leading-snug text-snow">{card.wish}</p>
            <p className="mt-5 text-sm text-snow/85">
              Merry Christmas,
              <br />
              <span className="display text-lg text-snow">{card.from}</span>
            </p>
          </div>

          <div className="mt-6 flex flex-wrap gap-2">
            <Button onClick={share}>
              <Share2 className="size-4" aria-hidden="true" />
              {canShare ? 'Share card' : 'Copy card to share'}
            </Button>
            {canShare && (
              <Button variant="secondary" onClick={copy}>
                <Copy className="size-4" aria-hidden="true" />
                Copy text
              </Button>
            )}
          </div>
          <p role="status" className={`mt-3 flex min-h-5 items-center gap-1.5 text-sm ${feedback?.kind === 'error' ? 'text-warm' : 'text-snow/85'}`}>
            {feedback && feedback.kind !== 'error' && <Check className="size-4 text-gold" aria-hidden="true" />}
            {feedback?.text}
          </p>
        </GlassPanel>
        </MobileMore>
      </div>
    </Section>
  )
}
