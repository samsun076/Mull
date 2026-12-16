import { ArrowLeft, Check, Download, FolderOpen, MessageCircle, Power, RotateCcw } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { CopyButton } from '@/components/ChatPane'
import { ErrorDetails } from '@/components/ErrorDetails'
import { ErrorMessage } from '@/components/ErrorMessage'
import { Logo } from '@/components/TopBar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  aiName,
  changeSettings,
  decideSuggestion,
  reviewTaste,
  WORTH_WORDS,
  eraseTaste,
  getRecheck,
  getTaste,
  startRecheck,
  stopRecheck,
  type Recheck,
  restoreTaste,
  saveTaste,
  shareTaste,
  type Taste,
  getSettings,
  getSummaryPrompt,
  moveEpisodeFolder,
  retryModels,
  openLogFolder,
  quitApp,
  resetSummaryPrompt,
  saveSummaryPrompt,
  startUpdate,
  type BestModel,
  type LightStyle,
  type ModelsState,
  type Settings as SettingsData,
  type SettingsAI,
  type SettingsChange,
} from '@/lib/api'
import { about, daysAgo, daysSince, size, writtenAt } from '@/lib/format'
import { onLive } from '@/lib/live'
import { openHome, openTalk } from '@/lib/route'
import { useSignIn } from '@/lib/signin'
import { useUpdate } from '@/lib/update'
import { setLightStyle, setLook } from '@/lib/theme'
import { cn } from '@/lib/utils'

const SECTIONS = ['AI', 'Taste', 'Transcript', 'Summary prompt', 'Storage', 'Look', 'About'] as const
const PROMPT_SAVE_MS = 700 // the Summary prompt saves this long after the last key
const CREDIT = 'https://sponsor.ajay.app/'
// Updating by hand = the install line again (when Update and restart can't): `uv tool upgrade` alone never sees new
// code at the same URL and version.
const INSTALL_LINE = 'curl -LsSf https://raw.githubusercontent.com/samsun076/Mull/main/install.sh | sh'
const DOWNLOAD_NOTE =
  "You are responsible for what you download. Mull doesn't condone breaking YouTube's terms or copyright law."

const sectionId = (name: string) => `settings-${name.toLowerCase().replace(/ /g, '-')}`

/** Settings (spec §11): one scrolling page with a section list at the left. Every change saves by itself. */
export function Settings({ review = false }: { review?: boolean }) {
  const [settings, setSettings] = useState<SettingsData | null>(null)
  const [on, setOn] = useState<string>(SECTIONS[0])
  const [aiLanded, setAiLanded] = useState(0) // counts Default AI changes the server has taken

  useEffect(() => {
    void getSettings().then(setSettings)
  }, [])
  useEffect(
    () => onLive<BestModel>('best_model', (best) => setSettings((now) => now && { ...now, best_model: best })),
    [],
  )
  useEffect(() => onLive<ModelsState>('models', (models) => setSettings((now) => now && { ...now, models_download: models })), [])

  const change = useCallback(async (wanted: SettingsChange) => {
    setSettings((now) => now && { ...now, ...wanted, ...(wanted.models && { ais: withModels(now.ais, wanted.models) }) })
    const saved = await changeSettings(wanted)
    if (saved) setSettings(saved)
    if (wanted.default_ai !== undefined) setAiLanded((n) => n + 1) // only now does Taste see the new Default AI
  }, [])

  const jump = (name: string) => {
    setOn(name)
    document.getElementById(sectionId(name))?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
  }
  useEffect(() => {
    if (review) setTimeout(() => jump('Taste')) // from the Hub's Review 3 replies
  }, [review])

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex h-top shrink-0 items-center gap-crumb-gap px-top-x">
        <Logo />
        <Button variant="ghost" size="sm" onClick={openHome}
          className="ml-auto h-small-button-height bg-card2 px-small-button-x">
          <ArrowLeft aria-hidden className="size-icon-sm" />
          Home
        </Button>
      </header>
      <div className="mx-auto grid w-full max-w-settings grid-cols-1 gap-settings-gap md:grid-cols-[var(--spacing-settings-nav)_1fr] px-page-x pt-settings-y pb-settings-bottom">
        <nav aria-label="Settings sections" className="sticky top-nav-top hidden flex-col gap-px self-start text-button md:flex">
          {SECTIONS.map((name) => (
            <a
              key={name}
              href="#/settings"
              aria-current={on === name ? 'true' : undefined}
              onClick={(event) => {
                event.preventDefault()
                jump(name)
              }}
              className={cn(
                'rounded-md px-nav-x py-nav-y text-muted-foreground',
                on === name && 'bg-card2 font-medium text-foreground',
              )}
            >
              {name}
            </a>
          ))}
        </nav>
        <div className="min-w-0">
          <div className="mt-settings-head-top mb-settings-head-bottom">
            <h1 className="font-display text-settings-title">Settings</h1>
            <p className="mt-settings-note text-button text-muted-foreground">Changes save by themselves.</p>
          </div>
          <Group name="AI">{settings && <AISection settings={settings} change={change} />}</Group>
          <Group name="Taste">
            <TasteSection aiLanded={aiLanded} review={review} onReviewPrompt={() => jump('Summary prompt')} />
          </Group>
          <Group name="Transcript">{settings && <TranscriptSection settings={settings} change={change} />}</Group>
          <Group name="Summary prompt">
            <PromptSection />
          </Group>
          <Group name="Storage">{settings && <StorageSection settings={settings} moved={setSettings} />}</Group>
          <Group name="Look">
            {settings && (
              <>
                <Row title="Mode">
                  <Segmented
                    label="Mode"
                    options={[['system', 'System'], ['light', 'Light'], ['dark', 'Dark']] as const}
                    value={settings.look}
                    onPick={(look) => {
                      setLook(look)
                      void change({ look })
                    }}
                  />
                </Row>
                <Row title="Light style" small="How Mull looks whenever it’s light, also on System when the Mac is.">
                  <LightStyles
                    value={settings.light_style}
                    onPick={(style) => {
                      setLightStyle(style)
                      void change({ light_style: style })
                    }}
                  />
                </Row>
              </>
            )}
          </Group>
          <Group name="About">{settings && <AboutSection version={settings.version} />}</Group>
        </div>
      </div>
    </div>
  )
}

