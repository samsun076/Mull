import { Play, Star } from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'
import type { Brief, Verdict } from '@/lib/api'
import { clock, partsLength } from '@/lib/format'
import { openHub, openMoment } from '@/lib/route'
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

/** Hovering (or focusing) it shows the TL;DR (and, from a stamp's brief, For you, the reason, "Worth it if…" and
 * where the first part starts): where it is while hovered, and the props that do it. */
function useTldr(tldr?: string[], worth?: Brief) {
  const tip = useId()
  const [near, setNear] = useState<DOMRect | null>(null)
  const show = (event: { currentTarget: HTMLElement }) => {
    if (tldr?.length || worth?.reason) setNear(event.currentTarget.getBoundingClientRect())
  }
  const hide = () => setNear(null)
  const props = {
    'aria-describedby': near ? tip : undefined,
    onMouseEnter: show,
    onMouseLeave: hide,
    onFocus: show,
    onBlur: hide,
  }
  const starts = worth?.verdict !== 'tldr' && worth?.parts ? worth.best_at : null
  const box = near && (
    <FloatingTip id={tip} near={near}>
      {worth?.reason && (
        <span className="mb-meta-gap block">
          {worth.for_you && <b className="font-semibold">For you </b>}
          {worth.reason}
        </span>
      )}
      {worth?.if && <span className="mb-meta-gap block">{worth.if}</span>}
      {starts != null && <span className="mb-meta-gap block">Starts at {clock(starts)}</span>}
      {!!tldr?.length && (
        <>
          <b className="block font-semibold">TL;DR</b>
          {tldr.map((line, i) => (
            <span key={i} className="block">
              {line}
            </span>
          ))}
        </>
      )}
    </FloatingTip>
  )
  return { props, box }
}

/** A small pill with the verdict (the Summary tab). With a `tldr`, hovering (or focusing) it shows the TL;DR. */
export function VerdictChip({ verdict, tldr, className }: { verdict: Verdict; tldr?: string[]; className?: string }) {
  const { props, box } = useTldr(tldr)
  return (
    <>
      <span
        tabIndex={tldr?.length ? 0 : undefined}
        {...props}
        className={cn(
          'inline-block rounded-pill px-verdict-x py-verdict-y text-verdict whitespace-nowrap',
          LOOK[verdict],
          className,
        )}
      >
        {VERDICT_WORDS[verdict]}
      </span>
      {box}
    </>
  )
}

/**
 * Home's verdict stamp (spec §10), on an Episode's thumbnail (or in List's Worth it? column, `onPage`). Worth the full
 * watch is the loud one; Watch the best part shows where it starts and plays from there; TL;DR is enough is faint,
 * and left off the `small` row thumbnails, where it would compete with the other two. Each has its own backing, so it
 * reads on any picture. Hovering or focusing it shows the TL;DR.
 */
export function VerdictStamp({
  id,
  worth,
  small,
  onPage,
  className,
}: {
  id: string
  worth: Brief
  small?: boolean
  onPage?: boolean
  className?: string
}) {
  const { props, box } = useTldr(worth.tldr, worth)
  const faint = worth.verdict === 'tldr'
  if (faint && small) return null
  const icon = small ? 'size-stamp-icon-sm' : 'size-stamp-icon'
  const look = cn(
    'inline-flex items-center gap-stamp-gap rounded-stamp whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
    small || faint ? 'px-stamp-x-sm py-stamp-y-sm' : 'px-stamp-x py-stamp-y',
    small ? 'text-stamp-sm' : faint ? 'text-stamp-quiet' : worth.verdict === 'full' ? 'text-stamp-loud' : 'text-stamp',
    !onPage && !faint && 'shadow-stamp',
    className,
  )
  let stamp: ReactNode
  if (worth.verdict === 'best_part') {
    const at = worth.best_at ?? null
    const total = worth.parts && worth.total !== undefined ? partsLength(worth.total) : null // a card saved before parts: its time
    const words = VERDICT_WORDS.best_part + (worth.for_you ? ' for you' : '')
    const label =
      at === null
        ? words
        : total
          ? `${words}: ${worth.parts} ${worth.parts === 1 ? 'part' : 'parts'}, ${total} in all, from ${clock(at)}`
          : `${words}, from ${clock(at)}`
    stamp = (
      <button
        type="button"
        aria-label={label}
        {...props}
        onClick={(event) => {
          event.stopPropagation()
          if (at === null) openHub(id)
          else openMoment(id, at)
        }}
        className={cn(
          look,
          'cursor-pointer font-mono',
          onPage
            ? 'bg-chip text-chip-foreground hover:bg-primary hover:text-primary-foreground'
            : 'bg-stamp-glass text-stamp-glass-foreground backdrop-blur-stamp hover:bg-stamp-full hover:text-stamp-full-foreground',
        )}
      >
        <Play aria-hidden className={cn(icon, 'fill-current')} />
        {at === null ? <span className="font-sans">Best part</span> : total ? <span className="font-sans">{total}</span> : clock(at)}
      </button>
    )
  } else {
    const full = worth.verdict === 'full'
    stamp = (
      <span
        tabIndex={0}
        {...props}
        className={cn(
          look,
          full
            ? 'bg-stamp-full font-display font-extrabold text-stamp-full-foreground'
            : onPage
              ? 'text-muted-foreground shadow-stamp-faint'
              : 'bg-stamp-faint text-stamp-faint-foreground backdrop-blur-stamp',
        )}
      >
        <span className="sr-only">{VERDICT_WORDS[worth.verdict] + (worth.for_you ? ' for you' : '')}</span>
        {full && <Star aria-hidden className={cn(icon, 'fill-current')} />}
        <span aria-hidden>{full ? (small ? 'Worth it' : 'Full watch') : 'TL;DR'}</span>
      </span>
    )
  }
  return (
    <>
      {stamp}
      {box}
    </>
  )
}
