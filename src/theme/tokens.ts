/**
 * Single source of truth for colour, sky, fog, light and aurora.
 *
 * - CSS: applyCssTokens() writes these onto :root at boot and on every sky change,
 *   so Tailwind utilities (var(--color-gold) …) and the poster sky follow it.
 *   The hex values repeated in styles/index.css @theme are only build-time fallbacks;
 *   `node src/theme/tokens.check.ts` fails if the two ever drift.
 * - 3D: the canvas reads SKY_PRESETS / LIGHTING_MODES directly.
 *
 * Erasable TypeScript only (no enums), so Node can run the check script directly.
 */

export const PALETTE = {
  emeraldDeep: '#071A14',
  forest: '#0F3D2E',
  xmasRed: '#C62828',
  gold: '#D4AF72',
  snow: '#F5F1E8',
  midnight: '#13243A',
  warm: '#FFDFA3',
} as const

export type PaletteKey = keyof typeof PALETTE

/** CSS custom property each palette entry is published as (matches the @theme names). */
export const PALETTE_CSS_VAR: Record<PaletteKey, string> = {
  emeraldDeep: '--color-emerald-deep',
  forest: '--color-forest',
  xmasRed: '--color-xmas-red',
  gold: '--color-gold',
  snow: '--color-snow',
  midnight: '--color-midnight',
  warm: '--color-warm',
}

export type SkyId = 'night' | 'dusk'

export interface SkyPreset {
  /** Sky dome gradient */
  zenith: string
  horizon: string
  /** Fog matches the horizon so the ground dissolves into the sky. */
  fog: string
  fogDensity: number
  /** Hemisphere light */
  hemiSky: string
  hemiGround: string
  hemiIntensity: number
  /** Moon: the cool key light */
  moonColor: string
  moonIntensity: number
  /** Warm fill around the tree: firelight / window glow */
  warmColor: string
  warmIntensity: number
  starOpacity: number
  snowGround: string
  aurora: { a: string; b: string; intensity: number }
  /** CSS poster (no-WebGL fallback and pre-load background) */
  poster: { top: string; mid: string; bottom: string; glow: string }
}

export const SKY_PRESETS: Record<SkyId, SkyPreset> = {
  night: {
    zenith: '#040A14',
    horizon: '#13243A',
    fog: '#0E1C2C',
    fogDensity: 0.026,
    hemiSky: '#6F86AD',
    hemiGround: '#0F3D2E',
    hemiIntensity: 0.42,
    moonColor: '#B9CBEA',
    moonIntensity: 1.1,
    warmColor: '#FFDFA3',
    warmIntensity: 1,
    starOpacity: 0.9,
    snowGround: '#9EABBE',
    aurora: { a: '#2E8B6A', b: '#D4AF72', intensity: 0.35 },
    poster: { top: '#0A1628', mid: '#0B2119', bottom: '#071A14', glow: 'rgba(255, 223, 163, 0.16)' },
  },
  dusk: {
    zenith: '#13243A',
    horizon: '#5B4A5E',
    fog: '#3A3A4E',
    fogDensity: 0.022,
    hemiSky: '#A9A3C4',
    hemiGround: '#0F3D2E',
    hemiIntensity: 0.8,
    moonColor: '#FFD3B0',
    moonIntensity: 0.8,
    warmColor: '#FFDFA3',
    warmIntensity: 1.15,
    starOpacity: 0.45,
    snowGround: '#BDB6C0',
    aurora: { a: '#2E8B6A', b: '#C62828', intensity: 0.15 },
    poster: { top: '#1B2A44', mid: '#223A3A', bottom: '#0F3D2E', glow: 'rgba(255, 223, 163, 0.28)' },
  },
}

export type LightingMode = 'firelight' | 'moonlit' | 'aurora' | 'showcase' | 'celebration'

/** Multipliers applied on top of the sky preset per section (choreography map). */
export const LIGHTING_MODES: Record<LightingMode, { warm: number; moon: number; hemi: number; exposure: number; aurora: number }> = {
  firelight: { warm: 1.15, moon: 0.7, hemi: 0.9, exposure: 1.0, aurora: 0.55 },
  moonlit: { warm: 0.55, moon: 1.2, hemi: 1.0, exposure: 0.95, aurora: 0.9 },
  aurora: { warm: 0.6, moon: 0.9, hemi: 1.05, exposure: 1.0, aurora: 1.4 },
  showcase: { warm: 1.3, moon: 0.8, hemi: 1.1, exposure: 1.08, aurora: 0.35 },
  celebration: { warm: 1.4, moon: 0.9, hemi: 1.0, exposure: 1.1, aurora: 1.3 },
}

/** Fairy-light colours for the tree decorator's glow modes. No neon: all stay in the warm/cool-white family. */
export const TREE_LIGHT_COLORS: Record<'warm' | 'candle' | 'frost', string> = {
  warm: '#FFDFA3',
  candle: '#FFB866',
  frost: '#DCE8FF',
}

/** Ornament colours (shared by the 2D preview and the 3D tree). */
export const ORNAMENT_COLORS = {
  red: '#C62828',
  gold: '#D4AF72',
  emerald: '#2E8B6A',
  snow: '#F5F1E8',
  midnight: '#3A5A8C',
} as const

/** Writes palette + active sky onto :root. Safe to call repeatedly. */
export function applyCssTokens(sky: SkyId, root: HTMLElement = document.documentElement): void {
  for (const key of Object.keys(PALETTE) as PaletteKey[]) root.style.setProperty(PALETTE_CSS_VAR[key], PALETTE[key])
  const p = SKY_PRESETS[sky].poster
  root.style.setProperty('--sky-top', p.top)
  root.style.setProperty('--sky-mid', p.mid)
  root.style.setProperty('--sky-bottom', p.bottom)
  root.style.setProperty('--sky-glow', p.glow)
  root.dataset.sky = sky
}