function withModels(ais: SettingsAI[], models: Record<string, string>): SettingsAI[] {
  return ais.map((ai) => (models[ai.id] ? { ...ai, model: models[ai.id] } : ai))
}

function Group({ name, children }: { name: string; children: ReactNode }) {
  return (
    <section id={sectionId(name)} aria-labelledby={`${sectionId(name)}-head`} className="mb-settings-group scroll-mt-settings-y">
      <h2 id={`${sectionId(name)}-head`} className="mb-settings-group-head font-display text-settings-group">
        {name}
      </h2>
      <div className="rounded-lg shadow-hairline">{children}</div>
    </section>
  )
}

function Row({ title, small, children }: { title: ReactNode; small?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex items-center gap-row-gap border-t px-row-x py-row-y first:border-t-0">
      <div className="min-w-0 flex-1">
        <b className="block font-semibold">{title}</b>
        {small && <div className="text-settings-small text-muted-foreground">{small}</div>}
      </div>
      {children}
    </div>
  )
}

/** Two or three choices side by side (Fast / Best, System / Light / Dark). */
function Segmented<T extends string>({ label, options, value, onPick }: {
  label: string
  options: readonly (readonly [T, string])[]
  value: T
  onPick: (value: T) => void
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-lg bg-card2 p-seg-pad">
      {options.map(([id, name]) => (
        <button
          key={id}
          aria-pressed={value === id}
          onClick={() => value !== id && onPick(id)}
          className={cn(
            'rounded-md px-seg-x py-seg-y text-settings-small font-medium text-muted-foreground',
            value === id && 'bg-ink text-background shadow-seg-on',
          )}
        >
          {name}
        </button>
      ))}
    </div>
  )
}

const LIGHT_STYLES = [['mist', 'Mist'], ['linen', 'Linen']] as const

/** Mist / Linen, each with a live mini preview in its own colours. */
function LightStyles({ value, onPick }: { value: LightStyle; onPick: (style: LightStyle) => void }) {
  return (
    <div role="group" aria-label="Light style" className="flex gap-styles-gap">
      {LIGHT_STYLES.map(([id, name]) => (
        <button
          key={id}
          aria-pressed={value === id}
          onClick={() => value !== id && onPick(id)}
          className={cn(
            'flex flex-col items-center gap-style-label rounded-lg p-style-pad text-settings-small font-medium text-muted-foreground',
            value === id && 'text-foreground shadow-style-on',
          )}
        >
          <StylePreview style={id} />
          {name}
        </button>
      ))}
    </div>
  )
}

/** A tiny page in one light style (theme.css gives [data-light-swatch] that style's tokens): a card with two lines of
 * text on its background, an accent bar and a quiet one. */
function StylePreview({ style }: { style: LightStyle }) {
  return (
    <span
      aria-hidden
      data-light-swatch={style}
      className="flex h-swatch-height w-swatch flex-col gap-swatch-gap rounded-md bg-background p-swatch-pad shadow-hairline"
    >
      <span className="flex flex-1 flex-col justify-center gap-swatch-gap rounded-sm bg-card px-swatch-pad shadow-swatch">
        <i className="h-swatch-line w-3/4 rounded-pill bg-foreground" />
        <i className="h-swatch-line w-1/2 rounded-pill bg-muted-foreground" />
      </span>
      <span className="flex gap-swatch-gap">
        <i className="h-swatch-line w-1/3 rounded-pill bg-primary" />
        <i className="h-swatch-line flex-1 rounded-pill bg-card2" />
      </span>
    </span>
  )
}

const selectClass =
  'h-select rounded-lg bg-card2 px-select-x text-button font-medium disabled:text-muted-foreground disabled:opacity-60'

function Status({ tone, children }: { tone: 'ready' | 'off' | 'bad'; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-button-gap text-settings-small font-medium whitespace-nowrap">
      <i
        aria-hidden
        className={cn('size-status-dot rounded-pill', tone === 'ready' ? 'bg-green' : tone === 'bad' ? 'bg-destructive' : 'bg-dim')}
      />
      {children}
    </span>
  )
}

function AISection({ settings, change }: { settings: SettingsData; change: (wanted: SettingsChange) => void }) {
  return (
    <>
      <Row title="Default AI" small="Writes every Summary. New Chats start with it.">
        <select
          aria-label="Default AI"
          className={selectClass}
          value={settings.default_ai ?? ''}
          onChange={(event) => change({ default_ai: event.target.value })}
        >
          {!settings.default_ai && <option value="" disabled>None set up</option>}
          {settings.ais.map((ai) => (
            <option key={ai.id} value={ai.id} disabled={!ai.set_up}>
              {ai.set_up ? ai.name : `${ai.name} · not set up`}
            </option>
          ))}
        </select>
      </Row>
      {settings.ais.map((ai) => (
        <AIRow key={ai.id} ai={ai} change={change} />
      ))}
      <ModelsRow models={settings.models_download} />
    </>
  )
}

