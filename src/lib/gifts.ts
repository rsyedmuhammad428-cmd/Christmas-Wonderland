import type { GiftId } from '../store/useWonderStore'

export interface GiftInfo {
  id: GiftId
  name: string
  box: string
  ribbon: string
  message: string
  from: string
}

/** The five gifts (§5.5). Shared by the Gifts section, the global gift card and (by id) the 3D gifts. */
export const GIFTS: GiftInfo[] = [
  { id: 'emerald', name: 'Emerald box, gold ribbon', box: '#0F3D2E', ribbon: '#D4AF72', from: 'The pines', message: 'A promise of quiet mornings: frost on the glass, something warm in your hands and nowhere to be.' },
  { id: 'ruby', name: 'Ruby box, gold ribbon', box: '#C62828', ribbon: '#D4AF72', from: 'The village', message: 'An open door in every cottage on the lane, and a seat by the fire whenever you need one.' },
  { id: 'champagne', name: 'Champagne gold box', box: '#D4AF72', ribbon: '#F5F1E8', from: 'The stars', message: 'One wish, kept safe until the moment you are ready to make it.' },
  { id: 'snow', name: 'Snow white box, emerald ribbon', box: '#F5F1E8', ribbon: '#0F3D2E', from: 'The first snowfall', message: 'A fresh page for the new year, as clean and bright as a field after the snow.' },
  { id: 'midnight', name: 'Midnight blue box, silver ribbon', box: '#13243A', ribbon: '#C9CED6', from: 'Santa', message: 'You were on the nice list. You were always on the nice list.' },
]

export const giftById = (id: GiftId) => GIFTS.find((g) => g.id === id)!
