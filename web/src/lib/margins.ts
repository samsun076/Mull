/** Home's Margins (spec §10): two tilted 3 × 2 grids of thumbnails beside the heading and paste box.
 *  Design: docs/design/collage/ (collage.css, preview.html). */
import { useEffect, useState } from 'react'

export const SLOTS = 12

/** Which Video sits in each of the 12 slots (index 0 is slot 1); null is a starter tile.
 *  Give the Videos that have a saved thumbnail, newest added first (as Home has them). In order of addition they fill
 *  slots 1 to 12; from the 13th on, each one overwrites the oldest slot. So only the newest twelve show. */
export function marginSlots<T extends { added?: string | null }>(videos: T[]): (T | null)[] {
  const oldestFirst = [...videos].reverse().map((video, order) => ({ video, order }))
  // By when they were added; the order given breaks ties (and covers a missing time).
  oldestFirst.sort((a, b) => (a.video.added ?? '').localeCompare(b.video.added ?? '') || a.order - b.order)
  const slots: (T | null)[] = Array(SLOTS).fill(null)
  oldestFirst.forEach(({ video }, n) => (slots[n % SLOTS] = video))
  return slots
}

/** Where each slot sits: its panel, row and column. Left 3 1 9 / 7 5 11, right 10 2 4 / 12 6 8.
 *  Each panel lists its six slots in slot order (that order also picks a starter tile's look). */
export const PANELS = {
  left: [
    { slot: 1, row: 1, col: 2 },
    { slot: 3, row: 1, col: 1 },
    { slot: 5, row: 2, col: 2 },
    { slot: 7, row: 2, col: 1 },
    { slot: 9, row: 1, col: 3 },
    { slot: 11, row: 2, col: 3 },
  ],
  right: [
    { slot: 2, row: 1, col: 2 },
    { slot: 4, row: 1, col: 3 },
    { slot: 6, row: 2, col: 2 },
    { slot: 8, row: 2, col: 3 },
    { slot: 10, row: 1, col: 1 },
    { slot: 12, row: 2, col: 1 },
  ],
} as const

/** The Margins show only on a window at least this wide; narrower, Home looks as before. */
const WIDE = '(min-width: 1100px)'

/** True while the window is wide enough for the Margins. */
export function useMarginsWide(): boolean {
  const [wide, setWide] = useState(() => window.matchMedia?.(WIDE).matches ?? false)
  useEffect(() => {
    const query = window.matchMedia?.(WIDE)
    if (!query) return
    const change = () => setWide(query.matches)
    query.addEventListener?.('change', change)
    return () => query.removeEventListener?.('change', change)
  }, [])
  return wide
}