/** The models every Episode needs, as on the Setup page (spec §4: "the same status lives in Settings › AI"). */
function ModelsRow({ models }: { models: ModelsState }) {
  if (models.state === 'ready') {
    return <Row title="Models" small="Speech-to-text and speaker labels are ready."><Status tone="ready">Downloaded</Status></Row>
  }
  if (models.state === 'failed') {
    return (
      <Row title="Models" small={
        <span role="alert" className="block text-destructive">
          The models didn’t download. Check your internet, then Retry.
          <ErrorDetails details={models.error ?? ''} />
        </span>
      }>
        <Button size="sm" variant="ghost" onClick={() => void retryModels()} className="h-small-button-height bg-card2 px-small-button-x">
          <RotateCcw aria-hidden className="size-icon-sm" />
          Retry
        </Button>
      </Row>
    )
  }
  const left = models.seconds_left === null ? '' : ` · about ${about(models.seconds_left)}`
  return (
    <Row title="Models" small={
      <span role="status" className="block">
        Downloading speech-to-text and speaker labels · {size(models.bytes_done)} of {size(models.bytes_total)}{left}
        <span className="mt-bar-top block h-bar overflow-hidden rounded-pill bg-card2">
          <span className="block h-full bg-primary" style={{ width: `${models.percent}%` }} />
        </span>
      </span>
    }>
      <Status tone="off">{models.percent}%</Status>
    </Row>
  )
}

const LOGINS = new Set(['claude', 'codex']) // the AIs on the user's own CLI login: their sign-in is checked

/** One AI: its status (with Sign in when signed out) and its Model. */
function AIRow({ ai, change }: { ai: SettingsData['ais'][number]; change: (wanted: SettingsChange) => void }) {
  const login = ai.set_up && LOGINS.has(ai.id)
  const { signedIn, signIn } = useSignIn(login, ai.id)
  return (
    <Row title={ai.name} small={!ai.set_up ? 'Not set up yet' : login && signedIn === false ? 'Not signed in' : undefined}>
      {!ai.set_up ? (
        <Status tone="off">Not set up</Status>
      ) : login && signedIn === false ? (
        <>
          <Status tone="off">Signed out</Status>
          <Button size="sm" variant="ghost" onClick={signIn} className="h-small-button-height bg-card2 px-small-button-x">
            Sign in
          </Button>
        </>
      ) : !login || signedIn ? (
        <Status tone="ready">Ready</Status>
      ) : (
        <Status tone="off">Checking…</Status>
      )}
      <select
        aria-label={`Model for ${ai.name}`}
        className={selectClass}
        value={ai.model}
        disabled={!ai.set_up}
        onChange={(event) => change({ models: { [ai.id]: event.target.value } })}
      >
        {ai.models.map((model) => (
          <option key={model.id} value={model.id}>
            {model.name}
          </option>
        ))}
      </select>
    </Row>
  )
}

function TranscriptSection({ settings, change }: { settings: SettingsData; change: (wanted: SettingsChange) => void }) {
  const best = settings.best_model
  const showBest = settings.transcript_quality === 'best' || best.state === 'downloading'
  return (
    <Row
      title="Quality"
      small={
        <>
          Best needs a 4.3 GB download. Only new Videos change.
          {showBest && best.state === 'downloading' && (
            <span role="status" className="mt-bar-top block">
              Downloading the Best model… {best.percent ?? 0}%
              <span className="mt-bar-top block h-bar overflow-hidden rounded-pill bg-card2">
                <span className="block h-full bg-primary" style={{ width: `${best.percent ?? 0}%` }} />
              </span>
            </span>
          )}
          {showBest && best.state === 'ready' && (
            <span className="mt-bar-top flex items-center gap-meta-gap text-green">
              <Check aria-hidden className="size-icon-sm" />
              Best model ready
            </span>
          )}
          {showBest && best.state === 'failed' && (
            <span role="alert" className="mt-bar-top block text-destructive">
              The Best model didn't download. Check your internet, then Retry.
              <ErrorDetails details={best.error ?? ''} />
            </span>
          )}
        </>
      }
    >
      {showBest && best.state === 'failed' && (
        <Button size="sm" variant="ghost" onClick={() => change({ transcript_quality: 'best' })}
          className="h-small-button-height bg-card2 px-small-button-x">
          <RotateCcw aria-hidden className="size-icon-sm" />
          Retry
        </Button>
      )}
      <Segmented
        label="Quality"
        options={[['fast', 'Fast'], ['best', 'Best']] as const}
        value={settings.transcript_quality}
        onPick={(transcript_quality) => change({ transcript_quality })}
      />
    </Row>
  )
}

