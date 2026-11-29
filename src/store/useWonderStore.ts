import { create } from 'zustand'
import { persist, subscribeWithSelector } from 'zustand/middleware'
import type { SectionId } from '../lib/sections'
import { initialTier, type QualityTier } from '../quality/tiers'

export type SkyPreset = 'night' | 'dusk'
export type TreeLighting = 'warm' | 'candle' | 'frost'
export type OrnamentKind = 'bauble' | 'star' | 'bell' | 'ribbon'
export type OrnamentColor = 'red' | 'gold' | 'emerald' | 'snow' | 'midnight'
export type GiftId = 'emerald' | 'ruby' | 'champagne' | 'snow' | 'midnight'
export type GiftPhase = 'closed' | 'opening' | 'open'

/** Where the camera should look instead of the section shot (gift close-ups, the snow globe). */
export interface CameraFocus {
  pos: [number, number, number]
  look: [number, number, number]
  /** What the close-up is for (labels the Skip button). */
  kind?: 'gift' | 'globe'
}

export interface Ornament {
  id: number
  kind: OrnamentKind
  color: OrnamentColor
  /** Normalised position on the cone surface: height 0..1, angle in radians */
  h: number
  a: number
}

interface SettingsSlice {
  snowEnabled: boolean
  snowIntensity: number // 0..1
  musicOn: boolean
  sfxOn: boolean
  sky: SkyPreset
}

interface TreeState {
  lightsOn: boolean
  sparkleMode: boolean
  lighting: TreeLighting
  brushKind: OrnamentKind
  brushColor: OrnamentColor
  ornaments: Ornament[]
  nextId: number
}

interface RuntimeSlice {
  /**
   * Fixed at startup from the device: decides geometry counts, MSAA and shadow maps
   * (things that would need a remount or shader recompile to change).
   */
  baseQuality: QualityTier
  /** Adaptive at runtime (PerformanceMonitor): DPR, snow count, sparkles, fireflies. Never above baseQuality. */
  quality: QualityTier
  /** Current render pixel ratio chosen by the adaptive ladder. */
  renderDpr: number
  /** Last adaptive-quality decisions (newest last), for debugging and measurement. */
  qualityLog: string[]
  reducedMotion: boolean
  activeSection: SectionId
  /** Ref-counted lock: gift openings / globe shakes hold it so random Santa fly-bys wait. */
  interactionLocks: number
  tree: TreeState
  gifts: Record<GiftId, GiftPhase>
  santaFlightRequest: number
  globeShakeRequest: number
  /** WebGL layer is mounted (false = poster fallback). */
  webglActive: boolean
  /** Shaders compiled and first frames rendered; drives the reveal transition. */
  sceneReady: boolean
  /** All below-the-fold sections have mounted (they mount one per task after first paint). */
  sectionsReady: boolean
  /** Bloom is armed by its own build stage, so its shader compile lands in a separate task from the composer's. */
  bloomArmed: boolean
  /** FXAA gets its own build stage too (compiling it together with bloom was a ~350 ms task). */
  aaArmed: boolean
  /** Latest gift-open request; the 3D GiftDirector plays the sequence (n makes repeat requests distinct). */
  giftRequest: { id: GiftId; n: number } | null
  /** Gift whose message card is showing (global overlay). */
  giftCard: GiftId | null
  cameraFocus: CameraFocus | null
  wrapRequest: number
  /** Target rotation of the tree (radians). Swipe on the stage or the Turn buttons; the 3D eases toward it. */
  treeSpin: number
  /** Santa is currently crossing the sky (drives the visible/announced status). */
  santaFlying: boolean
  /** Cottage whose door was knocked on (village message), shared by the 3D village and the HTML list. */
  openCottage: string | null
  /** Bumped by the Skip button / Escape: the running cinematic jumps to its end. */
  skipRequest: number
}

