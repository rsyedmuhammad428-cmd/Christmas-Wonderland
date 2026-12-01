import { useEffect } from 'react'
import { useWonderStore } from '../store/useWonderStore'
import { CHOREOGRAPHY } from '../lib/choreography'
import { onScene, type SceneEvent } from '../lib/sceneEvents'
import { audio, type SfxName } from './engine'

/** Scene events → sound effects. */
const SFX: Partial<Record<SceneEvent, SfxName>> = {
  'gift:shake': 'shake',
  'gift:ribbon': 'tick',
  'gift:open': 'open',
  'gift:sparkle': 'sparkle',
  'gift:wrap': 'chime',
  'ornament:place': 'chime',
  'globe:shake': 'swirl',
  'santa:bells': 'sleighbells',
  'santa:whoosh': 'whoosh',
  'cottage:knock': 'knock',
  'wish:star': 'twinkle',
  'wish:copied': 'bell',
}

/**
 * Connects the audio engine to the store.
 *  - Turning music or sound on (a click) creates/resumes the AudioContext inside that gesture.
 *  - If music was left on last visit, it does NOT autoplay: it starts on the visitor's first
 *    interaction with the page (pointer or key), as browsers and §6 require.
 *  - Music level follows the active section's level in the choreography map.
 */
export function useAudio() {
  useEffect(() => {
    const st = useWonderStore.getState
    const apply = () => {
      const s = st()
      if ((s.musicOn || s.sfxOn) && !audio.ensure()) return
      audio.setSfx(s.sfxOn)
      audio.setMusic(s.musicOn)
      audio.setLevel(CHOREOGRAPHY[s.activeSection].music)
    }
    // Toggle changes are synchronous within the click handler, so ensure() runs inside the gesture.
    const unsubMusic = useWonderStore.subscribe(
      (s) => s.musicOn,
      () => apply(),
    )
    const unsubSfx = useWonderStore.subscribe(
      (s) => s.sfxOn,
      () => apply(),
    )
    const unsubSection = useWonderStore.subscribe(
      (s) => s.activeSection,
      (sec) => audio.setLevel(CHOREOGRAPHY[sec].music),
    )
    // Mobile browsers only unlock audio on a real activation: touchend/pointerup/click, not the
    // pointerdown that starts a scroll. So listen to all of them, and keep listening until the context
    // is actually running: a remembered "on", or an iOS interruption, then recovers on the next tap.
    const GESTURES = ['pointerup', 'touchend', 'click', 'keydown'] as const
    const unlock = () => {
      const s = st()
      if (!(s.musicOn || s.sfxOn)) return
      if (!audio.running) apply()
    }
    GESTURES.forEach((g) => window.addEventListener(g, unlock, { capture: true, passive: true }))
    const unsubEvents = onScene((e) => {
      const name = SFX[e]
      if (name && audio.started) audio.play(name)
    })
    return () => {
      unsubMusic()
      unsubSfx()
      unsubSection()
      unsubEvents()
      GESTURES.forEach((g) => window.removeEventListener(g, unlock, { capture: true }))
    }
  }, [])
}
