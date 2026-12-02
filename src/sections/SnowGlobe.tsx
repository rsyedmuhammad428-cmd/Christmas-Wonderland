import { Section } from '../components/ui/Section'
import { Button } from '../components/ui/Button'
import { useWonderStore } from '../store/useWonderStore'

/**
 * The snow globe (§5.7). The button is the accessible equivalent of clicking/tapping the 3D globe:
 * both bump globeShakeRequest, which the 3D SnowGlobe plays (wobble, snow surge, sparkles, zoom, settle).
 */
export function SnowGlobe() {
  const shake = useWonderStore((s) => s.requestGlobeShake)
  const shakes = useWonderStore((s) => s.globeShakeRequest)
  const webgl = useWonderStore((s) => s.webglActive)
  return (
    <Section
      id="snowglobe"
      title="The village in a snow globe"
      align="right"
      stageHint={webgl ? 'Tap the globe to shake it' : undefined}
      intro={
        <p>
          A whole winter village under glass: tiny cottages with their windows lit and a tree no taller than a
          fingernail. Give it a shake and watch the snow rise, swirl and settle again.
        </p>
      }
    >
      <div className="mt-8 flex flex-col items-start gap-3 narrow:mt-5 wide:ml-auto wide:max-w-2xl">
        <Button onClick={shake}>Shake the snow globe</Button>
        <p className="text-sm text-snow" aria-live="polite">
          {shakes > 0 ? (webgl ? 'The snow is swirling inside the globe.' : 'Imagine the snow swirling inside the glass.') : ''}
        </p>
      </div>
    </Section>
  )
}
