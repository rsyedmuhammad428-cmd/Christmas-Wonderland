// Run with: node src/lib/countdown.check.ts  (Node ≥22.6 strips types natively)
import { getCountdown, CHRISTMAS_2026 } from './countdown.ts'

let failures = 0
function expect(label: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want)
  if (!ok) failures++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}  got=${JSON.stringify(got)} want=${JSON.stringify(want)}`)
}
const t = CHRISTMAS_2026()
const pick = (c: ReturnType<typeof getCountdown>) => [c.done, c.days, c.hours, c.minutes, c.seconds]

// Reference dates built in the same local timezone as the target.
expect('exactly 1 day before', pick(getCountdown(new Date(2026, 11, 24).getTime(), t)), [false, 1, 0, 0, 0])
expect('Nov 28 2026 12:00:00', pick(getCountdown(new Date(2026, 10, 28, 12, 0, 0).getTime(), t)), [false, 26, 12, 0, 0])
expect('Dec 24 23:59:59', pick(getCountdown(new Date(2026, 11, 24, 23, 59, 59).getTime(), t)), [false, 0, 0, 0, 1])
expect('sub-second remainder floors', pick(getCountdown(t.getTime() - 1500, t)), [false, 0, 0, 0, 1])
expect('at target -> done', pick(getCountdown(t.getTime(), t)), [true, 0, 0, 0, 0])
expect('after target never negative', pick(getCountdown(t.getTime() + 86_400_000 * 3, t)), [true, 0, 0, 0, 0])
expect('Jan 1 2026 00:00', pick(getCountdown(new Date(2026, 0, 1).getTime(), t)), [false, 358, 0, 0, 0])
console.log(failures ? `\n${failures} FAILED` : '\nALL PASS')
process.exit(failures ? 1 : 0)
