/** The web app's one client for Episodes (see docs/api.md). */

export type EpisodeError = { message: string; advice: string; details: string }

export type Episode = {
  id: string
  title: string
  show: string
  duration: number
  /** in_line · working · waiting (for internet) · waiting_ai · failed · ready */
  status: string
  /** The step it is on, or failed at (or waits at): audio · transcript · speakers · names · summary */
  step: string | null
  progress: number | null
  /** While working or waiting: words to show instead of the usual, e.g. "Downloading the speech model", "Waiting for models…". */
  note: string | null
  steps_done: string[]
  error: EpisodeError | null
  /** While `waiting_ai`: why the Speaker names or the Summary wait. It carries on by itself. */
  waiting_for_ai: AIWait | null
  can_cancel: boolean
  warning: string | null
  /** When it was pasted (ISO time). */
  added?: string | null
  /** When its Hub was last opened (ISO time), or null if never. */
  opened?: string | null
  /** When it last became ready (ISO time). */
  ready_at?: string | null
  /** The Show on YouTube, if YouTube said. */
  show_url?: string | null
  /** Finished while no window was open, and not opened since. */
  new?: boolean
  /** The current Summary's verdict, TL;DR and where its Best part starts (Home's stamp). Null: no Summary, or one
   * written before Worth it?. */
  worth_it?: Brief | null
}

/** No AI set up, signed out, or at its usage limit (`resets_at`: Unix seconds, if known). */
export type AIWait = {
  reason: 'no_ai' | 'signed_out' | 'usage_limit'
  details: string
  resets_at: number | null
  since: number
  /** The AI it waits for: "claude" or "codex" (none: no AI set up). */
  ai?: string | null
}

/** An AI's short name, as people see it: "Claude", "Codex". */
export function aiName(id: string): string {
  return ({ claude: 'Claude', codex: 'Codex' } as Record<string, string>)[id] ?? id
}

/** Something wrong with the whole app, shown as a banner on every page. */
/** An app-wide problem, shown as a banner on every page until it's fixed. `button`: its one button's words. `ai`: the
 * AI a sign-in problem is about. */
export type Problem = { id: string; message: string; advice: string; button: string; details: string; ai?: string | null }

export type AddResult =
  | { kind: 'added'; episode: Episode }
  | { kind: 'already'; episode: Episode }
  | { kind: 'refused'; message: string }
  | { kind: 'confirm'; question: string }

const SERVER_DOWN = "Mull didn't answer. Try again in a moment."

export async function addEpisode(link: string, longOk = false): Promise<AddResult> {
  let response: Response
  try {
    response = await fetch('/api/episodes', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ link, long_ok: longOk }),
    })
  } catch {
    return { kind: 'refused', message: SERVER_DOWN }
  }
  const body = await response.json().catch(() => ({}))
  if (response.status === 201) return { kind: 'added', episode: body.episode }
  if (response.status === 200 && body.already) return { kind: 'already', episode: body.episode }
  if (response.status === 409) return { kind: 'confirm', question: body.confirm }
  return { kind: 'refused', message: body.refused ?? SERVER_DOWN }
}

export async function listEpisodes(): Promise<Episode[]> {
  const response = await fetch('/api/episodes')
  return response.ok ? (await response.json()).episodes : []
}

/** The free YouTube info saved when the Episode was added (shown in the Hub until the Summary exists). */
export type YouTubeInfo = {
  url: string
  /** "2026-11-17", or null if YouTube didn't say */
  upload_date: string | null
  description: string
  chapters: { start: number; title: string }[]
}

/** One Episode for its Hub: the card plus its YouTube info. */
export async function getEpisode(id: string): Promise<{ episode: Episode; youtube: YouTubeInfo | null } | null> {
  const response = await fetch(`/api/episodes/${encodeURIComponent(id)}`)
  if (!response.ok) return null
  const body = await response.json().catch(() => null)
  if (!body?.episode) return null // a bad answer: no Episode
  return { episode: body.episode, youtube: body.youtube ?? null }
}

