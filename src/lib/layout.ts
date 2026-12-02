/** Same condition as the `narrow:` CSS variant (styles/index.css): the "3D stage + card" layout. */
export const NARROW_QUERY = 'not all and (min-width: 48rem) and (orientation: landscape)'

export const isNarrowLayout = () => window.matchMedia(NARROW_QUERY).matches
