import { ChevronDown, RotateCw } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { HowMuch } from '@/components/HowMuch'
import { TimeChip } from '@/components/TimeChip'
import { Button } from '@/components/ui/button'
import { aiName, getTaste, type AdBreak, type OlderSummary, type Summary, type Taste, type Topic, type WorthIt } from '@/lib/api'
import { clock, day, partsLength, worthIf, writtenAt } from '@/lib/format'
import { openSettings } from '@/lib/route'
import type { Player } from '@/lib/player'
import { VerdictChip } from './Verdict'

const MENTIONED_SHOWN = 8 // the top ones; the rest behind Show more…
const MENTIONED_ALL_UP_TO = 10 // …unless there are only this many

/** The 7 parts of an Episode's Summary (spec §6.6), Worth it? first (an old Summary without it offers a Rewrite), with its Ad breaks as grey blocks in the Topic timeline. Every ▶
 * plays that moment. A part with nothing in it (often so in a short video) is hidden. Under them: **Rewrite** (only once the Episode is ready; `rewriting` while it is being written
 * again or waits for an AI) and **Older versions**, which makes the one picked the current Summary (`canPick`: not
 * while the Summary is being written). **Ask about this** on a Topic starts a new Chat about it (`onAsk`). */
export function SummaryView({
  video,
  summary,
  player,
  older,
  canRewrite,
  rewriting,
  canPick,
  onRewrite,
  onPick,
  onAsk,
}: {
  /** The Video's id: How much was worth it? is kept for it. */
  video?: string
  summary: Summary
  player: Player
  older: OlderSummary[]
  canRewrite: boolean
  rewriting: boolean
  canPick: boolean
  onRewrite: () => void
  onPick: (version: string) => void
  onAsk: (topic: Topic) => void
}) {
  return (
    <div className="flex flex-col gap-summary-gap">
      {summary.worth_it ? (
        <WorthItPart
          video={video}
          worth={summary.worth_it}
          player={player}
          rewrite={{ can: canRewrite && !rewriting, onRewrite }}
        />
      ) : (
        <button
          disabled={!canRewrite}
          onClick={onRewrite}
          className="self-start text-meta font-medium text-primary disabled:text-dim"
        >
          Rewrite to get Worth it?
        </button>
      )}
      <Part title="Theme">
        <p className="font-display text-theme">{summary.theme}</p>
      </Part>
      <Part title="Key points">
        <ol className="flex flex-col">
          {summary.key_points.map((point, i) => (
            <li key={i} className="flex gap-kp-gap border-b border-border py-kp-y text-read">
              <span aria-hidden className="w-kp-num shrink-0 pt-kp-num-top font-mono text-meta text-dim">
                {i + 1}
              </span>
              <span>
                {point.text}{' '}
                <TimeChip seconds={point.time} player={player} speaker={point.speaker} quote={point.quote} />
              </span>
            </li>
          ))}
        </ol>
      </Part>
      {summary.topics.length > 0 && (
        <Part title="Topic timeline">
          {/* One time column for every row, as wide as the widest chip (an h:mm:ss one is wider than m:ss). */}
          <ol className="grid grid-cols-[minmax(var(--spacing-chapter-time),max-content)_1fr] gap-x-toast-gap">
            {timeline(summary).map((row) =>
              row.ad ? (
                <AdRow key={`ad-${row.ad.start}`} ad={row.ad} player={player} />
              ) : (
                <TopicRow key={row.topic.start} topic={row.topic} player={player} onAsk={onAsk} />
              ),
            )}
          </ol>
        </Part>
      )}
      {summary.guests.length > 0 && (
        <Part title="Guest">
          <div className="flex flex-col gap-bio-gap">
            {summary.guests.map((guest, i) => (
              <div key={i} className="flex gap-bio-gap">
                <span
                  aria-hidden
                  className="grid size-bio-avatar shrink-0 place-items-center rounded-pill bg-speaker font-bold text-primary-foreground"
                >
                  {initials(guest.name)}
                </span>
                <div>
                  <b className="font-semibold">{guest.name}</b>
                  <p className="mt-meta-gap text-read">{guest.bio}</p>
                </div>
              </div>
            ))}
          </div>
        </Part>
      )}
      {summary.mentioned.length > 0 && <Mentioned items={summary.mentioned} player={player} />}
      {summary.quotes.length > 0 && (
        <Part title="Best quotes">
          <div className="flex flex-col gap-quote-gap">
            {summary.quotes.map((quote, i) => (
              <figure key={i} className="border-l-2 border-primary pl-quote-x">
                <blockquote className="text-read">“{quote.text}”</blockquote>
                <figcaption className="mt-meta-gap flex items-center gap-note-gap text-meta text-muted-foreground">
                  {quote.speaker}
                  <TimeChip seconds={quote.time} player={player} speaker={quote.speaker} quote={quote.text} />
                </figcaption>
              </figure>
            ))}
          </div>
        </Part>
      )}
      <footer className="flex items-center gap-note-gap border-t border-border pt-kp-y text-meta text-muted-foreground">
        <span className="min-w-0 truncate">
          Written by {aiName(summary.ai)} · {day(summary.written.slice(0, 10)).replace(/, \d+$/, '')}
        </span>
        <span className="ml-auto flex shrink-0 gap-acts-gap">
          <Button
            size="sm"
            variant="secondary"
            disabled={!canRewrite}
            onClick={onRewrite}
            className="h-small-button-height px-small-button-x"
          >
            <RotateCw aria-hidden className={rewriting ? 'size-icon-sm animate-spin' : 'size-icon-sm'} />
            {rewriting ? 'Rewriting…' : 'Rewrite'}
          </Button>
          {older.length > 0 && <OlderVersions older={older} disabled={!canPick} onPick={onPick} />}
        </span>
      </footer>
    </div>
  )
}

