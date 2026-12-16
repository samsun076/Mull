import { ArrowRight, ArrowUp, Lock, MessageCircle, RotateCcw } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Logo, SettingsButton } from '@/components/TopBar'
import { Button } from '@/components/ui/button'
import { aiName, getTaste, saveTaste, talk, type TalkTurn } from '@/lib/api'
import { openHome, openSettings } from '@/lib/route'

const MOST_QUESTIONS = 4

/**
 * The onboarding chat about Taste (ticket 50): from Setup's "Make Worth it? personal" or Settings' "Talk to … again".
 * The Default AI asks up to 4 questions, one at a time (Skip this question; Review notes any time), then writes a
 * short first-person draft. The user edits it, then **Use these notes** (saved and shared with that AI) or
 * **Discard** (nothing saved). Only this conversation goes to the AI. **Go to Home** always works.
 */
export function Talk({ from }: { from: 'setup' | 'settings' }) {
  const [ai, setAi] = useState<string | null>(null)
  const [current, setCurrent] = useState<string | null>(null) // the notes saved now, to compare with the draft
  const [turns, setTurns] = useState<TalkTurn[]>([]) // answered (or skipped) questions
  const [question, setQuestion] = useState<string | null>(null)
  const [reply, setReply] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<{ message: string; retry: () => void } | null>(null)
  const [draft, setDraft] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const log = useRef<HTMLDivElement>(null)
  const name = ai ? aiName(ai) : 'the AI'
  const done = () => (from === 'settings' ? openSettings() : openHome())

  const named = useRef<string | null>(null) // the AI named on screen now: each turn goes only to it
  const loaded = useRef<Promise<unknown> | null>(null)
  const nameAi = (id: string | null) => {
    named.current = id
    setAi(id)
  }

  const ask = async (sofar: TalkTurn[], review: boolean) => {
    setBusy(true)
    setError(null)
    await loaded.current // the AI's name is on screen before anything goes to it
    const sentTo = named.current
    const got = await talk(sofar, review, sentTo)
    if ('error' in got) {
      const now = await getTaste() // refused if the Default AI changed meanwhile: name the new one
      setBusy(false)
      const switched = now?.ai && now.ai !== sentTo
      if (switched) nameAi(now.ai)
      const message = switched
        ? `The Default AI is now ${aiName(now.ai!)}. Your reply wasn’t sent. Retry sends it to ${aiName(now.ai!)}.`
        : got.error
      return setError({ message, retry: () => void ask(sofar, review) })
    }
    setBusy(false)
    if ('notes' in got) return setDraft(got.notes)
    setQuestion(got.question)
  }

  useEffect(() => {
    loaded.current = getTaste().then((taste) => {
      nameAi(taste?.ai ?? null)
      setCurrent(taste?.notes || null)
    })
    void ask([], false)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on open: the first question
  }, [])
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight
  }, [turns, question])

  const next = (answer: string | null) => {
    if (!question || busy) return
    const sofar = [...turns, { question, answer }]
    setTurns(sofar)
    setQuestion(null)
    setReply('')
    void ask(sofar, sofar.length >= MOST_QUESTIONS)
  }
  const writeOwn = () => {
    setError(null)
    setDraft('')
  }
  const review = () => {
    if (!turns.some((turn) => turn.answer)) return setDraft('') // nothing said yet: they write their own
    setQuestion(null)
    void ask(turns, true)
  }

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden">
      <div aria-hidden className="setup-glow pointer-events-none absolute inset-x-0 top-0 h-setup-glow" />
      <header className="relative flex h-top shrink-0 items-center justify-between px-top-x">
        <Logo />
        <span className="flex items-center gap-button-gap">
          <Button variant="ghost" size="sm" onClick={openHome} className="h-small-button-height px-small-button-x">
            Go to Home
          </Button>
          <SettingsButton />
        </span>
      </header>
      <main className="relative flex flex-1 items-center justify-center p-setup-page">
        <div className="w-full max-w-setup rounded-setup bg-glass p-setup-pad shadow-setup backdrop-blur-setup backdrop-saturate-140">
          <p className="mb-meta-gap flex items-center gap-note-gap text-meta text-muted-foreground">
            <MessageCircle aria-hidden className="size-icon-sm text-primary" />
            {ai ? aiName(ai) : 'AI'} · {draft === null ? 'Default AI' : 'Draft'}
          </p>
          {draft === null ? (
            <>
              <h1 className="mb-setup-lead font-display text-setup-title">What’s worth your time?</h1>
              <div ref={log} role="log" aria-label="Conversation" className="flex max-h-talk-log flex-col gap-talk-gap overflow-y-auto">
                {turns.map((turn, i) => (
                  <Turn key={i} question={turn.question} answer={turn.answer} />
                ))}
                {question && <p className="text-read">{question}</p>}
                {busy && <p className="text-meta text-muted-foreground">{name} is thinking…</p>}
              </div>
              {error && (
                <p role="alert" className="mt-talk-gap flex flex-wrap items-center gap-note-gap text-meta text-destructive">
                  {error.message}
                  <Button size="sm" variant="ghost" onClick={error.retry} className="h-small-button-height bg-card2 px-small-button-x">
                    <RotateCcw aria-hidden className="size-icon-sm" />
                    Retry
                  </Button>
                  <Button size="sm" variant="ghost" onClick={writeOwn} className="h-small-button-height px-small-button-x">
                    Write them myself
                  </Button>
                </p>
              )}
              <form
                className="mt-talk-gap flex items-end gap-note-gap rounded-lg bg-card p-prompt-x shadow-hairline"
                onSubmit={(event) => {
                  event.preventDefault()
                  if (reply.trim()) next(reply.trim())
                }}
              >
                <textarea
                  aria-label="Your reply"
                  rows={2}
                  value={reply}
                  placeholder={`Reply to ${name}…`}
                  onChange={(event) => setReply(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                      event.preventDefault()
                      event.currentTarget.form?.requestSubmit()
                    }
                  }}
                  className="min-w-0 flex-1 resize-none bg-transparent text-read outline-none"
                />
                <Button type="submit" size="icon" aria-label="Send reply" disabled={!question || busy} className="rounded-pill">
                  <ArrowUp aria-hidden className="size-icon-sm" />
                </Button>
              </form>
              <div className="mt-meta-gap flex items-center justify-between gap-note-gap text-meta">
                <button disabled={!question || busy} onClick={() => next(null)} className="text-muted-foreground disabled:opacity-60">
                  Skip this question
                </button>
                <button disabled={busy} onClick={review} className="flex items-center gap-meta-gap font-medium text-primary disabled:opacity-60">
                  {turns.some((turn) => turn.answer) ? 'Review notes' : 'Write my own'}
                  <ArrowRight aria-hidden className="size-icon-sm" />
                </button>
              </div>
              <Fine>{name === 'the AI' ? 'The AI' : name} sees your replies. You choose what Mull saves.</Fine>
            </>
          ) : (
            <>
              <h1 className="mb-setup-title font-display text-setup-title">Does this sound like you?</h1>
              <p className="mb-setup-lead text-setup-lead text-muted-foreground">
                Change anything you like. {name === 'the AI' ? 'The AI' : name} will see these notes with the Transcript
                when it writes Worth it?
              </p>
              {current && from === 'settings' && (
                <div className="mb-talk-gap">
                  <p className="mb-meta-gap text-meta text-muted-foreground">Your notes now (these get replaced)</p>
                  <p className="rounded-lg bg-card2 px-bubble-x py-bubble-y text-ui whitespace-pre-wrap text-muted-foreground">{current}</p>
                </div>
              )}
              <textarea
                aria-label="Draft taste notes"
                value={draft}
                placeholder="What makes a Video worth your time?"
                onChange={(event) => setDraft(event.target.value)}
                className="block h-notes-height w-full resize-y rounded-lg bg-card px-prompt-x py-prompt-y text-read outline-none shadow-hairline focus-visible:ring-2 focus-visible:ring-ring/50"
              />
              {error && <p role="alert" className="mt-meta-gap text-meta text-destructive">{error.message}</p>}
              <div className="mt-setup-go flex items-center gap-setup-go-gap">
                <Button
                  disabled={saving || !draft.trim() || !ai}
                  onClick={async () => {
                    setSaving(true)
                    const saved = await saveTaste(draft.trim(), true, ai)
                    if (saved) return done()
                    const now = await getTaste() // refused if the Default AI changed meanwhile: name the new one
                    setSaving(false)
                    if (now?.ai && now.ai !== ai) {
                      nameAi(now.ai)
                      setError({ message: `The Default AI is now ${aiName(now.ai)}. Nothing was saved. Use these notes shares them with ${aiName(now.ai)}.`, retry: () => {} })
                    } else setError({ message: 'Mull couldn’t save the notes. Try again.', retry: () => {} })
                  }}
                >
                  Use these notes
                </Button>
                <Button variant="ghost" onClick={done}>
                  Discard
                </Button>
              </div>
              <Fine>If you save, the notes stay in Settings › Taste on this Mac.</Fine>
            </>
          )}
        </div>
      </main>
    </div>
  )
}

function Turn({ question, answer }: TalkTurn) {
  return (
    <>
      <p className="text-read">{question}</p>
      <p
        className={
          answer
            ? 'ml-bubble-indent rounded-lg bg-card2 px-bubble-x py-bubble-y text-read'
            : 'ml-bubble-indent text-meta text-muted-foreground'
        }
      >
        {answer ?? 'Skipped'}
      </p>
    </>
  )
}

function Fine({ children }: { children: ReactNode }) {
  return (
    <p className="mt-setup-go flex items-center gap-note-gap border-t pt-talk-gap text-meta text-muted-foreground">
      <Lock aria-hidden className="size-icon-sm shrink-0" />
      {children}
    </p>
  )
}
