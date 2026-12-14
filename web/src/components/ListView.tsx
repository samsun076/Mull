import { useEffect, useState } from 'react'
import type { Episode } from '@/lib/api'
import { length, statusText, whenDay } from '@/lib/format'
import { worthWatching, type Shelf } from '@/lib/library'
import { openHub } from '@/lib/route'
import { cn } from '@/lib/utils'
import { NewBadge } from './InTheWorks'
import { Thumbnail } from './Thumbnail'
import { VerdictStamp } from './Verdict'

/** Home's List view: a Shows sidebar beside dense rows (Worth it?, length, added, last opened). */
export function ListView({
  episodes,
  shelves,
  show,
  onShow,
  worthOn,
  onWorth,
}: {
  episodes: Episode[]
  shelves: Shelf[]
  show: string | null
  onShow: (show: string | null) => void
  worthOn: boolean
  onWorth: () => void
}) {
  const worth = worthWatching(episodes)
  const roomy = useRoomy()
  const shown = worthOn ? worth : episodes.filter((e) => show === null || e.show === show)
  return (
    <div className="grid grid-cols-[var(--spacing-sidebar)_1fr] items-start gap-list-gap pb-hero-bottom">
      <nav aria-label="Channels" className="flex flex-col gap-meta-gap">
        <SideButton on={show === null && !worthOn} onClick={() => onShow(null)} name="All Videos" count={episodes.length} />
        {worth.length > 0 && <SideButton on={worthOn} onClick={onWorth} name="Worth watching" count={worth.length} />}
        <h4 className="mx-nav-x mt-nav-top mb-nav-y text-label text-muted-foreground uppercase">Channels</h4>
        {shelves.map((shelf) => (
          <SideButton
            key={shelf.show}
            on={show === shelf.show}
            onClick={() => onShow(shelf.show)}
            name={shelf.show}
            count={shelf.episodes.length}
          />
        ))}
      </nav>
      <table className="w-full border-collapse">
        <thead>
          <tr className="text-left text-label text-muted-foreground">
            <th className="w-list-thumb-col border-b px-list-x pb-list-head" />
            <th className="border-b px-list-x pb-list-head font-semibold">Video</th>
            {roomy && <th className="w-list-worth-col border-b px-list-x pb-list-head font-semibold">Worth it?</th>}
            <th className="border-b px-list-x pb-list-head font-semibold">Length</th>
            <th className="border-b px-list-x pb-list-head font-semibold">Added</th>
            <th className="border-b px-list-x pb-list-head font-semibold">Opened</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((episode) => (
            <tr key={episode.id} onClick={() => openHub(episode.id)} className="cursor-pointer hover:bg-card">
              <td className="border-b px-list-x py-list-y">
                <Thumbnail id={episode.id} className={cn('w-list-thumb rounded-sm', episode.status === 'failed' && 'grayscale')} />
              </td>
              <td className="border-b px-list-x py-list-y">
                <div className="font-semibold">
                  {episode.new && <NewBadge />}
                  {episode.title}
                </div>
                <div className={cn('text-meta', episode.status === 'failed' ? 'text-destructive' : 'text-muted-foreground')}>
                  {episode.show}
                  {episode.status !== 'ready' && ` · ${episode.status === 'failed' ? episode.error?.message : statusText(episode)}`}
                </div>
                {!roomy && episode.worth_it && (
                  <div className="mt-meta-gap">
                    <VerdictStamp id={episode.id} worth={episode.worth_it} onPage />
                  </div>
                )}
              </td>
              {roomy && (
                <td className="border-b px-list-x py-list-y">
                  {episode.worth_it && <VerdictStamp id={episode.id} worth={episode.worth_it} onPage />}
                </td>
              )}
              <Num>{length(episode.duration)}</Num>
              <Num>{episode.added ? capital(whenDay(episode.added)) : '—'}</Num>
              <Num>{episode.status !== 'ready' ? '—' : episode.opened ? capital(whenDay(episode.opened)) : 'Not opened yet'}</Num>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Room for the Worth it? column: on a narrower window the stamp goes under the title, so List never scrolls sideways. */
const ROOMY = '(min-width: 900px)'

function useRoomy(): boolean {
  const [roomy, setRoomy] = useState(() => window.matchMedia?.(ROOMY).matches ?? true)
  useEffect(() => {
    const query = window.matchMedia?.(ROOMY)
    if (!query) return
    const change = () => setRoomy(query.matches)
    query.addEventListener?.('change', change)
    return () => query.removeEventListener?.('change', change)
  }, [])
  return roomy
}

function Num({ children }: { children: string }) {
  return <td className="border-b px-list-x py-list-y text-note whitespace-nowrap text-muted-foreground tabular-nums">{children}</td>
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

function SideButton({ on, onClick, name, count }: { on: boolean; onClick: () => void; name: string; count: number }) {
  return (
    <button
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        'flex h-side-button items-center gap-note-gap rounded-lg px-nav-x text-left text-chapter text-muted-foreground hover:bg-card2 hover:text-foreground',
        on && 'bg-card2 text-foreground',
      )}
    >
      <span className="min-w-0 truncate">{name}</span>{' '}
      <span className="ml-auto text-meta text-muted-foreground tabular-nums">{count}</span>
    </button>
  )
}
