import { Section, MobileMore } from '../components/ui/Section'

const EFFECTS = [
  { name: 'Aurora', text: 'Green and gold ribbons drift slowly over the mountains.' },
  { name: 'Fireflies of light', text: 'Small warm lights wander between the pines and gather around you.' },
  { name: 'Golden bursts', text: 'Every opened gift and every placed star leaves a shimmer in the air.' },
  { name: 'Starlight', text: 'A clear sky full of stars, some brighter than others, a few that twinkle.' },
  { name: 'A trail behind your cursor', text: 'Move the pointer and a faint line of gold dust follows it.' },
]

export function Magic() {
  return (
    <Section
      id="magic"
      title="The air itself is a little enchanted"
      align="right"
      intro={
        <p>
          Light behaves differently here. It lingers, it follows you and it gathers wherever something wonderful is
          about to happen. None of it flashes and all of it calms down if your device asks for less motion.
        </p>
      }
    >
      <div className="mt-12 grid gap-10 max-md:mt-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {/* Left column stays open so the aurora and fireflies show through. */}
        <div className="hidden lg:block" aria-hidden="true" />
        <MobileMore label="The five kinds of magic">
        <dl className="glass flex flex-col divide-y divide-gold/12 rounded-panel px-5 sm:px-6 max-md:mt-3 max-md:border-0 max-md:bg-transparent max-md:px-0 max-md:shadow-none max-md:backdrop-blur-none">
          {EFFECTS.map((e) => (
            <div key={e.name} className="grid gap-1 py-4 sm:grid-cols-[11rem_1fr] sm:gap-6">
              <dt className="display text-xl text-gold">{e.name}</dt>
              <dd className="text-base text-ink-muted">{e.text}</dd>
            </div>
          ))}
        </dl>
        </MobileMore>
      </div>
    </Section>
  )
}
