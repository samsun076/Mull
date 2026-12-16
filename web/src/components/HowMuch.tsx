import { ArrowRight, Check, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { answerWorthIt, restoreTaste, undoAnswer, WORTH_WORDS, type Taste, type Worth } from '@/lib/api'
import { openReview } from '@/lib/route'

const CHOICES: Worth[] = ['all', 'parts', 'tldr']

/**
 * How much was worth it? (ticket 51), under the Hub's Worth it?: one tap keeps **All of it**, **Just parts** or
 * **TL;DR** for this Video on this Mac (a new tap replaces it; nothing is sent, nothing is inferred from playing).
 * **Add why** is optional, **Undo** removes it. Once 3 replies from different Videos wait, **Review 3 replies** opens
 * Settings › Taste's review. An Undo of a reply that fed an accepted change offers the notes from before it.
 */
export function HowMuch({ video, taste, onTaste }: { video: string; taste: Taste; onTaste: (now: Taste) => void }) {
  const mine = taste.answers.find((a) => a.video === video)
  const [changing, setChanging] = useState(false)
  const [writing, setWriting] = useState(false)
  const [why, setWhy] = useState('')
  const [offer, setOffer] = useState<{ at: string; text: string } | null>(null)
  const [said, setSaid] = useState<string | null>(null)

  const pick = async (answer: Worth) => {
    setChanging(false)
    setWriting(false)
    setSaid(null)
    const now = await answerWorthIt(video, answer)
    if (now) onTaste(now)
  }
  const saveWhy = async () => {
    if (!mine || why.trim() === (mine.why ?? '')) return
    const now = await answerWorthIt(video, mine.answer, why.trim() || null)
    if (now) onTaste(now)
  }
  const undo = async () => {
    setWriting(false)
    const now = await undoAnswer(video)
    if (!now) return
    onTaste(now)
    setOffer(now.restore)
  }

  const box = 'flex flex-col gap-meta-gap border-t border-border pt-kp-y text-ui'

  if (offer)
    return (
      <div role="group" aria-label="Restore your notes?" className={box}>
        <b className="font-semibold">That reply helped change your Taste notes. Restore them as they were before?</b>
        <p className="text-meta text-muted-foreground">Before that change</p>
        <p className="whitespace-pre-line rounded-md bg-change-old px-prompt-x py-meta-gap">{offer.text}</p>
        <p className="text-meta text-muted-foreground">Now (later edits would be lost)</p>
        <p className="whitespace-pre-line rounded-md bg-change-new px-prompt-x py-meta-gap">{taste.notes || '(empty)'}</p>
        <div className="flex gap-button-gap">
          <Button size="sm" variant="secondary" className="h-small-button-height bg-background px-small-button-x"
            onClick={async () => {
              const now = await restoreTaste(offer.at)
              setOffer(null)
              if (now) {
                onTaste(now)
                setSaid('Your notes from before that change are back.')
              }
            }}>
            Restore
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setOffer(null)} className="h-small-button-height px-small-button-x">
            Keep these notes
          </Button>
        </div>
      </div>
    )

  if (!mine || changing)
    return (
      <div className={box}>
        {said && <p className="text-meta text-muted-foreground">{said}</p>}
        <b className="font-semibold">How much was worth it?</b>
        <div className="flex flex-wrap gap-button-gap">
          {CHOICES.map((answer) => (
            <Button key={answer} size="sm" variant="secondary" onClick={() => void pick(answer)}
              aria-pressed={mine?.answer === answer}
              className="h-small-button-height bg-background px-small-button-x">
              {WORTH_WORDS[answer]}
            </Button>
          ))}
        </div>
      </div>
    )

  const waiting = taste.review.length
  return (
    <div className={box}>
      <div className="flex flex-wrap items-center gap-note-gap">
        <b className="flex items-center gap-note-gap font-semibold">
          <Check aria-hidden className="size-icon-sm text-green" />
          {WORTH_WORDS[mine.answer]}
        </b>
        <Button size="sm" variant="ghost" onClick={() => void undo()} className="h-small-button-height px-small-button-x">
          <RotateCcw aria-hidden className="size-icon-sm" />
          Undo
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setChanging(true)} className="h-small-button-height px-small-button-x">
          Change answer
        </Button>
      </div>
      <p className="text-meta text-muted-foreground">Saved on this Mac. Your notes haven’t changed.</p>
      {mine.why && !writing && <p className="text-meta">“{mine.why}”</p>}
      {writing && (
        <textarea
          aria-label="Why?"
          autoFocus
          value={why}
          placeholder="What made the difference?"
          onChange={(event) => setWhy(event.target.value)}
          onBlur={() => void saveWhy()}
          className="block h-why-height w-full resize-y rounded-lg bg-bg2 px-prompt-x py-prompt-y text-ui text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        />
      )}
      <div className="flex flex-wrap items-center justify-between gap-note-gap">
        {!writing ? (
          <Button size="sm" variant="ghost" onClick={() => {
            setWhy(mine.why ?? '')
            setWriting(true)
          }} className="h-small-button-height px-small-button-x">
            {mine.why ? 'Edit why' : 'Add why'}
          </Button>
        ) : (
          <span />
        )}
        {taste.offer_review && taste.ai && taste.shared_with === taste.ai && (
          <a
            href="#/settings/review"
            onClick={(event) => {
              event.preventDefault()
              openReview()
            }}
            className="flex items-center gap-note-gap text-meta font-medium text-primary"
          >
            Review {waiting} {waiting === 1 ? 'reply' : 'replies'}
            <ArrowRight aria-hidden className="size-icon-sm" />
          </a>
        )}
      </div>
    </div>
  )
}