function PromptSection() {
  const [prompt, setPrompt] = useState<{ prompt: string; edited: boolean } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const unsaved = useRef<string | null>(null)

  useEffect(() => {
    void getSummaryPrompt().then(setPrompt)
  }, [])

  const save = useCallback(async () => {
    clearTimeout(timer.current)
    const text = unsaved.current
    if (text === null) return
    unsaved.current = null
    const saved = await saveSummaryPrompt(text)
    if (saved && unsaved.current === null) setPrompt((now) => now && { ...now, edited: saved.edited })
  }, [])
  useEffect(() => () => void save(), [save]) // leaving the page saves what was typed

  return (
    <>
      <Row title="What the AI is told when it writes a Summary" small="Changes only new Summaries and Rewrites.">
        <Button
          size="sm"
          variant="outline"
          disabled={!prompt?.edited}
          onClick={async () => {
            clearTimeout(timer.current)
            unsaved.current = null
            const reset = await resetSummaryPrompt()
            if (reset) setPrompt(reset)
          }}
          className="h-small-button-height bg-transparent px-small-button-x"
        >
          Reset to default
        </Button>
      </Row>
      <div className="px-row-x pb-row-y">
        <textarea
          aria-label="Summary prompt"
          value={prompt?.prompt ?? ''}
          disabled={!prompt}
          onChange={(event) => {
            const text = event.target.value
            setPrompt((now) => now && { ...now, prompt: text })
            unsaved.current = text
            clearTimeout(timer.current)
            timer.current = setTimeout(() => void save(), PROMPT_SAVE_MS)
          }}
          onBlur={() => void save()}
          className="block h-prompt-height w-full resize-y rounded-lg bg-bg2 px-prompt-x py-prompt-y font-mono text-prompt text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        />
      </div>
    </>
  )
}

const NOTES_SAVE_MS = 700 // the Taste notes save this long after the last key, like the Summary prompt

/**
 * Settings › Taste (ticket 50): the user's Taste notes, editable and saved by themselves, with the AI they go to named
 * on the switch (Pause stops sharing; a new Default AI pauses it until they agree again), **Talk to … again**, the
 * dated history with **Restore**, and **Erase taste data** after one confirm. Notes stay on this Mac.
 */