export const thumbnailUrl = (id: string) => `/api/episodes/${encodeURIComponent(id)}/thumbnail.jpg`

/** The Hub was opened: the server notes when (Home's Pick up, "Opened today", New). */
export async function markOpened(id: string): Promise<void> {
  await fetch(`/api/episodes/${encodeURIComponent(id)}/opened`, { method: 'POST' }).catch(() => null)
}

export async function retryEpisode(id: string): Promise<Episode | null> {
  const response = await fetch(`/api/episodes/${encodeURIComponent(id)}/retry`, { method: 'POST' })
  return response.ok ? (await response.json()).episode : null
}

export async function cancelEpisode(id: string): Promise<boolean> {
  const response = await fetch(`/api/episodes/${encodeURIComponent(id)}/cancel`, { method: 'POST' })
  return response.ok
}

export async function listProblems(): Promise<Problem[]> {
  const response = await fetch('/api/problems').catch(() => null)
  return response?.ok ? (await response.json()).problems : []
}

/** A banner's button: Check again (disk_full), Retry (models), Try again (ytdlp_update). Gives the problems now. */
export async function fixProblem(id: string): Promise<Problem[] | null> {
  const response = await fetch(`/api/problems/${encodeURIComponent(id)}/fix`, { method: 'POST' }).catch(() => null)
  return response?.ok ? (await response.json()).problems : null
}

/** A checked link back to the moment: the Transcript line's start, its Speaker (id, and name as it is now) and a short quote. */
export type TimeLink = { time: number; speaker_id?: string; speaker: string; quote: string }

/** One message in a Chat. An answer may be cut short by Stop, or have broken. */
export type ChatMessage = {
  role: 'user' | 'ai'
  text: string
  at: string
  /** An answer's [hh:mm:ss] times, checked (one per line it points at). */
  links?: TimeLink[]
  /** The 2–4 moment cards under an answer. */
  moments?: TimeLink[]
  stopped?: boolean
  /** The CLI compacted the Chat's session on the way to this answer. */
  compacted?: boolean
  /** `kind`: "signed_out" (its AI isn't signed in) or "usage_limit" */
  error?: EpisodeError & { kind?: string }
}

/** A Chat about one Episode (see docs/api.md, Chat). */
export type Chat = {
  id: string
  name: string
  /** Which AI answers: "claude" or "codex" */
  ai: string
  started: string
  messages: ChatMessage[]
  /** A question is waiting for its answer. */
  answering: boolean
  /** The answer being written right now. */
  draft: ChatDraft | null
  /** Follow-ups asked meanwhile, waiting their turn (not in `messages` until then). */
  queued: string[]
  /** A few lines the AI wrote about this Chat; null until written. */
  recap?: string | null
  /** Started with Ask about this on this Topic. */
  topic?: Topic | null
  /** Started with Start fresh Chat from this Chat. */
  /** `gone`: that Chat was deleted since. */
  continued_from?: { id: string; name: string; gone?: boolean } | null
  /** How full the Chat is (see ChatContext). */
  context?: ChatContext
}

/**
 * How full a Chat is, in tokens: `used` now, of `size` (what its AI can hold; null until it answered once). `start`:
 * after its session's first answer (mostly the Transcript). `fresh_at`: the share at which Start fresh Chat is offered.
 */
export type ChatContext = { used: number; size: number | null; start?: number; fresh_at: number }

/** A Topic from the Summary's Topic timeline, as Ask about this gives it to a new Chat. */
export type Topic = { title: string; start: number; end: number }

export type ChatDraft = { status: string; text: string }

const chatsUrl = (id: string) => `/api/episodes/${encodeURIComponent(id)}/chats`

export async function listChats(id: string): Promise<Chat[]> {
  const response = await fetch(chatsUrl(id)).catch(() => null)
  return response?.ok ? (await response.json()).chats : []
}

/**
 * Ask a question: in a new Chat or, with `chat`, as a follow-up. A new Chat is named after its question, or after
 * `start.topic` (Ask about this); `start.ai` picks its AI (else the Default AI). Null if it wasn't taken.
 */
