import type { SectionId } from './sections'
import type { LightingMode } from '../theme/tokens'

export type SceneGroup = 'hero' | 'village' | 'magic' | 'tree' | 'gifts' | 'sky' | 'finale'
export type { LightingMode }

export interface SectionShot {
  camera: [number, number, number]
  target: [number, number, number]
  /**
   * Where the subject should sit on wide screens, in world units: positive = subject
   * appears right of centre (text column on the left). Ignored on portrait screens.
   */
  lateral: number
  /**
   * Optional phone (portrait) shot. Without it the rig derives one by pulling back and aiming lower.
   * Phones show the scene in the top ~half of the screen (Section stage), so subjects sit high in frame.
   */
  portrait?: { camera: [number, number, number]; target: [number, number, number] }
  group: SceneGroup
  /** 0..1 multiplier applied on top of the user's snow intensity */
  snowDensity: number
  lighting: LightingMode
  /** 0..1 music bed level (Phase 4) */
  music: number
}

/**
 * Scroll choreography map (ARCHITECTURE.md §5). The tree stands at the origin, about 5.6 units tall.
 * Phase 2: the camera rig eases between these shots. Phase 5: ScrollTrigger scrubs between them.
 */
export const CHOREOGRAPHY: Record<SectionId, SectionShot> = {
  home: { camera: [0, 1.9, 10], target: [0, 2.4, 0], lateral: 2.5, group: 'hero', snowDensity: 0.7, lighting: 'firelight', music: 0.6 },
  wonderland: { camera: [8, 5, 17], target: [0, 1.4, -6], lateral: 1.5, group: 'village', snowDensity: 0.9, lighting: 'moonlit', music: 0.7 },
  // Snow globe on its stump at (8.6, 0, 8.2); the tree glows in the background.
  snowglobe: { camera: [6.9, 2.5, 12.8], target: [8.6, 1.05, 8.2], lateral: -1.3, portrait: { camera: [8.2, 2.3, 13.2], target: [8.6, 0.35, 8.2] }, group: 'village', snowDensity: 0.5, lighting: 'showcase', music: 0.5 },
  magic: { camera: [-6, 3.6, 10], target: [0, 3.2, -2], lateral: -2.4, group: 'magic', snowDensity: 0.4, lighting: 'aurora', music: 0.6 },
  tree: { camera: [0, 3.1, 9.6], target: [0, 2.85, 0], lateral: 2.3, group: 'tree', snowDensity: 0.35, lighting: 'showcase', music: 0.5 },
  gifts: { camera: [0, 1.8, 11], target: [0, 3.4, 0], lateral: 0, portrait: { camera: [-0.2, 1.9, 15.5], target: [-0.2, -1.45, 1.5] }, group: 'gifts', snowDensity: 0.3, lighting: 'showcase', music: 0.5 },
  santa: { camera: [0, 5, 16], target: [0, 9, -10], lateral: 2.5, portrait: { camera: [0, 4, 24], target: [0, 11, -6] }, group: 'sky', snowDensity: 0.6, lighting: 'moonlit', music: 0.8 },
  countdown: { camera: [4, 2.6, 12], target: [0, 2.6, 0], lateral: 0, group: 'hero', snowDensity: 0.5, lighting: 'firelight', music: 0.4 },
  wishes: { camera: [0, 6, 12], target: [0, 14, -8], lateral: 0, portrait: { camera: [0, 5, 12], target: [0, 11.5, -10] }, group: 'sky', snowDensity: 0.4, lighting: 'aurora', music: 0.4 },
  finale: { camera: [0, 2.4, 19], target: [0, 0.4, 0], lateral: 0, group: 'finale', snowDensity: 1, lighting: 'celebration', music: 0.9 },
}
