import { useId } from 'react'
import { Lightbulb, Plus, RotateCcw, RotateCw, Sparkles, Undo2 } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import { Section, GlassPanel, MobileMore } from '../components/ui/Section'
import { Button } from '../components/ui/Button'
import {
  MAX_ORNAMENTS,
  useWonderStore,
  type Ornament,
  type OrnamentColor,
  type OrnamentKind,
  type TreeLighting,
} from '../store/useWonderStore'
import { ORNAMENT_COLORS } from '../theme/tokens'

const ORNAMENT_HEX: Record<OrnamentColor, string> = ORNAMENT_COLORS
const COLOR_LABEL: Record<OrnamentColor, string> = {
  red: 'Christmas red',
  gold: 'Champagne gold',
  emerald: 'Emerald',
  snow: 'Snow white',
  midnight: 'Midnight blue',
}
const KINDS: { id: OrnamentKind; label: string }[] = [
  { id: 'bauble', label: 'Glass bauble' },
  { id: 'star', label: 'Star' },
  { id: 'bell', label: 'Bell' },
  { id: 'ribbon', label: 'Ribbon bow' },
]
const LIGHTING: { id: TreeLighting; label: string }[] = [
  { id: 'warm', label: 'Warm glow' },
  { id: 'candle', label: 'Candlelight' },
  { id: 'frost', label: 'Frost' },
]

/**
 * 2D preview of the tree state. Doubles as the accessible / no-WebGL representation.
 * The 3D tree (Phase 2/4) reads the same store.
 */
function TreePreview({ ornaments, lightsOn, sparkle }: { ornaments: Ornament[]; lightsOn: boolean; sparkle: boolean }) {
  // Only ornaments facing the viewer (cos(a) > -0.2) are drawn; x from sin(a) across the cone width at that height.
  const visible = ornaments.filter((o) => Math.cos(o.a) > -0.2)
  return (
    <svg viewBox="0 0 200 240" className="h-full w-full" role="img" aria-label={`Tree preview with ${ornaments.length} ornaments`}>
      <defs>
        <radialGradient id="tp-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFDFA3" stopOpacity={lightsOn ? 0.22 : 0.04} />
          <stop offset="100%" stopColor="#FFDFA3" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="100" cy="120" rx="100" ry="120" fill="url(#tp-glow)" />
      {[0, 1, 2].map((tier) => {
        const top = 30 + tier * 55
        const w = 45 + tier * 22
        return <path key={tier} d={`M100 ${top - 12} L${100 + w} ${top + 70} L${100 - w} ${top + 70} Z`} fill={['#155C43', '#0F4A36', '#0F3D2E'][tier]} />
      })}
      <rect x="92" y="205" width="16" height="22" rx="2" fill="#4A2F1E" />
      {lightsOn &&
        Array.from({ length: 22 }, (_, i) => {
          const h = (i + 0.5) / 22
          const y = 30 + h * 170
          const half = 12 + h * 74
          const x = 100 + Math.sin(i * 2.1) * half * 0.85
          return <circle key={i} cx={x} cy={y} r="1.8" fill="#FFDFA3" opacity={0.9} />
        })}
      {visible.map((o) => {
        const y = 30 + o.h * 170
        const half = 12 + o.h * 74
        const x = 100 + Math.sin(o.a) * half * 0.85
        const fill = ORNAMENT_HEX[o.color]
        if (o.kind === 'star')
          return <path key={o.id} transform={`translate(${x} ${y}) scale(0.8)`} d="M0-7 2-2 7-2 3 1 5 7 0 3-5 7-3 1-7-2-2-2Z" fill={fill} />
        if (o.kind === 'bell') return <path key={o.id} transform={`translate(${x} ${y})`} d="M-4 3 Q-4-5 0-5 Q4-5 4 3 Z" fill={fill} />
        if (o.kind === 'ribbon') return <path key={o.id} transform={`translate(${x} ${y})`} d="M0 0-5-3-5 3Z M0 0 5-3 5 3Z" fill={fill} />
        return <circle key={o.id} cx={x} cy={y} r="4.2" fill={fill} stroke="#071A14" strokeOpacity="0.4" strokeWidth="0.6" />
      })}
      <path d="M100 6 103 14 111 14 105 19 107 27 100 22 93 27 95 19 89 14 97 14Z" fill={sparkle ? '#FFDFA3' : '#D4AF72'} />
    </svg>
  )
}

