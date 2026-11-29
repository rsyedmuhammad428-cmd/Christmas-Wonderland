/**
 * Tiny event bus for moments in the experience (gift shake, lid open, ornament placed, globe shaken,
 * sleigh passes…). The audio layer subscribes to these, so visuals never import audio code.
 */
export type SceneEvent =
  | 'gift:hover'
  | 'gift:shake'
  | 'gift:ribbon'
  | 'gift:open'
  | 'gift:sparkle'
  | 'gift:card'
  | 'gift:wrap'
  | 'ornament:place'
  | 'ornament:remove'
  | 'tree:lights'
  | 'globe:shake'
  | 'santa:bells'
  | 'santa:whoosh'
  | 'cottage:knock'
  | 'wish:star'
  | 'wish:copied'

type Listener = (event: SceneEvent, detail?: unknown) => void
const listeners = new Set<Listener>()

export function emitScene(event: SceneEvent, detail?: unknown) {
  for (const l of listeners) l(event, detail)
}

export function onScene(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
