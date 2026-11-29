export const SECTION_IDS = [
  'home',
  'wonderland',
  'snowglobe',
  'magic',
  'tree',
  'gifts',
  'santa',
  'countdown',
  'wishes',
  'finale',
] as const

export type SectionId = (typeof SECTION_IDS)[number]

export interface NavLink {
  id: SectionId
  label: string
}

/** Navbar order. "magic" and "finale" are reachable by scroll/CTA but kept out of the nav to keep it short. */
export const NAV_LINKS: NavLink[] = [
  { id: 'home', label: 'Home' },
  { id: 'wonderland', label: 'Wonderland' },
  { id: 'tree', label: 'Christmas Tree' },
  { id: 'gifts', label: 'Gifts' },
  { id: 'santa', label: 'Santa' },
  { id: 'countdown', label: 'Countdown' },
  { id: 'wishes', label: 'Wishes' },
]
