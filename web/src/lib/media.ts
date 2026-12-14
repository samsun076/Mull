/** Window widths the layout changes at. CSS media queries, so they live here, not in components. */
import { useEffect, useState } from 'react'

/** Wide enough for Home's Margins (spec §10). */
export const MARGINS_WIDE = '(min-width: 1100px)'

/** Room for List's Worth it? column; narrower, the stamp goes under the title so List never scrolls sideways. */
export const LIST_ROOMY = '(min-width: 900px)'

/** Whether the window matches `query` now, kept up to date. `fallback` where the browser can't say. */
export function useMediaQuery(query: string, fallback: boolean): boolean {
  const [matches, setMatches] = useState(() => window.matchMedia?.(query).matches ?? fallback)
  useEffect(() => {
    const media = window.matchMedia?.(query)
    if (!media) return
    const change = () => setMatches(media.matches)
    media.addEventListener?.('change', change)
    return () => media.removeEventListener?.('change', change)
  }, [query])
  return matches
}
