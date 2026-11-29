import { useEffect, useId, useRef, useState } from 'react'
import { SlidersHorizontal, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useShallow } from 'zustand/react/shallow'
import { useWonderStore, type SkyPreset } from '../../store/useWonderStore'

function Switch({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  const id = useId()
  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <div className="flex flex-col">
        <label htmlFor={id} className="text-sm text-snow cursor-pointer">
          {label}
        </label>
        {hint && <span className="text-xs text-snow/65">{hint}</span>}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-7 w-12 shrink-0 cursor-pointer rounded-pill border transition-colors duration-(--duration-base) ${
          checked ? 'border-gold bg-gold/90' : 'border-snow/30 bg-snow/10'
        }`}
      >
        <span
          className={`absolute top-0.5 size-5.5 rounded-full shadow transition-transform duration-(--duration-base) ease-(--ease-out-soft) ${
            checked ? 'translate-x-5.5 bg-emerald-deep' : 'translate-x-0.5 bg-snow'
          }`}
          aria-hidden="true"
        />
      </button>
    </div>
  )
}

const SKIES: { id: SkyPreset; label: string }[] = [
  { id: 'night', label: 'Night' },
  { id: 'dusk', label: 'Dusk' },
]

export function ControlsPanel() {
  const [open, setOpen] = useState(false)
  const btn = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  // Shallow selector: the panel must not re-render on activeSection / scene changes.
  const s = useWonderStore(
    useShallow((st) => ({
      snowEnabled: st.snowEnabled,
      setSnowEnabled: st.setSnowEnabled,
      snowIntensity: st.snowIntensity,
      setSnowIntensity: st.setSnowIntensity,
      musicOn: st.musicOn,
      setMusicOn: st.setMusicOn,
      sfxOn: st.sfxOn,
      setSfxOn: st.setSfxOn,
      sky: st.sky,
      setSky: st.setSky,
    })),
  )
  const sliderId = useId()

  useEffect(() => {
    if (!open) return
    panel.current?.querySelector<HTMLElement>('button, input')?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        btn.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <div className="fixed bottom-4 right-4 z-40 flex flex-col items-end gap-3 sm:bottom-6 sm:right-6">
      <AnimatePresence>
        {open && (
          <motion.div
            ref={panel}
            id="scene-controls"
            role="dialog"
            aria-modal="false"
            aria-labelledby="scene-controls-title"
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="glass-strong w-[min(20rem,calc(100vw-2rem))] origin-bottom-right rounded-panel p-5"
            data-lenis-prevent
          >
            <div className="mb-2 flex items-center justify-between">
              <h2 id="scene-controls-title" className="display text-xl text-snow">
                Scene settings
              </h2>
              <button
                type="button"
                onClick={() => {
                  setOpen(false)
                  btn.current?.focus()
                }}
                className="grid size-9 place-items-center rounded-pill text-snow/80 hover:text-warm cursor-pointer"
                aria-label="Close scene settings"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>

            <Switch label="Snowfall" checked={s.snowEnabled} onChange={s.setSnowEnabled} />
            <div className="py-2.5">
              <div className="mb-2 flex items-center justify-between">
                <label htmlFor={sliderId} className="text-sm text-snow">
                  Snow intensity
                </label>
                <span className="text-xs tabular-nums text-snow/75" aria-hidden="true">
                  {Math.round(s.snowIntensity * 100)}%
                </span>
              </div>
              <input
                id={sliderId}
                type="range"
                min={0}
                max={100}
                step={5}
                value={Math.round(s.snowIntensity * 100)}
                disabled={!s.snowEnabled}
                aria-valuetext={`${Math.round(s.snowIntensity * 100)} percent`}
                onChange={(e) => s.setSnowIntensity(Number(e.target.value) / 100)}
                className="w-full cursor-pointer accent-[#D4AF72] disabled:opacity-40"
              />
            </div>
            <Switch label="Music" checked={s.musicOn} onChange={s.setMusicOn} hint="Music-box carols: Silent Night, Jingle Bells" />
            <Switch label="Sound effects" checked={s.sfxOn} onChange={s.setSfxOn} hint="Bells, chimes and sparkles as you explore" />

            <fieldset className="pt-3">
              <legend className="mb-2 text-sm text-snow">Sky</legend>
              <div className="grid grid-cols-2 gap-1 rounded-pill border border-snow/15 p-1">
                {SKIES.map((sky) => (
                  <button
                    key={sky.id}
                    type="button"
                    aria-pressed={s.sky === sky.id}
                    onClick={() => s.setSky(sky.id)}
                    className={`h-9 rounded-pill text-sm cursor-pointer transition-colors duration-(--duration-base) ${
                      s.sky === sky.id ? 'bg-gold text-emerald-deep' : 'text-snow/85 hover:text-snow'
                    }`}
                  >
                    {sky.label}
                  </button>
                ))}
              </div>
            </fieldset>
            <p className="mt-4 text-xs text-snow/65">Settings are saved on this device.</p>
          </motion.div>
        )}
      </AnimatePresence>

      <button
        ref={btn}
        type="button"
        aria-expanded={open}
        aria-controls="scene-controls"
        onClick={() => setOpen((o) => !o)}
        className="glass flex size-12 items-center justify-center gap-2 rounded-pill text-sm text-snow cursor-pointer transition-colors hover:text-warm sm:w-auto sm:px-5"
      >
        <SlidersHorizontal className="size-4" aria-hidden="true" />
        {/* Icon-only on phones so it never covers content; the name stays available to screen readers. */}
        <span className="sr-only sm:not-sr-only">Scene settings</span>
      </button>
    </div>
  )
}