export async function askChat(
  id: string,
  text: string,
  chat?: string,
  start?: { ai?: string; topic?: Topic; continued_from?: string },
): Promise<Chat | null> {
  const url = chat ? `${chatsUrl(id)}/${encodeURIComponent(chat)}/messages` : chatsUrl(id)
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text, ...(!chat && start) }),
  }).catch(() => null)
  return response?.ok ? (await response.json()).chat : null
}

/** Give a Chat a new name (its files are renamed too). Null if it wasn't taken. */
export async function renameChat(id: string, chat: string, name: string): Promise<Chat | null> {
  const response = await fetch(`${chatsUrl(id)}/${encodeURIComponent(chat)}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name }),
  }).catch(() => null)
  return response?.ok ? (await response.json()).chat : null
}

/** The user left this Chat: if it changed, the AI writes its Recap. `keepalive`: the page is going away. */
export function leaveChat(id: string, chat: string, keepalive = false): void {
  void fetch(`${chatsUrl(id)}/${encodeURIComponent(chat)}/leave`, { method: 'POST', keepalive }).catch(() => null)
}

/** Delete a Chat: its files go to the Trash; its Kept answers stay. */
export async function deleteChat(id: string, chat: string): Promise<boolean> {
  const response = await fetch(`${chatsUrl(id)}/${encodeURIComponent(chat)}`, { method: 'DELETE' }).catch(() => null)
  return !!response?.ok
}

/** The AIs set up for Chats, and the Default AI among them (null: none set up). */
export type Ais = { ais: { id: string; name: string }[]; default: string | null }

export async function listAis(): Promise<Ais> {
  const response = await fetch('/api/ais').catch(() => null)
  return response?.ok ? response.json() : { ais: [], default: null }
}

/** Stop the answer being written. `force`: Force stop (stop waiting for the AI now). */
export async function stopChat(id: string, chat: string, force = false): Promise<void> {
  await fetch(`${chatsUrl(id)}/${encodeURIComponent(chat)}/stop`, {
    method: 'POST',
    ...(force && { headers: { 'content-type': 'application/json' }, body: JSON.stringify({ force: true }) }),
  }).catch(() => null)
}

/** Is the user's `claude` or `codex` (`ai`) signed in? `signed_in` null: not installed, or it wouldn't say. Not
 * installed: its official one-line install. Null: no answer. */
export type SignInCheck = { signed_in: boolean | null; installed: boolean; install_command: string }
export async function aiSignedIn(ai: string): Promise<SignInCheck | null> {
  const response = await fetch(`/api/${encodeURIComponent(ai)}/sign-in`).catch(() => null)
  if (!response?.ok) return null
  const got = await response.json()
  return { signed_in: got.signed_in ?? null, installed: got.installed ?? true, install_command: got.install_command ?? '' }
}

/** Open macOS Terminal running the real `claude auth login` or `codex login`. */
export async function signInTo(ai: string): Promise<void> {
  await fetch(`/api/${encodeURIComponent(ai)}/sign-in`, { method: 'POST' }).catch(() => null)
}

/** A Kept answer (see docs/api.md, Kept answers): a copy, so it needs nothing from its Chat. */
export type KeptAnswer = {
  id: string
  question: string
  answer: string
  links: TimeLink[]
  moments: TimeLink[]
  /** The Chat it came from (its id and name), and the answer's place in it. */
  chat: string
  chat_name: string
  message: number
  kept: string
}

const keptUrl = (id: string) => `/api/episodes/${encodeURIComponent(id)}/kept`

/** This Episode's Kept answers, newest first. */
export async function listKept(id: string): Promise<KeptAnswer[]> {
  const response = await fetch(keptUrl(id)).catch(() => null)
  return response?.ok ? (await response.json()).kept : []
}

/** Keep the answer at `message` in a Chat. Null if it wasn't kept. */
export async function keepAnswer(id: string, chat: string, message: number): Promise<KeptAnswer | null> {
  const response = await fetch(keptUrl(id), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat, message }),
  }).catch(() => null)
  return response?.ok ? (await response.json()).kept : null
}

/** Let a Kept answer go. */
export async function letGoKept(id: string, kept: string): Promise<boolean> {
  const response = await fetch(`${keptUrl(id)}/${encodeURIComponent(kept)}`, { method: 'DELETE' }).catch(() => null)
  return !!response?.ok
}

/** Name the Speakers (Looks right sends no names; a saved Edit sends only the ones the user changed). The same name
 * twice merges them. `seen`: the names the user was looking at (null: "Speaker N"); only those still the same, and
 * the changed ones, are confirmed, so a guess that landed meanwhile isn't. Null if it didn't work. */
export async function nameSpeakers(
  id: string,
  names: Record<string, string>,
  seen: Record<string, string | null>,
): Promise<{ id: string; name: string | null; role: string | null; confirmed: boolean }[] | null> {
  const response = await fetch(`/api/episodes/${encodeURIComponent(id)}/speakers`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ names, seen }),
  }).catch(() => null)
  return response?.ok ? (await response.json()).speakers : null
}

/** A ▶ link in the Summary: the Transcript line's start, its Speaker (id, and name as it is now) and a short quote. */
export type SummaryLink = { text: string; time: number; speaker_id: string; speaker: string; quote: string }

/** What Home shows of Worth it?: the verdict, the TL;DR, reason and "Worth it if…" (on hover), where the first part
 * starts (seconds), if any, how many parts and their total seconds (added up by Mull), and whether it is For you
 * (approved Taste notes shaped it). A card saved before parts had only the first four. */
export type Brief = {
  verdict: Verdict
  tldr: string[]
  best_at?: number | null
  parts?: number
  total?: number
  reason?: string | null
  if?: string | null
  for_you?: boolean
}

/** TL;DR is enough · Watch the best part · Worth the full watch. */
export type Verdict = 'tldr' | 'best_part' | 'full'

/** Worth it?, the Summary's first part: is this Video worth my time? */
export type WorthIt = {
  /** 1–3 short lines: what you'd know if you watched it all. */
  tldr: string[]
  for: string
  /** 1–3 stretches worth watching (seconds), in order: some for "Watch the best part", maybe some for the full
   * watch, none for the TL;DR. An older Summary's one Best part reads as one. */
  parts: Part[]
  verdict: Verdict
  reason: string
  /** "Worth it if …": what would make it worth (more of) your time. Null when the notes matched. */
  if: string | null
  /** How the Taste notes fit this Video (no notes: unknown). */
  fit: 'matched' | 'mixed' | 'unknown'
  /** The Taste notes' revision it was written with, or null (none shared, or written before Taste). */
  taste: string | null
  /** Approved Taste notes shaped it (fit matched or mixed). */
  for_you: boolean
}

export type Part = { start: number; end: number; why: string | null }

/** An Episode's Summary (see docs/api.md, Summary): the 7 parts. */
export type Summary = {
  written: string
  /** Missing in a Summary written before Worth it? existed (the Summary tab offers a Rewrite). */
  worth_it?: WorthIt | null
  /** Which AI wrote it: "claude" */
  ai: string
  theme: string
  key_points: SummaryLink[]
  topics: { start: number; end: number; title: string; gist: string | null }[]
  /** Empty: no guest, so the part is hidden. */
  guests: { speaker_id: string | null; name: string; bio: string }[]
  /** The guest's own work first. A `url` only if it is in the YouTube description; `time` if it was said. */
  mentioned: { name: string; kind: string | null; note: string | null; url: string | null; time: number | null; own_work: boolean }[]
  quotes: { text: string; time: number; speaker_id: string; speaker: string }[]
  /** The 3 Starter questions, shown in every empty Chat (not in the Summary tab). */
  starters: string[]
  /** Paid ads and the Show plugging itself, as whole Transcript lines (seconds). "Not an ad" ones are left out. */
  ad_breaks: AdBreak[]
}

export type AdBreak = { start: number; end: number }

/** One of the (at most 2) older versions of the Summary, kept by Rewrite. `version` names it for switchSummary. */
export type OlderSummary = { version: string; written: string; ai: string; theme: string }

/** The Episode's Summary (null while there is none), its Worth it? while only that is written (the first job of the
 * first Summary, else null) and its older versions, newest first. Null: no answer. */
export async function getSummary(
  id: string,
): Promise<{ summary: Summary | null; worth_it: WorthIt | null; older: OlderSummary[] } | null> {
  const response = await fetch(`/api/episodes/${encodeURIComponent(id)}/summary`).catch(() => null)
  if (!response?.ok) return null
  const got = await response.json()
  return { summary: got.summary ?? null, worth_it: got.worth_it ?? null, older: got.older ?? [] }
}

/** Rewrite: the Summary is written again (at the end of the line). The Episode as it is now, or null. */
export async function rewriteSummary(id: string): Promise<Episode | null> {
  const response = await fetch(`/api/episodes/${encodeURIComponent(id)}/summary/rewrite`, { method: 'POST' }).catch(
    () => null,
  )
  return response?.ok ? (await response.json()).episode : null
}

/** Not an ad: the Ad break starting at `start` turns back into normal talk (for good, even after a Rewrite). The
 * Summary as it is now, or null. */
export async function notAnAd(id: string, start: number): Promise<{ summary: Summary; older: OlderSummary[] } | null> {
  const response = await fetch(`/api/episodes/${encodeURIComponent(id)}/ad-breaks/not-an-ad`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ start }),
  }).catch(() => null)
  return response?.ok ? await response.json() : null
}

/** Older versions: the picked one becomes the current Summary. What it is now, or null. */
export async function switchSummary(
  id: string,
  version: string,
): Promise<{ summary: Summary; older: OlderSummary[] } | null> {
  const response = await fetch(`/api/episodes/${encodeURIComponent(id)}/summary/switch`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ version }),
  }).catch(() => null)
  return response?.ok ? await response.json() : null
}

/** Settings (spec §11, docs/api.md Settings). Saved by the server in settings.json as soon as they change. */
export type Look = 'system' | 'light' | 'dark'
/** How Mull looks whenever it is light (Settings › Look › Light style). Mist is the default. */
export type LightStyle = 'mist' | 'linen'
export type Quality = 'fast' | 'best'
export type Model = { id: string; name: string }
export type SettingsAI = { id: string; name: string; set_up: boolean; models: Model[]; model: string }
/** The Best Transcript model: `downloading` (with %), `failed` (with the error), `ready` or `missing`. */
export type BestModel = { state: 'missing' | 'downloading' | 'ready' | 'failed'; percent: number | null; error: string | null }
export type Settings = {
  default_ai: string | null
  ais: SettingsAI[]
  transcript_quality: Quality
  best_model: BestModel
  /** The models every Episode needs, as on the Setup page. */
  models_download: ModelsState
  look: Look
  light_style: LightStyle
  episode_folder: string
  episodes: number
  version: string
  move_problem: string | null // Mull couldn't move a folder from its old name, Pod_Convo (it still uses the old one)
}
export type SettingsChange = Partial<{
  default_ai: string
  models: Record<string, string>
  transcript_quality: Quality
  look: Look
  light_style: LightStyle
}>
export type SummaryPrompt = { prompt: string; edited: boolean }

const json = (body: unknown): RequestInit => ({ headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })

export async function getSettings(): Promise<Settings | null> {
  const response = await fetch('/api/settings').catch(() => null)
  return response?.ok ? response.json() : null
}

export async function changeSettings(change: SettingsChange): Promise<Settings | null> {
  const response = await fetch('/api/settings', { method: 'PATCH', ...json(change) }).catch(() => null)
  return response?.ok ? response.json() : null
}

/** Move every Episode to a new Episode folder. `error`: why it didn't (nothing was deleted). */
/** Move every Episode to a new Episode folder. `leftBehind`: old copies (after a move to another disk) that couldn't
 * be removed; the Episodes are all safe in the new folder. */
export async function moveEpisodeFolder(
  folder: string,
): Promise<{ settings: Settings; leftBehind: string[] } | { error: string }> {
  const response = await fetch('/api/settings/episode-folder', { method: 'POST', ...json({ folder }) }).catch(() => null)
  if (!response) return { error: SERVER_DOWN }
  const body = await response.json().catch(() => ({}))
  if (!response.ok) return { error: typeof body.detail === 'string' ? body.detail : SERVER_DOWN }
  const { left_behind: leftBehind = [], ...settings } = body
  return { settings, leftBehind }
}

export async function getSummaryPrompt(): Promise<SummaryPrompt | null> {
  const response = await fetch('/api/settings/summary-prompt').catch(() => null)
  return response?.ok ? response.json() : null
}

export async function saveSummaryPrompt(prompt: string): Promise<SummaryPrompt | null> {
  const response = await fetch('/api/settings/summary-prompt', { method: 'PUT', ...json({ prompt }) }).catch(() => null)
  return response?.ok ? response.json() : null
}

/** Reset to default: the user's own prompt file goes. */
export async function resetSummaryPrompt(): Promise<SummaryPrompt | null> {
  const response = await fetch('/api/settings/summary-prompt', { method: 'DELETE' }).catch(() => null)
  return response?.ok ? response.json() : null
}

export async function openLogFolder(): Promise<void> {
  await fetch('/api/log-folder', { method: 'POST' }).catch(() => null)
}

/** Quit Mull: the server stops; the window then shows "Mull stopped." */
export async function quitApp(): Promise<void> {
  await fetch('/api/quit', { method: 'POST' }).catch(() => null)
}

/** The models every Episode needs (speech-to-text, the speaker-label helper and its model), downloading at once. */
export type ModelsState = {
  state: 'downloading' | 'ready' | 'failed'
  percent: number
  bytes_done: number
  bytes_total: number
  /** A rough guess from the speed so far; null until there is one. */
  seconds_left: number | null
  /** When failed: why (after 3 retries). */
  error: string | null
}
/** The Setup page (spec §4): shown on the first open only. */
export type Setup = {
  show: boolean
  models: ModelsState
  /** The AI CLIs looked for on this Mac. */
  ais: { id: string; name: string; installed: boolean }[]
  /** The official one-line install, shown with Copy when no AI CLI is found. */
  install_command: string
}

/** Asking again is also Check again (an AI found now lets waiting Summaries carry on). */
export async function getSetup(): Promise<Setup | null> {
  const response = await fetch('/api/setup').catch(() => null)
  return response?.ok ? response.json() : null
}

/** The Setup page was shown: it never comes back. */
export async function setupSeen(): Promise<void> {
  await fetch('/api/setup/seen', { method: 'POST' }).catch(() => null)
}

/** Retry the model download after it failed. */
export async function retryModels(): Promise<void> {
  await fetch('/api/models/retry', { method: 'POST' }).catch(() => null)
}

/** One Episode found by Search (⌘K), with the Transcript lines that hold every word typed. */
export type Found = {
  id: string
  title: string
  show: string
  duration: number
  lines: { start: number; speaker: string; text: string }[]
  /** how many more lines match than are given */
  more: number
}

/** Search (⌘K): Episodes whose title and Show, or Transcript lines, hold every word. Null if it failed. */
export async function search(words: string, signal?: AbortSignal): Promise<Found[] | null> {
  const response = await fetch(`/api/search?q=${encodeURIComponent(words)}`, { signal }).catch(() => null)
  if (!response?.ok) return null
  const body = await response.json().catch(() => null)
  return Array.isArray(body?.episodes) ? body.episodes : null
}

/** Mull's own update (Settings › About, spec §4 Updates; docs/api.md GET /api/update). `commit` and `latest` are
 * short commits. `progress`: while updating. `busy`: what a waiting update waits for. `details`: why it failed. */
export type UpdateState = {
  state: 'unknown' | 'checking' | 'up_to_date' | 'available' | 'check_failed' | 'waiting' | 'updating' | 'restarting' | 'failed'
  commit: string | null
  latest: string | null
  progress: string | null
  details: string | null
  busy: string | null
}

export async function getUpdate(check = false): Promise<UpdateState | null> {
  const response = await fetch(check ? '/api/update/check' : '/api/update', check ? { method: 'POST' } : undefined)
    .catch(() => null)
  return response?.ok ? response.json() : null
}

/** Update and restart. `refused`: what is working, so it didn't start (ask again with `whenDone`). */
export async function startUpdate(whenDone = false): Promise<UpdateState | { refused: string } | null> {
  const response = await fetch('/api/update', { method: 'POST', ...json({ when_done: whenDone }) }).catch(() => null)
  if (!response) return null
  const body = await response.json().catch(() => ({}))
  if (response.status === 409) return { refused: String(body.detail) }
  return response.ok ? body : null
}

/** Taste (Settings › Taste): the user's notes on what makes a Video worth their time, kept on this Mac. `ai`: the
 * Default AI, the one they would go to; `shared_with`: the AI the user agreed to share them with; `sharing`: they go
 * with the next Worth it? (shared with the Default AI, and not empty). `revision` changes with the text.
 * `old_prompt`: the user's own Summary prompt still says most videos don't need a full watch. */
export type Taste = {
  notes: string
  revision: string | null
  ai: string | null
  shared_with: string | null
  sharing: boolean
  /** Earlier versions, newest first. `from`: the Videos whose replies led to the suggested change that replaced it. */
  history: { at: string; text: string; from?: string[] | null }[]
  old_prompt: boolean
  /** How much was worth it? answers, newest first, one per Video (ticket 51). */
  answers: TasteAnswer[]
  /** What Review would send now: the newest unreviewed answers from the past 60 days (at most 6). */
  review: (TasteAnswer & { days: number })[]
  /** 3 or more answers from different Videos are waiting: the Hub offers Review. */
  offer_review: boolean
  /** The AI's one suggested edit, until Use change or Dismiss. */
  suggestion: Suggestion | null
}

/** How much was worth it?: All of it, Just parts or TL;DR. */
export type Worth = 'all' | 'parts' | 'tldr'
export const WORTH_WORDS: Record<Worth, string> = { all: 'All of it', parts: 'Just parts', tldr: 'TL;DR' }
export type TasteAnswer = { video: string; title: string; answer: Worth; why: string | null; at: string }
/** One suggested edit: `old` the exact words replaced or deleted, `new` the words added or put in. `from`/`titles`:
 * the replies that prompted it. */
export type Suggestion = {
  kind: 'add' | 'replace' | 'delete'
  old: string | null
  new: string | null
  why: string
  from: string[]
  titles: string[]
  at: string
}

async function tasteCall(url: string, method: string, body?: unknown): Promise<Taste | null> {
  const got = await tasteCallOr(url, method, body)
  return 'error' in got ? null : got
}

/** Like tasteCall, with the server's words when it refuses. */
async function tasteCallOr(url: string, method: string, body?: unknown): Promise<Taste | { error: string }> {
  const response = await fetch(url, { method, ...(body === undefined ? {} : json(body)) }).catch(() => null)
  if (!response) return { error: 'Mull didn’t answer.' }
  const got = await response.json().catch(() => null)
  if (!response.ok) return { error: typeof got?.detail === 'string' ? got.detail : 'That didn’t work.' }
  return got && typeof got.notes === 'string' && Array.isArray(got.history) ? got : { error: 'That didn’t work.' }
}

export const getTaste = () => tasteCall('/api/taste', 'GET')
/** Save the notes (autosave), and with `share` also share them with `ai`, the AI named on screen (Use these notes).
 * null when that isn't the Default AI any more (the screen is behind a switch): nothing is saved. */
export const saveTaste = (notes: string, share = false, ai?: string | null) =>
  tasteCall('/api/taste/notes', 'PUT', share ? { notes, share, ai } : { notes, share })
/** Share the notes with `ai`, the AI named on screen, or Pause. null when that isn't the Default AI any more. */
export const shareTaste = (share: boolean, ai?: string | null) =>
  tasteCall('/api/taste', 'PATCH', share ? { share, ai } : { share })
export const restoreTaste = (at: string) => tasteCall('/api/taste/restore', 'POST', { at })
export const eraseTaste = () => tasteCall('/api/taste', 'DELETE')
/** How much was worth it? for this Video (kept on this Mac; a new answer replaces the old one). */
export const answerWorthIt = (video: string, answer: Worth, why: string | null = null) =>
  tasteCall(`/api/taste/answers/${encodeURIComponent(video)}`, 'PUT', { answer, why })
/** Undo the answer. `restore`: it fed a change the user accepted; the notes from before it, for Restore. */
export const undoAnswer = (video: string) =>
  tasteCall(`/api/taste/answers/${encodeURIComponent(video)}`, 'DELETE') as Promise<
    (Taste & { restore: { at: string; text: string } | null }) | null
  >
/** Ask Claude/Codex (`ai`, named on screen) for one suggested edit from these replies and the notes. */
export const reviewTaste = (ai: string | null, videos: string[]) =>
  tasteCallOr('/api/taste/review', 'POST', { ai, videos })
/** Use change, or Dismiss. */
export const decideSuggestion = (use: boolean) => tasteCallOr('/api/taste/suggestion', 'POST', { use })

/** Re-check all stamps with my taste (ticket 52): the run (`idle` before the first), and how many Videos a new run
 * would re-check now (`stale`). `done` counts Videos finished, `checked` those re-judged, `failed` the ids that
 * couldn't be (for Retry). `why` a run stopped by itself: the notes were paused or erased, the Default AI switched,
 * or the AI was signed out, at its limit or gone. */
export type Recheck = {
  stale: number
  state: 'idle' | 'running' | 'stopping' | 'done' | 'stopped'
  ai: string | null
  total: number
  done: number
  checked: number
  failed: string[]
  why: null | 'paused' | 'erased' | 'switched' | 'signed_out' | 'usage_limit' | 'no_ai'
}

async function recheckCall(url: string, method: string, body?: unknown): Promise<Recheck | { error: string }> {
  const response = await fetch(url, { method, ...(body === undefined ? {} : json(body)) }).catch(() => null)
  if (!response) return { error: 'Mull didn’t answer.' }
  const got = await response.json().catch(() => ({}))
  if (!response.ok) return { error: typeof got.detail === 'string' ? got.detail : 'That didn’t work.' }
  return got
}

export const getRecheck = () => recheckCall('/api/taste/recheck', 'GET')
/** Start a run with `ai`, the AI named in the confirm (refused if it isn't the Default AI sharing the notes any more).
 * `retry`: only the Videos that couldn't be re-checked last time. */
export const startRecheck = (ai: string | null, retry = false) => recheckCall('/api/taste/recheck', 'POST', { ai, retry })
/** Stop: the current Video finishes, the rest are left. */
export const stopRecheck = () => recheckCall('/api/taste/recheck/stop', 'POST')

/** One turn of the onboarding chat: a question and the answer (null: skipped). */
export type TalkTurn = { question: string; answer: string | null }

/** The next turn of the onboarding chat with the Default AI: its next question, or the draft notes (`review`: write
 * them now). `ai`: the AI named on screen; refused (an error) if it isn't the Default AI any more. `error`: it didn't
 * work, in words to show (the conversation is kept, for Retry). */
export async function talk(
  turns: TalkTurn[],
  review = false,
  ai: string | null = null,
): Promise<{ question: string } | { notes: string } | { error: string }> {
  const response = await fetch('/api/taste/talk', { method: 'POST', ...json({ turns, review, ai }) }).catch(() => null)
  if (!response) return { error: 'Mull didn’t answer.' }
  const got = await response.json().catch(() => ({}))
  return response.ok ? got : { error: typeof got.detail === 'string' ? got.detail : 'That didn’t work.' }
}