interface Actions {
  setSnowEnabled: (v: boolean) => void
  setSnowIntensity: (v: number) => void
  setMusicOn: (v: boolean) => void
  setSfxOn: (v: boolean) => void
  setSky: (v: SkyPreset) => void
  setQuality: (v: QualityTier) => void
  /** Only before the 3D scene mounts (geometry counts depend on it). */
  setBaseQuality: (v: QualityTier) => void
  setRenderDpr: (v: number) => void
  logQuality: (entry: string) => void
  setReducedMotion: (v: boolean) => void
  setActiveSection: (v: SectionId) => void
  lockInteraction: () => void
  unlockInteraction: () => void
  setTreeLights: (v: boolean) => void
  setSparkleMode: (v: boolean) => void
  setTreeLighting: (v: TreeLighting) => void
  setBrush: (kind: OrnamentKind, color: OrnamentColor) => void
  addOrnament: (h?: number, a?: number) => void
  removeLastOrnament: () => void
  resetTree: () => void
  setGiftPhase: (id: GiftId, phase: GiftPhase) => void
  resetGifts: () => void
  requestSantaFlight: () => void
  requestGlobeShake: () => void
  resetExperience: () => void
  setWebglActive: (v: boolean) => void
  setSceneReady: (v: boolean) => void
  setSectionsReady: (v: boolean) => void
  setBloomArmed: (v: boolean) => void
  setAaArmed: (v: boolean) => void
  /** Open a gift: plays the 3D sequence when the scene is up, otherwise shows the card straight away. */
  requestGiftOpen: (id: GiftId) => void
  showGiftCard: (id: GiftId | null) => void
  setCameraFocus: (f: CameraFocus | null) => void
  /** Wrap every gift up again (3D plays the reverse; state resets). */
  requestWrapAll: () => void
  spinTree: (delta: number) => void
  setSantaFlying: (v: boolean) => void
  setOpenCottage: (id: string | null) => void
  requestSkip: () => void
}

export type WonderState = SettingsSlice & RuntimeSlice & Actions

const initialTree = (): TreeState => ({
  lightsOn: true,
  sparkleMode: false,
  lighting: 'warm',
  brushKind: 'bauble',
  brushColor: 'gold',
  ornaments: [],
  nextId: 1,
})

const initialGifts = (): Record<GiftId, GiftPhase> => ({
  emerald: 'closed',
  ruby: 'closed',
  champagne: 'closed',
  snow: 'closed',
  midnight: 'closed',
})

export const MAX_ORNAMENTS = 60

const START_TIER: QualityTier = initialTier()

