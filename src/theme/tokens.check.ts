// Run with: node src/theme/tokens.check.ts
// Fails if the build-time fallbacks in styles/index.css drift from PALETTE.
import { readFileSync } from 'node:fs'
import { PALETTE, PALETTE_CSS_VAR, type PaletteKey } from './tokens.ts'

const css = readFileSync(new URL('../styles/index.css', import.meta.url), 'utf8')
let failures = 0
for (const key of Object.keys(PALETTE) as PaletteKey[]) {
  const name = PALETTE_CSS_VAR[key]
  const m = css.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`))
  const got = m?.[1]?.toUpperCase()
  const ok = got === PALETTE[key].toUpperCase()
  if (!ok) failures++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  css=${got ?? 'missing'}  tokens=${PALETTE[key]}`)
}
console.log(failures ? `\n${failures} FAILED` : '\nALL PASS')
process.exit(failures ? 1 : 0)
