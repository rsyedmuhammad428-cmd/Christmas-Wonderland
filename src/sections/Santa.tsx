import { Section, MobileMore } from '../components/ui/Section'
import { Button } from '../components/ui/Button'
import { useWonderStore } from '../store/useWonderStore'

const ROUTE = [
  'Comes in low from the east, bells first',
  'Climbs across the sky on a long diagonal',
  'Passes behind the great tree',
  'Circles once over the village rooftops',
  'Disappears into the mountains',
]

export function Santa() {
  const request = useWonderStore((s) => s.requestSantaFlight)
  const flying = useWonderStore((s) => s.santaFlying)
  const webgl = useWonderStore((s) => s.webglActive)
  return (
    <Section
      stageHint={webgl ? 'Look up: the sleigh crosses this sky' : undefined}
      id="santa"
      title="Santa is out tonight"
      intro={
        <p>
          Listen for sleigh bells. The reindeer pull the sleigh high over the village, a trail of gold dust behind the
          gift sack. If you are patient, he sometimes passes by again on his own.
        </p>
      }
    >
      <div className="mt-12 grid gap-10 narrow:mt-2 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <div className="wide:reading-scrim">
          <MobileMore label="Tonight’s flight path">
          <h3 className="display mb-4 text-xl text-snow">Tonight’s flight path</h3>
          {/* A real sequence, so an ordered list is the right structure. */}
          <ol className="flex flex-col gap-3 border-l border-gold/25 pl-5">
            {ROUTE.map((r) => (
              <li key={r} className="text-base text-ink-muted">
                {r}
              </li>
            ))}
          </ol>
          </MobileMore>
          <Button className="mt-8 narrow:mt-4" onClick={request} aria-disabled={flying}>
            {flying ? 'Santa is in the sky' : 'Watch Santa Fly Again'}
          </Button>
          {/* Text equivalent of the flight (and of the sleigh bells, when sound is on). */}
          <p className="mt-3 text-sm text-snow" aria-live="polite">
            {flying ? 'Santa, the sleigh and four reindeer are crossing the sky, bells ringing.' : webgl ? '' : 'Imagine the sleigh crossing the sky tonight.'}
          </p>
        </div>
      </div>
    </Section>
  )
}
