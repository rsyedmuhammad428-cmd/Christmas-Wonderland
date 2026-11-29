export const WISHES: string[] = [
  'May your home be warm, your table full, and your evenings long with the people you love.',
  'Wishing you a quiet moment by the window, snow falling, and nothing at all to hurry for.',
  'May every light you hang tonight find its way back to you in the new year.',
  'Here is to old songs, new memories, and one more slice of something sweet.',
  'May the people far away feel close tonight, and the ones close by feel like home.',
  'Wishing you the kind of Christmas morning that smells of cinnamon and pine.',
  'May your worries melt like snow on a warm doorstep.',
  'For every gift you give this year, may kindness come back twice.',
  'May your heart be light, your stockings heavy, and your cocoa hot.',
  'Wishing you a season of slow walks, bright windows and shared laughter.',
  'May the star on your tree remind you how far a little light can reach.',
  'Here is to the friends who feel like family and the family who feel like friends.',
  'May the new year open as gently as fresh snow on an untouched path.',
  'Wishing you peace in the quiet hours and joy in the noisy ones.',
  'May you find magic in small things: a ribbon, a candle, a hand to hold.',
  'Merry Christmas. May this one be the one you remember.',
]

/** Random wish that never repeats the previous index. */
export function randomWishIndex(previous: number | null, rand: () => number = Math.random): number {
  if (WISHES.length < 2) return 0
  let i = Math.floor(rand() * WISHES.length)
  if (i === previous) i = (i + 1) % WISHES.length
  return i
}

export interface GreetingCard {
  to: string
  from: string
  wish: string
}

export function cleanName(raw: string, fallback: string): string {
  const s = raw.replace(/\s+/g, ' ').trim().slice(0, 40)
  return s || fallback
}

export function cardToText(card: GreetingCard): string {
  return `Dear ${card.to},\n\n${card.wish}\n\nMerry Christmas,\n${card.from}\n\nSent from Christmas Wonderland: ${typeof location !== 'undefined' ? location.origin : ''}`
}
