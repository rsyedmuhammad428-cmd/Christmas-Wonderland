import { useMemo } from 'react'
import { Section } from '../components/ui/Section'
import { useCountdown } from '../hooks/useCountdown'
import { CHRISTMAS_2026, pad2 } from '../lib/countdown'

const UNITS = [
  { key: 'days', label: 'Days' },
  { key: 'hours', label: 'Hours' },
  { key: 'minutes', label: 'Minutes' },
  { key: 'seconds', label: 'Seconds' },
] as const

export function Countdown() {
  const target = useMemo(CHRISTMAS_2026, [])
  const c = useCountdown(target)
  // Formatted once: Intl's first use is expensive (~60 ms measured); re-formatting every tick is wasteful.
  const dateLabel = useMemo(
    () => target.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
    [target],
  )

  return (
    <Section
      stage={34}
      id="countdown"
      title={c.done ? 'Merry Christmas' : 'Until Christmas morning'}
      align="center"
      intro={
        c.done ? (
          <p>It is here. Wherever you are tonight, may it be warm, bright and full of the people you love.</p>
        ) : (
          <p>
            Counting down to midnight on {dateLabel}, in your own time zone, so the moment arrives exactly when
            Christmas reaches you.
          </p>
        )
      }
    >
      {!c.done && (
        <div className="mt-12 max-md:mt-5">
          {/* Static label for assistive tech; ticking digits are not announced (aria-live off). */}
          <p className="sr-only">
            Countdown to Christmas Day, {dateLabel}, at midnight local time. Approximately {c.days} days remaining.
          </p>
          <ol aria-hidden="true" aria-live="off" className="mx-auto grid max-w-3xl grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
            {UNITS.map((u) => {
              const v = c[u.key]
              return (
                <li key={u.key} className="glass-strong flex flex-col items-center rounded-card px-3 py-6 sm:py-8">
                  <span className="display text-[clamp(3rem,8vw,4.75rem)] leading-none tabular-nums text-gold">
                    {u.key === 'days' ? v : pad2(v)}
                  </span>
                  <span className="mt-3 text-sm text-snow">{u.label}</span>
                </li>
              )
            })}
          </ol>
        </div>
      )}
    </Section>
  )
}