function TasteSection({ aiLanded, review, onReviewPrompt }: { aiLanded: number; review: boolean; onReviewPrompt: () => void }) {
  const [taste, setTaste] = useState<Taste | null>(null)
  const [notes, setNotes] = useState('')
  const [erasing, setErasing] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const unsaved = useRef<string | null>(null)
  const loads = useRef(0) // only the latest load shows: an older answer may name an AI that is no longer the Default

  const show = useCallback((now: Taste | null) => {
    if (!now) return
    setTaste(now)
    if (unsaved.current === null) setNotes(now.notes)
  }, [])
  const load = useCallback(async () => {
    const mine = ++loads.current
    const now = await getTaste()
    if (mine === loads.current) show(now)
  }, [show])
  useEffect(() => {
    void load() // again once a Default AI change has landed: the switch must name the AI that would get the notes
  }, [load, aiLanded])
  const save = useCallback(async () => {
    clearTimeout(timer.current)
    const text = unsaved.current
    if (text === null) return
    unsaved.current = null
    show(await saveTaste(text))
  }, [show])
  useEffect(() => () => void save(), [save]) // leaving the page saves what was typed

  if (!taste) return null
  const ai = taste.ai ? aiName(taste.ai) : null
  const switched = !taste.sharing && taste.shared_with && taste.ai && taste.shared_with !== taste.ai
  const state = !ai
    ? 'Set up an AI in Settings › AI first. Your notes stay here meanwhile.'
    : taste.sharing
      ? `${ai} gets these notes with each new Worth it? (new Videos and Rewrites).`
      : switched
        ? `Paused because the Default AI is now ${ai}. Turn this on to share these notes with ${ai}.`
        : notes.trim()
          ? `Paused. ${ai} won’t get these notes. Turn this on to share them with ${ai}.`
          : `Write your notes or talk to ${ai}. Then turn this on to share them with ${ai}.`

  return (
    <>
      <Row title="Personalize Worth it?" small={state}>
        {ai && (
          <button
            role="switch"
            aria-checked={taste.sharing}
            aria-label={`Share Taste notes with ${ai}`}
            disabled={!notes.trim()}
            onClick={async () => {
              await save()
              const now = await shareTaste(!taste.sharing, taste.ai)
              if (now) show(now)
              else void load() // refused: the Default AI changed meanwhile, so show who it is now
            }}
            className={cn(
              'relative h-switch-h w-switch-w shrink-0 rounded-pill p-switch-pad disabled:opacity-50',
              taste.sharing ? 'bg-primary' : 'bg-line-strong',
            )}
          >
            <i
              aria-hidden
              className={cn(
                'block size-switch-knob rounded-pill bg-background transition-transform',
                taste.sharing && 'translate-x-switch-on',
              )}
            />
          </button>
        )}
      </Row>
      <div className="border-t px-row-x py-row-y">
        <div className="mb-meta-gap flex flex-wrap items-center justify-between gap-note-gap">
          <label htmlFor="taste-notes" className="font-semibold">Taste notes</label>
          {ai && (
            <Button size="sm" variant="ghost" onClick={() => openTalk('settings')}
              className="h-auto min-h-small-button-height whitespace-normal bg-card2 px-small-button-x text-left">
              <MessageCircle aria-hidden className="size-icon-sm" />
              {taste.notes.trim() ? `Talk to ${ai} again` : `Talk to ${ai}`}
            </Button>
          )}
        </div>
        <textarea
          id="taste-notes"
          aria-label="Taste notes"
          value={notes}
          placeholder="What makes a Video worth your time?"
          onChange={(event) => {
            setNotes(event.target.value)
            unsaved.current = event.target.value
            clearTimeout(timer.current)
            timer.current = setTimeout(() => void save(), NOTES_SAVE_MS)
          }}
          onBlur={() => void save()}
          className="block h-notes-height w-full resize-y rounded-lg bg-bg2 px-prompt-x py-prompt-y text-read text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        />
        <p className="mt-meta-gap text-settings-small text-muted-foreground">
          Saved on this Mac · Applies to new Summaries and Rewrites.
        </p>
        {taste.old_prompt && (
          <p className="mt-meta-gap text-settings-small text-muted-foreground">
            Your own Summary prompt still says most videos don’t need a full watch, which works against your notes.{' '}
            <button onClick={onReviewPrompt} className="font-medium text-primary underline">
              Review it
            </button>
          </p>
        )}
      </div>
      <RecheckRow taste={taste} />
      <RepliesRow taste={taste} review={review} beforeAsk={save} onTaste={(now) => {
        setTaste(now)
        if (unsaved.current === null) setNotes(now.notes)
      }} />
      {taste.history.length > 0 && (
        <div className="border-t px-row-x py-row-y">
          <b className="mb-meta-gap block font-semibold">Earlier versions</b>
          <ul className="flex flex-col gap-meta-gap">
            {taste.history.map((version) => (
              <li key={version.at}>
                <div className="flex flex-wrap items-center justify-between gap-note-gap">
                  <small className="text-settings-small text-muted-foreground">
                    {writtenAt(version.at)}
                    {version.from?.length ? ' · Before a suggested change' : ''}
                  </small>
                  <Button size="sm" variant="ghost" aria-label={`Restore the version from ${writtenAt(version.at)}`}
                    onClick={async () => {
                      unsaved.current = null
                      clearTimeout(timer.current)
                      const now = await restoreTaste(version.at)
                      if (now) {
                        setTaste(now)
                        setNotes(now.notes)
                      }
                    }}
                    className="h-small-button-height bg-card2 px-small-button-x">
                    <RotateCcw aria-hidden className="size-icon-sm" />
                    Restore
                  </Button>
                </div>
                <span className="line-clamp-2 text-settings-small">{version.text}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <Row
        title="Privacy and deletion"
        small="Notes go only to the AI named above, when it writes Worth it? or when you ask it to review your replies, never into Chat or the rest of the Summary. Nothing is learned from what you open or play. Erasing removes your notes, their history, your replies and any suggested change; existing Summaries, and what was already sent to your AI, stay."
      >
        {erasing ? (
          <div className="flex gap-button-gap">
            <Button size="sm" variant="destructive"
              onClick={async () => {
                unsaved.current = null
                clearTimeout(timer.current)
                const now = await eraseTaste()
                setErasing(false)
                if (now) {
                  setTaste(now)
                  setNotes(now.notes)
                }
              }}
              className="h-small-button-height px-small-button-x">
              Erase
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setErasing(false)} className="h-small-button-height px-small-button-x">
              Cancel
            </Button>
          </div>
        ) : (
          <Button size="sm" variant="outline" onClick={() => setErasing(true)}
            className="h-small-button-height bg-transparent px-small-button-x text-destructive">
            Erase taste data…
          </Button>
        )}
      </Row>
    </>
  )
}

const videos = (n: number) => (n === 1 ? '1 Video' : `${n} Videos`)
const replies = (n: number) => (n === 1 ? '1 reply' : `${n} replies`)

/**
 * Recent feedback (ticket 51), in Settings › Taste: the user's How much was worth it? answers. **Review N replies**
 * shows exactly what would be sent (titles, answers, reasons, how long ago), lets them remove any, and **Ask
 * Claude/Codex** sends those and the notes (never a Transcript), only while the notes are shared with that AI. Its
 * one suggested edit shows the exact words and the replies behind it, and changes nothing until **Use change**
 * (**Dismiss** leaves the notes). `review`: open the review at once (the Hub's Review 3 replies).
 */
function RepliesRow({ taste, review, beforeAsk, onTaste }: {
  taste: Taste
  review: boolean
  beforeAsk: () => Promise<void>
  onTaste: (now: Taste) => void
}) {
  const [reviewing, setReviewing] = useState(review)
  const [removed, setRemoved] = useState<string[]>([])
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [said, setSaid] = useState<string | null>(null)
  const ai = taste.ai ? aiName(taste.ai) : 'the AI'
  const canAsk = !!taste.ai && taste.shared_with === taste.ai
  const picked = taste.review.filter((a) => !removed.includes(a.video))
  const suggestion = taste.suggestion

  const ask = async () => {
    setAsking(true)
    setError(null)
    await beforeAsk() // what was just typed goes too
    const now = await reviewTaste(taste.ai, picked.map((a) => a.video))
    setAsking(false)
    if ('error' in now) return setError(now.error)
    onTaste(now)
    setReviewing(false)
    setRemoved([])
    if (!now.suggestion) setSaid('Nothing to change. Your notes already fit these replies.')
  }
  const decide = async (use: boolean) => {
    setError(null)
    const now = await decideSuggestion(use)
    if ('error' in now) {
      setError(now.error)
      const fresh = await getTaste()
      if (fresh) onTaste(fresh)
      return
    }
    onTaste(now)
    setSaid(use ? 'Change used. Earlier versions has your notes from before it.' : 'Suggestion dismissed. Your notes stayed the same.')
  }

  const problem = error && <p role="alert" className="text-settings-small text-destructive">{error}</p>

  if (suggestion)
    return (
      <div role="group" aria-label="Suggested change" className="flex flex-col gap-meta-gap border-t px-row-x py-row-y">
        <b className="font-semibold">Suggested change</b>
        {suggestion.old && (
          <p className="rounded-md bg-change-old px-prompt-x py-meta-gap text-ui line-through">− {suggestion.old}</p>
        )}
        {suggestion.new && (
          <p className="rounded-md bg-change-new px-prompt-x py-meta-gap text-ui">
            <span className="text-change-new-foreground">+</span> {suggestion.new}
          </p>
        )}
        {suggestion.why && <small className="text-settings-small text-muted-foreground">{suggestion.why}</small>}
        <small className="text-settings-small text-muted-foreground">From: {suggestion.titles.join(', ')}</small>
        {problem}
        <div className="flex gap-button-gap">
          <Button size="sm" onClick={() => void decide(true)} className="h-small-button-height px-small-button-x">
            Use change
          </Button>
          <Button size="sm" variant="ghost" onClick={() => void decide(false)} className="h-small-button-height px-small-button-x">
            Dismiss
          </Button>
        </div>
      </div>
    )

  if (reviewing && taste.review.length > 0)
    return (
      <div role="group" aria-label="Review replies" className="flex flex-col gap-meta-gap border-t px-row-x py-row-y">
        <b className="font-semibold">Review {replies(picked.length)}</b>
        <ul className="flex flex-col divide-y">
          {picked.map((a) => (
            <li key={a.video} className="flex items-start justify-between gap-note-gap py-meta-gap">
              <div className="min-w-0 text-ui">
                <span>{a.title} · {WORTH_WORDS[a.answer]}</span>
                {a.why && <span className="block">“{a.why}”</span>}
                <small className="block text-settings-small text-muted-foreground">{daysAgo(a.days)}</small>
              </div>
              <Button size="sm" variant="ghost" aria-label={`Remove ${a.title}`}
                onClick={() => setRemoved((now) => [...now, a.video])}
                className="h-small-button-height shrink-0 px-small-button-x">
                Remove
              </Button>
            </li>
          ))}
        </ul>
        <small className="text-settings-small text-muted-foreground">
          {canAsk
            ? `${ai} will see these replies and your notes to suggest an edit. Never a Transcript.`
            : `Turn on Personalize Worth it? to share your notes with ${ai} first.`}
        </small>
        {problem}
        <div className="flex items-center gap-button-gap">
          <Button size="sm" disabled={!canAsk || asking || picked.length === 0} onClick={() => void ask()}
            className="h-small-button-height px-small-button-x">
            {`Ask ${ai}`}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => {
            setReviewing(false)
            setRemoved([])
            setError(null)
          }} className="h-small-button-height px-small-button-x">
            Cancel
          </Button>
          {asking && <small className="text-settings-small text-muted-foreground">Asking {ai}…</small>}
        </div>
      </div>
    )

  return (
    <Row
      title="Recent feedback"
      small={
        said ??
        (taste.answers.length
          ? taste.answers.slice(0, 3).map((a) => (
              <span key={a.video} className="block">
                {a.title} · {WORTH_WORDS[a.answer]} · {daysAgo(daysSince(a.at))}
              </span>
            ))
          : 'Answer How much was worth it? under a Video’s Worth it?. Nothing is learned from what you open or play.')
      }
    >
      {taste.review.length > 0 && (
        <Button size="sm" variant="ghost" onClick={() => {
          setSaid(null)
          setReviewing(true)
        }} className="h-small-button-height shrink-0 bg-card2 px-small-button-x">
          Review {replies(taste.review.length)}
        </Button>
      )}
    </Row>
  )
}

/**
 * Re-check all stamps with my taste (ticket 52), in Settings › Taste: shown while the notes are shared with the
 * Default AI. One in-page confirm names the AI and how many Videos (those judged before these notes); then the run
 * goes on in the background, one Video at a time, with its progress and **Stop**. A run that stopped by itself
 * (Pause, Erase, a new Default AI, the AI signed out or at its limit) says why; Videos that couldn't be re-checked are
 * counted, with **Retry them**.
 */
function RecheckRow({ taste }: { taste: Taste }) {
  const [run, setRun] = useState<Recheck | null>(null)
  const [asking, setAsking] = useState<number | null>(null) // the confirm is open, for this many Videos
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    void getRecheck().then((got) => 'error' in got || setRun(got))
  }, [])
  useEffect(() => onLive<Recheck>('recheck', setRun), [])

  if (!run || (!taste.sharing && run.state === 'idle')) return null
  const active = run.state === 'running' || run.state === 'stopping'
  const ai = taste.ai ? aiName(taste.ai) : 'the AI'
  const runAi = run.ai ? aiName(run.ai) : ai
  const show = (got: Recheck | { error: string }) => ('error' in got ? setError(got.error) : setRun(got))
  const ask = async () => {
    setError(null)
    const got = await getRecheck()
    show(got)
    if (!('error' in got)) setAsking(got.stale)
  }
  const start = async (retry: boolean) => {
    setAsking(null)
    setError(null)
    show(await startRecheck(taste.ai, retry))
  }
  const why = {
    paused: 'Stopped because Taste is paused.',
    erased: 'Stopped because your taste data was erased.',
    switched: `Stopped because the Default AI is now ${ai}.`,
    signed_out: `Stopped because ${runAi} is signed out.`,
    usage_limit: `Stopped because ${runAi} hit its usage limit.`,
    no_ai: 'Stopped because no AI is set up.',
  }
  const status =
    run.state === 'running'
      ? `Re-checking ${Math.min(run.done + 1, run.total)} of ${run.total}…`
      : run.state === 'stopping'
        ? `Stopping after this Video… Re-checked ${run.checked} of ${run.total}.`
        : run.state === 'done'
          ? `Re-checked ${videos(run.checked)}.`
          : run.state === 'stopped'
            ? `${run.why ? why[run.why] : 'Stopped.'} Re-checked ${run.checked} of ${run.total}.`
            : null
  const button = 'h-small-button-height bg-card2 px-small-button-x'

  return (
    <div className="border-t px-row-x py-row-y">
      {taste.sharing && !active && asking === null && (
        <div className="flex flex-wrap items-center justify-between gap-note-gap">
          <small className="text-settings-small text-muted-foreground">
            Worth it? again for every Video judged before these notes.
          </small>
          <Button size="sm" variant="ghost" onClick={() => void ask()} className={button}>
            <RotateCcw aria-hidden className="size-icon-sm" />
            Re-check all stamps with my taste
          </Button>
        </div>
      )}
      {asking === 0 && (
        <p className="text-settings-small text-muted-foreground">
          Every stamp already uses your current notes.{' '}
          <button onClick={() => setAsking(null)} className="font-medium text-primary underline">OK</button>
        </p>
      )}
      {asking !== null && asking > 0 && (
        <div className="flex flex-col gap-meta-gap">
          <p>
            Re-check {videos(asking)} with {ai}? This redoes only Worth it?, about a minute each, and uses some of your{' '}
            {ai} usage.
          </p>
          <div className="flex gap-button-gap">
            <Button size="sm" onClick={() => void start(false)} className="h-small-button-height px-small-button-x">
              Re-check
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setAsking(null)} className="h-small-button-height px-small-button-x">
              Cancel
            </Button>
          </div>
        </div>
      )}
      {status && (
        <div role="status" className="mt-meta-gap flex flex-wrap items-center gap-note-gap text-settings-small">
          <span>{status}</span>
          {run.state === 'running' && (
            <Button size="sm" variant="ghost" onClick={async () => show(await stopRecheck())} className={button}>
              Stop
            </Button>
          )}
          {!active && run.failed.length > 0 && (
            <>
              <span className="text-muted-foreground">{run.failed.length} couldn’t be re-checked.</span>
              {taste.sharing && (
                <Button size="sm" variant="ghost" onClick={() => void start(true)} className={button}>
                  Retry them
                </Button>
              )}
            </>
          )}
        </div>
      )}
      {error && <p role="alert" className="mt-meta-gap text-settings-small text-destructive">{error}</p>}
    </div>
  )
}

