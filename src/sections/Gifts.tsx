import { Section } from '../components/ui/Section'
import { Button } from '../components/ui/Button'
import { useWonderStore } from '../store/useWonderStore'
import { GIFTS } from '../lib/gifts'

function GiftIcon({ box, ribbon }: { box: string; ribbon: string }) {
  return (
    <svg viewBox="0 0 64 64" className="size-full" aria-hidden="true">
      <rect x="10" y="26" width="44" height="30" rx="3" fill={box} />
      <rect x="7" y="18" width="50" height="11" rx="2.5" fill={box} stroke="#000" strokeOpacity="0.12" />
      <rect x="29" y="18" width="6" height="38" fill={ribbon} />
      <path d="M32 18c-4-8-14-9-14-3 0 4 8 4 14 3Zm0 0c4-8 14-9 14-3 0 4-8 4-14 3Z" fill={ribbon} />
    </svg>
  )
}

/**
 * Gift buttons are the accessible equivalent of clicking a gift in the 3D scene: both call
 * requestGiftOpen, which plays the 3D opening sequence (or shows the card at once without WebGL).
 * The message card itself is global (components/layout/GiftCard.tsx).
 */
export function Gifts() {
  const phases = useWonderStore((s) => s.gifts)
  const requestGiftOpen = useWonderStore((s) => s.requestGiftOpen)
  const requestWrapAll = useWonderStore((s) => s.requestWrapAll)
  const webgl = useWonderStore((s) => s.webglActive)
  const openedCount = Object.values(phases).filter((p) => p === 'open').length
  const opening = Object.values(phases).some((p) => p === 'opening')

  return (
    <Section
      stageHint={webgl ? 'Tap a gift under the tree to open it' : undefined}
      id="gifts"
      title="Five gifts under the tree"
      align="center"
      intro={
        <p>
          Each one holds a different message. Pick a gift {webgl ? 'here or under the tree itself' : 'below'}, give it a
          shake and see what is inside.
        </p>
      }
    >
      <ul className="glass mx-auto mt-14 grid max-w-5xl grid-cols-2 gap-x-4 gap-y-6 rounded-panel p-4 sm:grid-cols-3 sm:p-6 lg:grid-cols-5 narrow:mt-5 narrow:grid-cols-5 narrow:gap-1 narrow:border-0 narrow:bg-transparent narrow:p-0 narrow:shadow-none narrow:backdrop-blur-none">
        {GIFTS.map((g) => {
          const phase = phases[g.id]
          return (
            <li key={g.id} className={g.id === 'midnight' ? 'col-span-2 sm:col-span-1 narrow:col-span-1' : ''}>
              <button
                type="button"
                onClick={() => requestGiftOpen(g.id)}
                disabled={phase === 'opening'}
                aria-label={`${g.name}. ${phase === 'open' ? 'Opened, read the message again' : 'Open this gift'}`}
                className="group mx-auto flex w-full max-w-44 flex-col items-center gap-3 rounded-card p-3 cursor-pointer disabled:cursor-wait narrow:gap-1 narrow:p-1"
              >
                <span className="block size-24 transition-transform duration-(--duration-slow) ease-(--ease-out-soft) group-hover:-translate-y-2 sm:size-28 narrow:size-14">
                  <GiftIcon box={g.box} ribbon={g.ribbon} />
                </span>
                <span className="text-center text-sm text-snow narrow:hidden" aria-hidden="true">
                  {g.name}
                </span>
                <span className="text-xs text-snow narrow:text-[0.7rem]" aria-hidden="true">
                  {phase === 'open' ? (<><span className="wide:hidden">Read</span><span className="narrow:hidden">Opened, read again</span></>) : phase === 'opening' ? 'Opening…' : (<><span className="wide:hidden">Open</span><span className="narrow:hidden">Open this gift</span></>)}
                </span>
              </button>
            </li>
          )
        })}
      </ul>

      <div className="wide:reading-scrim mx-auto mt-6 flex w-fit flex-col items-center gap-2 narrow:mt-3">
        <p className="text-sm text-snow" aria-live="polite">
          {openedCount === 0 ? 'All five are still wrapped.' : `${openedCount} of 5 opened.`}
        </p>
        {openedCount > 0 && (
          <Button variant="ghost" onClick={requestWrapAll} disabled={opening}>
            Wrap them up again
          </Button>
        )}
      </div>
    </Section>
  )
}
