import { useState } from 'react'
import { thumbnailUrl, type Episode } from '@/lib/api'
import { marginSlots, PANELS } from '@/lib/margins'
import { cn } from '@/lib/utils'

/** Home's Margins (spec §10): saved thumbnails on two tilted grids beside the heading and paste box, starter tiles
 *  in the empty slots. Decoration only: hidden from screen readers, ignores clicks, takes no space.
 *  Only Mull's own saved thumbnails; a Video without one is skipped. Mount it once Home's library has loaded:
 *  Videos added after that fade in. */
export function Margins({ episodes }: { episodes: Episode[] }) {
  const [missing, setMissing] = useState<ReadonlySet<string>>(new Set())
  const [shown] = useState(() => new Set(episodes.map((e) => e.id)))
  const slots = marginSlots(episodes.filter((e) => !missing.has(e.id)))
  return (
    <div aria-hidden data-margins className="margins">
      {(['left', 'right'] as const).map((side) => (
        <div key={side} className={cn('margins-panel', side === 'left' ? 'margins-left' : 'margins-right')}>
          {PANELS[side].map(({ slot, row, col }) => {
            const video = slots[slot - 1]
            return (
              <div
                key={slot}
                data-slot={slot}
                data-starter={video ? undefined : ''}
                style={{ gridRow: row, gridColumn: col }}
                className={cn('margins-tile', !video && 'margins-starter')}
              >
                {video && (
                  <img
                    key={video.id}
                    src={thumbnailUrl(video.id)}
                    alt=""
                    onError={() => setMissing((gone) => new Set(gone).add(video.id))}
                    className={cn('size-full object-cover', !shown.has(video.id) && 'motion-safe:margins-fade-in')}
                  />
                )}
              </div>
            )
          })}
        </div>
      ))}
    </div>
  )
}