/** The Episode folder: Move… asks for the new folder, then "Move N Episodes to …?". */
function StorageSection({ settings, moved }: { settings: SettingsData; moved: (settings: SettingsData) => void }) {
  type Moving = { state: 'idle' } | { state: 'asking'; folder: string } | { state: 'confirm'; folder: string } | { state: 'moving'; folder: string }
  const [moving, setMoving] = useState<Moving>({ state: 'idle' })
  const [error, setError] = useState<string | null>(null)
  const [leftBehind, setLeftBehind] = useState<string[]>([])
  const count = settings.episodes === 1 ? '1 Video' : `${settings.episodes} Videos`

  const move = async (folder: string) => {
    setMoving({ state: 'moving', folder })
    const result = await moveEpisodeFolder(folder)
    if ('error' in result) {
      setError(result.error)
      setMoving({ state: 'asking', folder })
    } else {
      moved(result.settings)
      setLeftBehind(result.leftBehind)
      setMoving({ state: 'idle' })
    }
  }
  const go = (folder: string) => {
    setError(null)
    if (!folder.trim() || folder.trim() === settings.episode_folder) return setMoving({ state: 'idle' })
    if (settings.episodes > 0) setMoving({ state: 'confirm', folder: folder.trim() })
    else void move(folder.trim())
  }

  return (
    <>
      <Row title="Video folder" small={<span className="font-mono">{settings.episode_folder} · {count}</span>}>
        {moving.state === 'idle' && (
          <Button size="sm" variant="outline" onClick={() => setMoving({ state: 'asking', folder: settings.episode_folder })}
            className="h-small-button-height bg-transparent px-small-button-x">
            Move…
          </Button>
        )}
      </Row>
      {settings.move_problem && (
        <div className="border-t px-row-x py-row-y">
          <ErrorMessage
            heading={false}
            wait
            icon={<FolderOpen aria-hidden className="size-icon shrink-0 text-primary" />}
            message={settings.move_problem}
            advice="Nothing was lost. Mull tries again the next time it starts."
          />
        </div>
      )}
      {leftBehind.length > 0 && moving.state === 'idle' && (
        <div className="border-t px-row-x py-row-y">
          <ErrorMessage
            heading={false}
            wait
            icon={<FolderOpen aria-hidden className="size-icon shrink-0 text-primary" />}
            message={`Moved. ${leftBehind.length === 1 ? '1 old copy is' : `${leftBehind.length} old copies are`} still in the old folder.`}
            advice={`Everything is safe in the new folder. Delete the old ${leftBehind.length === 1 ? 'copy' : 'copies'} in Finder when you like.`}
            details={leftBehind.join('\n')}
          />
        </div>
      )}
      {moving.state !== 'idle' && (
        <form
          className="flex flex-wrap items-center gap-button-gap border-t px-row-x py-row-y"
          onSubmit={(event) => {
            event.preventDefault()
            if (moving.state === 'asking') go(moving.folder)
          }}
        >
          {moving.state === 'asking' ? (
            <>
              <Input
                aria-label="New Video folder"
                autoFocus
                onFocus={(event) => event.target.select()}
                value={moving.folder}
                onChange={(event) => setMoving({ state: 'asking', folder: event.target.value })}
                className="h-small-button-height w-folder-input font-mono text-settings-small"
              />
              <Button type="submit" size="sm" className="h-small-button-height px-small-button-x">Move</Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => { setError(null); setMoving({ state: 'idle' }) }}
                className="h-small-button-height px-small-button-x">
                Cancel
              </Button>
            </>
          ) : moving.state === 'confirm' ? (
            <>
              <span className="flex-1">Move {count} to {moving.folder}?</span>
              <Button type="button" size="sm" onClick={() => void move(moving.folder)} className="h-small-button-height px-small-button-x">
                Move
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setMoving({ state: 'idle' })}
                className="h-small-button-height px-small-button-x">
                Cancel
              </Button>
            </>
          ) : (
            <span role="status" className="text-muted-foreground">Moving {count} to {moving.folder}…</span>
          )}
          {error && (
            <p role="alert" className="basis-full text-settings-small text-destructive">
              {error}
            </p>
          )}
        </form>
      )}
      <Row title="Log folder" small="For bug reports">
        <Button size="sm" variant="ghost" onClick={() => void openLogFolder()} className="h-small-button-height bg-card2 px-small-button-x">
          <FolderOpen aria-hidden className="size-icon-sm" />
          Open log folder
        </Button>
      </Row>
    </>
  )
}