export function TreeDecorator() {
  const t = useWonderStore((s) => s.tree)
  const webglActive = useWonderStore((s) => s.webglActive)
  const a = useWonderStore(
    useShallow((s) => ({
      setTreeLights: s.setTreeLights,
      setSparkleMode: s.setSparkleMode,
      setTreeLighting: s.setTreeLighting,
      setBrush: s.setBrush,
      addOrnament: s.addOrnament,
      removeLastOrnament: s.removeLastOrnament,
      resetTree: s.resetTree,
      spinTree: s.spinTree,
    })),
  )
  const kindLabel = useId()
  const colorLabel = useId()
  const lightLabel = useId()
  const full = t.ornaments.length >= MAX_ORNAMENTS

  return (
    <Section
      id="tree"
      title="Decorate the tree your way"
      stageHint={webglActive ? 'Swipe to turn · tap the tree to hang' : undefined}
      intro={
        <p>
          Choose an ornament and a colour, then {webglActive ? 'tap a branch of the tree to hang it' : 'hang it on the tree'}.
          <span className="narrow:hidden">
            {' '}
            Switch the lights, try a different glow, or turn on golden sparkle. The buttons below do everything from the
            keyboard too.
          </span>
        </p>
      }
    >
      <div className="mt-12 grid gap-8 narrow:mt-5 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:items-start">
        {/* On phones this sits inside the section card already, so the panel drops its own glass. */}
        <GlassPanel className="flex flex-col gap-6 p-5 sm:p-6 narrow:gap-5 narrow:border-0 narrow:bg-transparent narrow:p-0 narrow:shadow-none narrow:backdrop-blur-none">
          <div>
            <p id={kindLabel} className="mb-2 text-sm text-snow">
              Ornament
            </p>
            <div role="radiogroup" aria-labelledby={kindLabel} className="grid grid-cols-2 gap-2">
              {KINDS.map((k) => (
                <button
                  key={k.id}
                  type="button"
                  role="radio"
                  aria-checked={t.brushKind === k.id}
                  onClick={() => a.setBrush(k.id, t.brushColor)}
                  className={`h-11 rounded-control border px-3 text-sm cursor-pointer transition-colors duration-(--duration-base) ${
                    t.brushKind === k.id ? 'border-gold bg-gold/15 text-warm' : 'border-snow/15 text-snow hover:border-snow/35'
                  }`}
                >
                  {k.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p id={colorLabel} className="mb-2 text-sm text-snow">
              Colour: <span className="text-snow">{COLOR_LABEL[t.brushColor]}</span>
            </p>
            <div role="radiogroup" aria-labelledby={colorLabel} className="flex flex-wrap gap-3">
              {(Object.keys(ORNAMENT_HEX) as OrnamentColor[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={t.brushColor === c}
                  aria-label={COLOR_LABEL[c]}
                  onClick={() => a.setBrush(t.brushKind, c)}
                  className={`grid size-11 place-items-center rounded-full border-2 cursor-pointer transition-[border-color] duration-(--duration-base) ${
                    t.brushColor === c ? 'border-warm' : 'border-transparent hover:border-snow/40'
                  }`}
                >
                  <span className="size-7 rounded-full" style={{ background: ORNAMENT_HEX[c] }} aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button onClick={() => a.addOrnament()} disabled={full}>
              <Plus className="size-4" aria-hidden="true" />
              Hang ornament
            </Button>
            <Button variant="secondary" onClick={a.removeLastOrnament} disabled={t.ornaments.length === 0}>
              <Undo2 className="size-4" aria-hidden="true" />
              Remove last
            </Button>
          </div>

          {webglActive && (
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Turn the tree">
              <Button variant="secondary" onClick={() => a.spinTree(-Math.PI / 4)}>
                <RotateCcw className="size-4" aria-hidden="true" />
                Turn left
              </Button>
              <Button variant="secondary" onClick={() => a.spinTree(Math.PI / 4)}>
                Turn right
                <RotateCw className="size-4" aria-hidden="true" />
              </Button>
            </div>
          )}

          <MobileMore label="Lights and glow" className="-mt-1">
          <div className="flex flex-col gap-3 border-t border-gold/12 pt-5 narrow:mt-4">
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" aria-pressed={t.lightsOn} onClick={() => a.setTreeLights(!t.lightsOn)}>
                <Lightbulb className="size-4" aria-hidden="true" />
                {t.lightsOn ? 'Lights on' : 'Lights off'}
              </Button>
              <Button variant="secondary" aria-pressed={t.sparkleMode} onClick={() => a.setSparkleMode(!t.sparkleMode)}>
                <Sparkles className="size-4" aria-hidden="true" />
                Golden sparkle {t.sparkleMode ? 'on' : 'off'}
              </Button>
            </div>
            <div>
              <p id={lightLabel} className="mb-2 text-sm text-snow">
                Glow
              </p>
              <div role="radiogroup" aria-labelledby={lightLabel} className="grid grid-cols-3 gap-1 rounded-pill border border-snow/15 p-1">
                {LIGHTING.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    role="radio"
                    aria-checked={t.lighting === l.id}
                    onClick={() => a.setTreeLighting(l.id)}
                    className={`h-9 rounded-pill text-sm cursor-pointer transition-colors duration-(--duration-base) ${
                      t.lighting === l.id ? 'bg-gold text-emerald-deep' : 'text-snow/85 hover:text-snow'
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
          </MobileMore>

          <div className="flex items-center justify-between border-t border-gold/12 pt-5">
            <p className="text-sm text-snow/80" aria-live="polite">
              {t.ornaments.length === 0
                ? 'None of your own ornaments yet.'
                : `You have hung ${t.ornaments.length} ${t.ornaments.length === 1 ? 'ornament' : 'ornaments'}${full ? ', and that is all the tree can hold' : ''}.`}
            </p>
            <Button variant="ghost" onClick={a.resetTree}>
              <RotateCcw className="size-4" aria-hidden="true" />
              Reset
            </Button>
          </div>
        </GlassPanel>

        {/* With WebGL the real tree stands in the scene behind this column; the 2D preview is the fallback. */}
        {!webglActive && (
          <div className="relative mx-auto aspect-[5/6] w-full max-w-md lg:max-w-lg">
            <TreePreview ornaments={t.ornaments} lightsOn={t.lightsOn} sparkle={t.sparkleMode} />
          </div>
        )}
      </div>
    </Section>
  )
}