export const useWonderStore = create<WonderState>()(
  subscribeWithSelector(
    persist(
      (set) => ({
        snowEnabled: true,
        snowIntensity: 0.6,
        musicOn: false, // never autoplay; the first start needs a user gesture
        sfxOn: false,
        sky: 'night',

        baseQuality: START_TIER,
        quality: START_TIER,
        renderDpr: 1,
        qualityLog: [],
        reducedMotion: false,
        activeSection: 'home',
        interactionLocks: 0,
        tree: initialTree(),
        gifts: initialGifts(),
        santaFlightRequest: 0,
        globeShakeRequest: 0,
        webglActive: false,
        sceneReady: false,
        sectionsReady: false,
        bloomArmed: false,
        aaArmed: false,
        giftRequest: null,
        giftCard: null,
        cameraFocus: null,
        wrapRequest: 0,
        treeSpin: 0,
        santaFlying: false,
        openCottage: null,
        skipRequest: 0,

        setWebglActive: (webglActive) => set({ webglActive }),
        setSceneReady: (sceneReady) => set({ sceneReady }),
        setSectionsReady: (sectionsReady) => set({ sectionsReady }),
        setBloomArmed: (bloomArmed) => set({ bloomArmed }),
        setAaArmed: (aaArmed) => set({ aaArmed }),
        requestGiftOpen: (id) =>
          set((s) => {
            // Already open, or no 3D: show the message straight away.
            if (s.gifts[id] === 'open' || !s.webglActive || !s.sceneReady) {
              return { gifts: { ...s.gifts, [id]: 'open' }, giftCard: id }
            }
            if (s.gifts[id] === 'opening') return s
            return { giftRequest: { id, n: (s.giftRequest?.n ?? 0) + 1 } }
          }),
        showGiftCard: (giftCard) => set({ giftCard }),
        setCameraFocus: (cameraFocus) => set({ cameraFocus }),
        setOpenCottage: (openCottage) => set({ openCottage }),
        requestSkip: () => set((s) => ({ skipRequest: s.skipRequest + 1 })),
        setSantaFlying: (santaFlying) => set({ santaFlying }),
        spinTree: (delta) => set((s) => ({ treeSpin: s.treeSpin + delta })),
        requestWrapAll: () => set((s) => ({ wrapRequest: s.wrapRequest + 1, giftCard: null, cameraFocus: null })),
        setSnowEnabled: (snowEnabled) => set({ snowEnabled }),
        setSnowIntensity: (v) => set({ snowIntensity: Math.min(1, Math.max(0, v)) }),
        setMusicOn: (musicOn) => set({ musicOn }),
        setSfxOn: (sfxOn) => set({ sfxOn }),
        setSky: (sky) => set({ sky }),
        // Never above the startup tier: geometry was built for it.
        setQuality: (quality) =>
          set((s) => {
            const order = ['low', 'medium', 'high']
            return { quality: order.indexOf(quality) > order.indexOf(s.baseQuality) ? s.baseQuality : quality }
          }),
        setRenderDpr: (renderDpr) => set({ renderDpr }),
        setBaseQuality: (baseQuality) => set({ baseQuality, quality: baseQuality }),
        logQuality: (entry) =>
          set((s) => ({ qualityLog: [...s.qualityLog.slice(-19), `${Math.round(performance.now())}ms ${entry}`] })),
        setReducedMotion: (reducedMotion) => set({ reducedMotion }),
        setActiveSection: (activeSection) => set({ activeSection }),
        lockInteraction: () => set((s) => ({ interactionLocks: s.interactionLocks + 1 })),
        unlockInteraction: () => set((s) => ({ interactionLocks: Math.max(0, s.interactionLocks - 1) })),

        setTreeLights: (lightsOn) => set((s) => ({ tree: { ...s.tree, lightsOn } })),
        setSparkleMode: (sparkleMode) => set((s) => ({ tree: { ...s.tree, sparkleMode } })),
        setTreeLighting: (lighting) => set((s) => ({ tree: { ...s.tree, lighting } })),
        setBrush: (brushKind, brushColor) => set((s) => ({ tree: { ...s.tree, brushKind, brushColor } })),
        addOrnament: (h, a) =>
          set((s) => {
            if (s.tree.ornaments.length >= MAX_ORNAMENTS) return s
            const n = s.tree.nextId
            // Keyboard placement uses a golden-angle spiral so ornaments spread evenly.
            const orn: Ornament = {
              id: n,
              kind: s.tree.brushKind,
              color: s.tree.brushColor,
              h: h ?? 0.12 + ((n * 0.137) % 0.76),
              a: a ?? n * 2.39996,
            }
            return { tree: { ...s.tree, ornaments: [...s.tree.ornaments, orn], nextId: n + 1 } }
          }),
        removeLastOrnament: () => set((s) => ({ tree: { ...s.tree, ornaments: s.tree.ornaments.slice(0, -1) } })),
        resetTree: () => set({ tree: initialTree(), treeSpin: 0 }),

        setGiftPhase: (id, phase) => set((s) => ({ gifts: { ...s.gifts, [id]: phase } })),
        resetGifts: () => set({ gifts: initialGifts() }),
        requestSantaFlight: () => set((s) => ({ santaFlightRequest: s.santaFlightRequest + 1 })),
        requestGlobeShake: () => set((s) => ({ globeShakeRequest: s.globeShakeRequest + 1 })),
        resetExperience: () => set({ tree: initialTree(), gifts: initialGifts(), interactionLocks: 0 }),
      }),
      {
        name: 'christmas-wonderland:settings',
        version: 1,
        // Only user settings persist; scene state starts fresh on each visit.
        partialize: (s): SettingsSlice => ({
          snowEnabled: s.snowEnabled,
          snowIntensity: s.snowIntensity,
          musicOn: s.musicOn,
          sfxOn: s.sfxOn,
          sky: s.sky,
        }),
      },
    ),
  ),
)
