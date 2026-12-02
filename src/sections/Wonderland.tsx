import { useWonderStore } from '../store/useWonderStore'
import { emitScene } from '../lib/sceneEvents'
import { Section, GlassPanel } from '../components/ui/Section'

interface Cottage {
  id: string
  name: string
  message: string
}

export const COTTAGES: Cottage[] = [
  { id: 'baker', name: 'The Baker’s Cottage', message: 'Gingerbread is cooling on the sill. Take one for the walk home, and one for whoever you are walking with.' },
  { id: 'clock', name: 'Clockmaker’s House', message: 'Every clock in this house stops at midnight on Christmas Eve, so the best hour of the year lasts a little longer.' },
  { id: 'lantern', name: 'Lantern Lodge', message: 'Leave a lantern in your window tonight. Somebody finding their way through the snow will be glad of it.' },
  { id: 'post', name: 'The Old Post Office', message: 'Letters to the North Pole leave from here. The ones written in pencil arrive first; nobody knows why.' },
  { id: 'mill', name: 'Riverside Mill', message: 'The wheel is frozen, the bridge is lit, and the kettle inside has not been cold since the first of December.' },
]

export function Wonderland() {
  // Shared with the 3D village: clicking a cottage in the scene opens the same message.
  const openId = useWonderStore((s) => s.openCottage)
  const setOpenId = useWonderStore((s) => s.setOpenCottage)
  const webgl = useWonderStore((s) => s.webglActive)
  const open = COTTAGES.find((c) => c.id === openId)

  return (
    <Section
      stageHint={webgl ? 'Tap a cottage to knock on its door' : undefined}
      id="wonderland"
      title="A village that stays lit all night"
      intro={
        <p>
          Cottages with glowing windows line the snowy lanes, smoke curls from every chimney and the lamps along the
          river bridge never go out. Knock on a door to hear what is happening inside.
        </p>
      }
    >
      <div className="mt-14 grid gap-8 narrow:mt-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-end">
        {/* Glass on larger screens: Santa's random fly-by and its trail can cross behind this list. */}
        <div className="wide:glass wide:max-w-md wide:rounded-panel wide:p-5">
          <h3 className="display mb-4 text-xl text-snow">Knock on a door</h3>
          <ul className="flex flex-col gap-1" aria-label="Village cottages">
            {COTTAGES.map((c) => {
              const isOpen = openId === c.id
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls="cottage-message"
                    onClick={() => {
                      setOpenId(isOpen ? null : c.id)
                      if (!isOpen) emitScene('cottage:knock', c.id)
                    }}
                    className={`group flex h-12 w-full items-center gap-3 rounded-control px-3 text-left cursor-pointer transition-colors duration-(--duration-base) ${
                      isOpen ? 'bg-gold/12 text-warm' : 'text-snow hover:bg-snow/6'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`size-3 rounded-[3px] transition-shadow duration-(--duration-slow) ${
                        isOpen ? 'bg-warm shadow-[0_0_14px_4px_rgba(255,223,163,0.55)]' : 'bg-warm/45 group-hover:bg-warm/80'
                      }`}
                    />
                    <span className="text-base">{c.name}</span>
                  </button>
                </li>
              )
            })}
          </ul>
          <div id="cottage-message" aria-live="polite" className="mt-5 min-h-28">
            {open && (
              <GlassPanel className="p-5">
                <p className="display text-xl leading-snug text-snow">{open.message}</p>
              </GlassPanel>
            )}
          </div>
        </div>
              </div>

    </Section>
  )
}