function AboutSection({ version }: { version: string }) {
  return (
    <>
      <UpdateRow />
      <Row title={`Mull ${version}`}>
        <Button size="sm" variant="outline" onClick={() => void quitApp()} className="h-small-button-height bg-transparent px-small-button-x">
          <Power aria-hidden className="size-icon-sm" />
          Quit Mull
        </Button>
      </Row>
      <Row title="Ad breaks" small={<>Uses SponsorBlock data from <a href={CREDIT} target="_blank" rel="noreferrer" className="underline">{CREDIT}</a></>} />
      <Row title="Downloads" small={DOWNLOAD_NOTE} />
    </>
  )
}

/** Mull's own update (spec §4, Updates): checked again whenever Settings opens. */
function UpdateRow() {
  const [update, setUpdate] = useUpdate(true)
  const [busy, setBusy] = useState<string | null>(null) // Update and restart was refused: this is working
  const start = async (whenDone = false) => {
    const started = await startUpdate(whenDone)
    if (started && 'refused' in started) return setBusy(started.refused)
    setBusy(null)
    if (started) setUpdate(started)
  }
  if (!update) return null
  if (busy && update.state === 'available') {
    return (
      <Row title="Update available" small={`${busy} Update once it’s done, or come back later.`}>
        <div className="flex gap-button-gap">
          <Button size="sm" variant="ghost" onClick={() => setBusy(null)} className="h-small-button-height bg-card2 px-small-button-x">
            Not now
          </Button>
          <Button size="sm" onClick={() => void start(true)} className="h-small-button-height px-small-button-x">
            Update when it’s done
          </Button>
        </div>
      </Row>
    )
  }
  const line = <span className="select-all break-all font-mono">{INSTALL_LINE}</span>
  switch (update.state) {
    case 'up_to_date':
      return <Row title={`Up to date · ${update.commit}`} />
    case 'checking':
      return <Row title="Checking for updates…" />
    case 'check_failed':
      return <Row title={`Mull · ${update.commit}`} small="Couldn’t check for updates. Mull tries again later." />
    case 'unknown':
      return <Row title="Update" small={<>Paste this into Terminal: {line}</>}><CopyButton text={INSTALL_LINE} label="Copy the install line" /></Row>
    case 'failed':
      return (
        <Row title="Mull couldn’t update" small={
          <span role="alert" className="block">
            It’s still running this version. Try again, or paste this into Terminal: {line}
            <ErrorDetails details={update.details ?? ''} />
          </span>
        }>
          <div className="flex gap-button-gap">
            <CopyButton text={INSTALL_LINE} label="Copy the install line" />
            <Button size="sm" variant="ghost" onClick={() => void start()} className="h-small-button-height bg-card2 px-small-button-x">
              <RotateCcw aria-hidden className="size-icon-sm" />
              Try again
            </Button>
          </div>
        </Row>
      )
    case 'available':
      return (
        <Row title="Update available" small="Mull restarts with the new version. Open windows reload by themselves.">
          <Button size="sm" onClick={() => void start()} className="h-small-button-height px-small-button-x">
            <Download aria-hidden className="size-icon-sm" />
            Update and restart
          </Button>
        </Row>
      )
    case 'waiting':
      return <Row title="Update waiting" small={`${update.busy ?? ''} Mull updates once it’s done.`} />
    case 'updating':
    case 'restarting':
      return (
        <Row title={update.state === 'updating' ? 'Updating…' : 'Restarting…'} small={
          <span role="status" className="flex items-center gap-button-gap">
            <Spinner />
            {update.state === 'updating'
              ? update.progress
              : update.busy
                ? `Updated. ${update.busy} Mull restarts once it’s done.`
                : 'Mull is starting the new version.'}
          </span>
        } />
      )
  }
  return null
}

function Spinner() {
  return <span aria-hidden className="size-spinner shrink-0 animate-spin rounded-pill border-2 border-line-strong border-t-muted-foreground" />
}
