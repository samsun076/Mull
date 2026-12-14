import { Play } from 'lucide-react'
import { useId, useState } from 'react'
import { clock } from '@/lib/format'
import type { Player } from '@/lib/player'
import { FloatingTip } from './FloatingTip'

/**
 * A tiny mono ▶ pill: click plays the video from that moment. With a `quote`, hovering (or focusing) it shows the
 * Speaker and the quote.
 */
export function TimeChip({
  seconds,
  player,
  speaker,
  quote,
}: {
  seconds: number
  player: Player
  speaker?: string
  quote?: string
}) {
  const at = clock(seconds)
  const tip = useId()
  const [near, setNear] = useState<DOMRect | null>(null) // where the chip is, while hovered
  const show = (event: { currentTarget: HTMLElement }) => {
    if (quote) setNear(event.currentTarget.getBoundingClientRect())
  }
  const hide = () => setNear(null)
  return (
    <>
      <button
        aria-label={`Play from ${at}`}
        aria-describedby={near ? tip : undefined}
        onClick={() => player.seek(seconds)}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        className="inline-flex h-chip-height items-center gap-0.5 rounded-chip bg-chip pr-chip-right pl-chip-left font-mono text-time-chip font-medium whitespace-nowrap text-chip-foreground hover:bg-primary hover:text-primary-foreground"
      >
        <Play aria-hidden className="size-chip-icon fill-current" />
        {at}
      </button>
      {near && (
        <FloatingTip id={tip} near={near}>
          <b className="block font-semibold">{speaker}</b>“{quote}”
        </FloatingTip>
      )}
    </>
  )
}