/** The Taste notes as they are now (Settings › Taste), or null until known, and a way to show newer ones. */
function useTaste(): [Taste | null, (now: Taste) => void] {
  const [taste, setTaste] = useState<Taste | null>(null)
  useEffect(() => {
    let live = true
    void getTaste().then((now) => live && setTaste(now))
    return () => {
      live = false
    }
  }, [])
  return [taste, setTaste]
}

/** Worth it?: the verdict and why, "Worth it if…" (what would make it worth more), its parts with ▶ and their total,
 * the TL;DR and who it's for. **For you** (to Settings › Taste) only when approved Taste notes shaped it. Once notes
 * are shared, a verdict written without them or with older ones offers **Rewrite with current notes** (`rewrite`;
 * the old verdict stays until the new one is saved). Also shown on its own while the rest of the first Summary is
 * written. With `video`, How much was worth it? closes it (ticket 51). */
export function WorthItPart({
  video,
  worth,
  player,
  rewrite,
}: {
  video?: string
  worth: WorthIt
  player: Player
  rewrite?: { can: boolean; onRewrite: () => void }
}) {
  const [taste, setTaste] = useTaste()
  const parts = worth.parts
  const total = parts.reduce((sum, part) => sum + part.end - part.start, 0)
  const stale = rewrite && taste?.sharing && worth.taste !== taste.revision
  const [lead, rest] = worthIf(worth.if ?? '')
  return (
    <Part
      title="Worth it?"
      end={
        worth.for_you && (
          <a
            href="#/settings"
            onClick={(event) => {
              event.preventDefault()
              openSettings()
            }}
            className="text-meta font-medium text-primary"
          >
            For you
          </a>
        )
      }
    >
      <div className="flex flex-col gap-worth-gap rounded-lg bg-card2 p-worth">
        <p className="flex flex-wrap items-center gap-note-gap text-read">
          <VerdictChip verdict={worth.verdict} />
          <span>{worth.reason}</span>
        </p>
        {worth.if && (
          <p className="text-ui text-muted-foreground">
            {lead && <b className="font-semibold text-foreground">{lead}</b>} {rest}
          </p>
        )}
        {parts.length > 0 && (
          <div>
            <p className="mb-meta-gap flex justify-between text-meta text-muted-foreground">
              <span>
                {worth.verdict === 'full' ? 'If you’re short on time' : parts.length === 1 ? 'Best part' : 'Best parts'}
              </span>
              <span>
                {parts.length} {parts.length === 1 ? 'part' : 'parts'} · {partsLength(total)}
              </span>
            </p>
            <ul aria-label="Parts" className="flex flex-col gap-meta-gap text-ui">
              {parts.map((part) => (
                <li key={part.start} className="flex flex-wrap items-baseline gap-note-gap">
                  <TimeChip seconds={part.start} player={player} />
                  <span className="font-mono text-meta text-dim">
                    {clock(part.start)}–{clock(part.end)}
                  </span>
                  {part.why && <span>{part.why}</span>}
                </li>
              ))}
            </ul>
          </div>
        )}
        <ul aria-label="TL;DR" className="list-disc pl-tldr-x text-read">
          {worth.tldr.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
        <dl className="grid grid-cols-[var(--spacing-worth-label)_1fr] gap-y-meta-gap text-ui">
          <dt className="text-muted-foreground">Who it's for</dt>
          <dd>{worth.for}</dd>
        </dl>
        {stale && (
          <p className="flex flex-wrap items-center gap-note-gap border-t border-border pt-kp-y text-meta text-muted-foreground">
            {worth.taste ? 'Your Taste notes changed since this verdict.' : 'Judged without your Taste notes.'}
            <Button
              size="sm"
              variant="secondary"
              disabled={!rewrite.can}
              onClick={rewrite.onRewrite}
              className="h-small-button-height px-small-button-x"
            >
              Rewrite with current notes
            </Button>
          </p>
        )}
        {video && taste && <HowMuch video={video} taste={taste} onTaste={setTaste} />}
      </div>
    </Part>
  )
}

/** "Older versions · 2": a menu of the other versions (when written, and its Theme). Picking one makes it current. */
function OlderVersions({
  older,
  disabled,
  onPick,
}: {
  older: OlderSummary[]
  disabled: boolean
  onPick: (version: string) => void
}) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (event: Event) => !box.current?.contains(event.target as Node) && setOpen(false)
    const escape = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('mousedown', away)
      document.removeEventListener('keydown', escape)
    }
  }, [open])
  return (
    <span ref={box} className="relative">
      <Button
        size="sm"
        variant="secondary"
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="h-small-button-height px-small-button-x"
      >
        Older versions · {older.length}
        <ChevronDown aria-hidden className="size-icon-sm" />
      </Button>
      {open && (
        <ul
          role="menu"
          aria-label="Older versions"
          className="absolute right-0 bottom-full z-50 mb-tip-edge w-tip-width rounded-lg bg-popover p-menu-pad text-popover-foreground shadow-tip"
        >
          {older.map((version) => (
            <li key={version.version} role="none">
              <button
                role="menuitem"
                onClick={() => {
                  setOpen(false)
                  onPick(version.version)
                }}
                className="block w-full rounded-md px-menu-item-x py-menu-item-y text-left hover:bg-card2"
              >
                <span className="block text-meta text-muted-foreground">
                  {writtenAt(version.written)} · {aiName(version.ai)}
                </span>
                <span className="line-clamp-2 text-tip">{version.theme}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </span>
  )
}

function Part({ title, end, children }: { title: string; end?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <div className="mb-label-bottom flex items-baseline justify-between gap-note-gap">
        <h2 className="font-display text-section">{title}</h2>
        {end}
      </div>
      {children}
    </section>
  )
}

/** The guest's own work first, then the rest by importance: the top 8 (or all, up to 10), then Show more. */
function Mentioned({ items, player }: { items: Summary['mentioned']; player: Player }) {
  const [all, setAll] = useState(false)
  const folds = items.length > MENTIONED_ALL_UP_TO
  const shown = folds && !all ? items.slice(0, MENTIONED_SHOWN) : items
  return (
    <Part title="Mentioned">
      <ul className="flex flex-col gap-mention-gap">
        {shown.map((item, i) => (
          <li key={i} className="flex items-center gap-kp-gap rounded-lg bg-card2 px-mention-x py-mention-y">
            <span className="w-mention-kind shrink-0 text-kind wrap-anywhere text-muted-foreground uppercase">{item.kind}</span>
            <div className="min-w-0 flex-1">
              {item.url ? (
                <a href={item.url} target="_blank" rel="noreferrer" className="text-mention font-semibold hover:text-primary">
                  {item.name}
                </a>
              ) : (
                <b className="text-mention font-semibold">{item.name}</b>
              )}
              {item.note && <small className="block text-meta text-muted-foreground">{item.note}</small>}
            </div>
            {item.time !== null && <TimeChip seconds={item.time} player={player} />}
          </li>
        ))}
      </ul>
      {folds && (
        <button onClick={() => setAll(!all)} className="mt-label-bottom text-meta font-medium text-primary">
          {all ? 'Show less' : 'Show more'}
        </button>
      )}
    </Part>
  )
}

/** The Topics with the Ad breaks between them, as small grey "Ad" blocks, in time order. */
type Row = { at: number; topic: Summary['topics'][number]; ad: null } | { at: number; topic: null; ad: AdBreak }

function timeline(summary: Summary): Row[] {
  const rows: Row[] = [
    ...summary.topics.map((topic) => ({ at: topic.start, topic, ad: null })),
    ...(summary.ad_breaks ?? []).map((ad) => ({ at: ad.start, topic: null, ad })),
  ]
  return rows.sort((a, b) => a.at - b.at || (a.ad ? -1 : 1))
}

function TopicRow({
  topic,
  player,
  onAsk,
}: {
  topic: Summary['topics'][number]
  player: Player
  onAsk: (topic: Topic) => void
}) {
  return (
    <li className="group col-span-2 grid grid-cols-subgrid items-baseline py-chapter-y">
      <span>
        <TimeChip seconds={topic.start} player={player} />
      </span>
      <span>
        <b className="text-chapter font-semibold">{topic.title}</b>
        <span className="ml-note-gap font-mono text-meta text-dim">
          {clock(topic.start)}–{clock(topic.end)}
        </span>
        <button
          onClick={() => onAsk({ title: topic.title, start: topic.start, end: topic.end })}
          className="ml-note-gap text-meta font-medium text-primary opacity-0 group-hover:opacity-100 focus:opacity-100">
          Ask about this
        </button>
        {topic.gist && <small className="block text-meta text-muted-foreground">{topic.gist}</small>}
      </span>
    </li>
  )
}

/** An Ad break in the Topic timeline: a small grey "Ad" block. */
function AdRow({ ad, player }: { ad: AdBreak; player: Player }) {
  return (
    <li className="col-span-2 grid grid-cols-subgrid items-baseline py-chapter-y">
      <span>
        <TimeChip seconds={ad.start} player={player} />
      </span>
      <span className="text-meta text-dim">Ad · {clock(ad.end - ad.start)}</span>
    </li>
  )
}

function initials(name: string): string {
  const words = name.split(/\s+/).filter(Boolean)
  return (words[0]?.[0] ?? '') + (words.length > 1 ? words.at(-1)![0] : '')
}
