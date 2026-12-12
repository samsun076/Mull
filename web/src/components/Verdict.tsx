import { useId, useState } from 'react'
import type { Verdict } from '@/lib/api'
import { cn } from '@/lib/utils'
import { FloatingTip } from './FloatingTip'

/** Worth it?'s verdict, as the user reads it. */
const VERDICT_WORDS: Record<Verdict, string> = {
  tldr: 'TL;DR is enough',
  best_part: 'Watch the best part',
  full: 'Worth the full watch',
}

const LOOK: Record<Verdict, string> = {
  tldr: 'bg-verdict-tldr text-verdict-tldr-foreground',
  best_part: 'bg-verdict-best text-verdict-best-foreground',
  full: 'bg-verdict-full text-verdict-full-foreground',
}

/** A small pill with the verdict. With a `tldr`, hovering (or focusing) it shows the TL;DR, so Home can triage
 * without opening the Hub. */
export function VerdictChip({ verdict, tldr, className }: { verdict: Verdict; tldr?: string[]; className?: string }) {
  const tip = useId()
  const [near, setNear] = useState<DOMRect | null>(null) // where the chip is, while hovered
  const show = (event: { currentTarget: HTMLElement }) => {
    if (tldr?.length) setNear(event.currentTarget.getBoundingClientRect())
  }
  const hide = () => setNear(null)
  return (
    <>
      <span
        tabIndex={tldr?.length ? 0 : undefined}
        aria-describedby={near ? tip : undefined}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        className={cn(
          'inline-block rounded-pill px-verdict-x py-verdict-y text-verdict whitespace-nowrap',
          LOOK[verdict],
          className,
        )}
      >
        {VERDICT_WORDS[verdict]}
      </span>
      {near && tldr && (
        <FloatingTip id={tip} near={near}>
          <b className="block font-semibold">TL;DR</b>
          {tldr.map((line, i) => (
            <span key={i} className="block">
              {line}
            </span>
          ))}
        </FloatingTip>
      )}
    </>
  )
}
