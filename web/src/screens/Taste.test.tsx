import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import type { Recheck, Suggestion, Taste, TalkTurn } from '../lib/api'
import { FakeSource } from '../test-fakes'

/** Stands in for the server (the network edge): Taste, the onboarding chat's AI, Setup and Settings. `talks` is
 * every turn sent to the chat; `replies` what the AI answers next, in order. */
const FIRST = 'What’s the last conversation you didn’t want to end?'
let taste: Taste
let sent: { method: string; url: string; body?: unknown }[]
let talks: { turns: TalkTurn[]; review: boolean; ai?: string | null }[]
let replies: ({ question: string } | { notes: string } | { status: number; detail: string })[]
let setupShow: boolean
let signedIn: boolean
let defaultAi: string | null // null: the settings endpoint isn't there
let settingsGate: Promise<void> | null // a Default AI change lands on the server only once this resolves
let recheck: Recheck // Re-check all stamps: the run, and how many Videos a new one would re-check
let suggestion: Suggestion | null // what the AI suggests on the next Ask

const settingsWith = (ai: string) => ({
  default_ai: ai,
  ais: ['claude', 'codex'].map((id) => ({ id, name: id, set_up: true, model: 'recommended', models: [{ id: 'recommended', name: 'Recommended' }] })),
  transcript_quality: 'fast',
  best_model: { state: 'missing', percent: null, error: null },
  models_download: { state: 'ready', percent: 100, bytes_done: 1, bytes_total: 1, seconds_left: null, error: null },
  look: 'system', light_style: 'mist', episode_folder: '/tmp/Mull', episodes: 0, version: '0.1.0', move_problem: null,
})

const empty: Taste = { notes: '', revision: null, ai: 'claude', shared_with: null, sharing: false, history: [], old_prompt: false, answers: [], review: [], offer_review: false, suggestion: null }

beforeEach(() => {
  taste = empty
  sent = []
  talks = []
  replies = []
  setupShow = false
  signedIn = true
  defaultAi = null
  settingsGate = null
  suggestion = null
  recheck = { stale: 42, state: 'idle', ai: null, total: 0, done: 0, checked: 0, failed: [], why: null }
  location.hash = ''
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    const body = init?.body ? JSON.parse(String(init.body)) : undefined
    if (method !== 'GET') sent.push({ method, url, ...(body !== undefined && { body }) })
    const reply = (status: number, data: unknown) =>
      new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } })
    if (url === '/api/taste/talk') {
      talks.push(body)
      if (!body.turns.length) return reply(200, { question: FIRST })
      if (body.ai !== taste.ai) return reply(409, { detail: `The Default AI is now ${taste.ai}. Your reply wasn't sent.` })
      const next = replies.shift() ?? { notes: '' }
      return 'status' in next ? reply(next.status, { detail: next.detail }) : reply(200, next)
    }
    const otherAi = () => reply(409, { detail: `The Default AI is now ${taste.ai}. Nothing was shared.` })
    if (url === '/api/taste/notes') {
      if (body.share && body.ai !== taste.ai) return otherAi()
      const share = body.share ? { shared_with: taste.ai, sharing: !!body.notes } : {}
      taste = { ...taste, notes: body.notes, revision: 'rev-new', ...share }
      return reply(200, taste)
    }
    if (url === '/api/taste' && method === 'PATCH') {
      if (body.share && body.ai !== taste.ai) return otherAi()
      taste = { ...taste, shared_with: body.share ? taste.ai : null, sharing: body.share && !!taste.notes }
      return reply(200, taste)
    }
    if (url === '/api/taste' && method === 'DELETE') {
      taste = empty
      return reply(200, taste)
    }
    if (url === '/api/taste/restore') {
      const found = taste.history.find((h) => h.at === body.at)!
      taste = { ...taste, notes: found.text, history: [{ at: 'now', text: taste.notes }] }
      return reply(200, taste)
    }
    if (url === '/api/taste/recheck' && method === 'POST') {
      if (body.ai !== taste.ai) return reply(409, { detail: 'The Default AI is now someone else. Nothing was sent.' })
      recheck = { ...recheck, state: 'running', ai: body.ai, total: body.retry ? recheck.failed.length : recheck.stale, done: 0, checked: 0, failed: [] }
      return reply(200, recheck)
    }
    if (url === '/api/taste/review') {
      if (body.ai !== taste.ai || taste.shared_with !== taste.ai) return otherAi()
      const left = taste.review.filter((a) => !body.videos.includes(a.video))
      taste = suggestion ? { ...taste, suggestion } : { ...taste, review: left, offer_review: false }
      return reply(200, taste)
    }
    if (url === '/api/taste/suggestion') {
      const s = taste.suggestion!
      const notes = body.use ? `${taste.notes}\n\n${s.new}` : taste.notes
      taste = { ...taste, notes, suggestion: null, review: [], offer_review: false,
        history: body.use ? [{ at: 'now', text: taste.notes, from: s.from }, ...taste.history] : taste.history }
      return reply(200, taste)
    }
    if (url === '/api/taste/recheck/stop') return reply(200, (recheck = { ...recheck, state: 'stopping' }))
    if (url === '/api/taste/recheck') return reply(200, recheck)
    if (url === '/api/taste') return reply(200, taste)
    if (url === '/api/setup')
      return reply(200, {
        show: setupShow,
        models: { state: 'ready', percent: 100, bytes_done: 1, bytes_total: 1, seconds_left: null, error: null },
        ais: [{ id: 'claude', name: 'Claude', installed: true }],
        install_command: '',
      })
    if (url === '/api/claude/sign-in' || url === '/api/codex/sign-in') return reply(200, { signed_in: signedIn })
    if (url === '/api/settings/summary-prompt') return reply(200, { prompt: 'Prompt.', edited: false })
    if (url === '/api/settings' && method === 'PATCH') {
      if (settingsGate) await settingsGate
      defaultAi = body.default_ai
      taste = { ...taste, ai: defaultAi, sharing: taste.shared_with === defaultAi && !!taste.notes }
    }
    if (url === '/api/settings' && defaultAi) return reply(200, settingsWith(defaultAi))
    if (url === '/api/settings') return reply(404, {})
    if (url === '/api/episodes') return reply(200, { episodes: [] })
    if (url === '/api/problems') return reply(200, { problems: [] })
    return reply(200, {})
  })
})

afterEach(() => vi.unstubAllGlobals())

const tasteSection = () => screen.getByRole('region', { name: 'Taste' })

async function answer(text: string) {
  fireEvent.change(screen.getByRole('textbox', { name: 'Your reply' }), { target: { value: text } })
  fireEvent.click(screen.getByRole('button', { name: 'Send reply' }))
  await act(async () => {})
}

test('Setup offers Make Worth it? personal once the AI is ready; the chat asks, then the draft is saved only on Use these notes', async () => {
  setupShow = true
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: /Make Worth it\? personal/ }))

  expect(await screen.findByText(FIRST)).toBeInTheDocument()
  expect(screen.getByText(/Claude sees your replies/)).toBeInTheDocument()
  replies = [{ question: 'The predictions, or hearing someone push back?' }]
  await answer('A debate about AI forecasts.')
  expect(await screen.findByText('The predictions, or hearing someone push back?')).toBeInTheDocument()
  expect(talks.at(-1)!.turns).toEqual([{ question: FIRST, answer: 'A debate about AI forecasts.' }])

  replies = [{ notes: 'I stay for the pushback.' }]
  fireEvent.click(screen.getByRole('button', { name: 'Review notes' }))
  const draft = await screen.findByRole('textbox', { name: 'Draft taste notes' })
  expect(talks.at(-1)!.review).toBe(true)
  expect(draft).toHaveValue('I stay for the pushback.')
  expect(sent.some((s) => s.url === '/api/taste/notes')).toBe(false) // nothing saved yet

  fireEvent.change(draft, { target: { value: 'I stay for the pushback. I skip life stories.' } })
  fireEvent.click(screen.getByRole('button', { name: 'Use these notes' }))
  await waitFor(() => expect(location.hash).toBe(''))
  expect(sent).toContainEqual({
    method: 'PUT', url: '/api/taste/notes', body: { notes: 'I stay for the pushback. I skip life stories.', share: true, ai: 'claude' },
  })
})

test('no Make Worth it? personal while the AI is not signed in', async () => {
  setupShow = true
  signedIn = false
  render(<App />)
  await screen.findByRole('heading', { name: 'Let’s get you set up.' })
  await act(async () => {})
  expect(screen.queryByRole('button', { name: /Make Worth it\? personal/ })).not.toBeInTheDocument()
})

test('Skip this question skips it; after 4 questions the draft comes; Discard saves nothing', async () => {
  location.hash = '#/talk'
  render(<App />)
  await screen.findByText(FIRST)
  replies = [{ question: 'Q2?' }, { question: 'Q3?' }, { question: 'Q4?' }, { notes: 'Drafted.' }]

  fireEvent.click(screen.getByRole('button', { name: 'Skip this question' }))
  await screen.findByText('Q2?')
  expect(talks.at(-1)!.turns).toEqual([{ question: FIRST, answer: null }])
  await answer('Two.')
  await screen.findByText('Q3?')
  await answer('Three.')
  await screen.findByText('Q4?')
  await answer('Four.')

  expect(await screen.findByRole('textbox', { name: 'Draft taste notes' })).toHaveValue('Drafted.')
  expect(talks.at(-1)!.turns).toHaveLength(4)
  fireEvent.click(screen.getByRole('button', { name: 'Discard' }))
  expect(location.hash).toBe('')
  expect(sent.some((s) => s.url === '/api/taste/notes')).toBe(false)
})

test('Go to Home always works in the chat', async () => {
  location.hash = '#/talk'
  render(<App />)
  await screen.findByText(FIRST)
  fireEvent.click(screen.getByRole('button', { name: 'Go to Home' }))
  expect(location.hash).toBe('')
})

test('when the AI fails, the reply stays for Retry', async () => {
  location.hash = '#/talk'
  render(<App />)
  await screen.findByText(FIRST)
  replies = [{ status: 409, detail: 'Claude isn’t signed in.' }, { question: 'Q2?' }]

  await answer('My answer.')

  expect(await screen.findByRole('alert')).toHaveTextContent('Claude isn’t signed in.')
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
  expect(await screen.findByText('Q2?')).toBeInTheDocument()
  expect(talks.at(-1)!.turns).toEqual([{ question: FIRST, answer: 'My answer.' }])
})

test('Settings › Taste: notes autosave, Pause names the AI, history has Restore', async () => {
  taste = {
    ...empty, notes: 'Old notes.', revision: 'r1', shared_with: 'claude', sharing: true,
    history: [{ at: '2026-12-10T10:00:00+00:00', text: 'Even older notes.' }],
  }
  location.hash = '#/settings'
  render(<App />)

  const section = await screen.findByRole('region', { name: 'Taste' })
  const share = await within(section).findByRole('switch', { name: 'Share Taste notes with Claude' })
  expect(share).toHaveAttribute('aria-checked', 'true')
  expect(section).toHaveTextContent('Claude gets these notes with each new Worth it?')

  const notes = within(section).getByRole('textbox', { name: 'Taste notes' })
  fireEvent.change(notes, { target: { value: 'New notes.' } })
  fireEvent.blur(notes)
  await waitFor(() => expect(sent).toContainEqual({ method: 'PUT', url: '/api/taste/notes', body: { notes: 'New notes.', share: false } }))

  fireEvent.click(share)
  await waitFor(() => expect(sent).toContainEqual({ method: 'PATCH', url: '/api/taste', body: { share: false } }))
  expect(within(tasteSection()).getByRole('switch', { name: 'Share Taste notes with Claude' })).toHaveAttribute('aria-checked', 'false')
  expect(tasteSection()).toHaveTextContent('Paused')

  fireEvent.click(within(tasteSection()).getByRole('button', { name: /Restore/ }))
  await waitFor(() => expect(within(tasteSection()).getByRole('textbox', { name: 'Taste notes' })).toHaveValue('Even older notes.'))
})

test('Settings › Taste: after switching the Default AI, sharing is paused until the user agrees for the new AI', async () => {
  taste = { ...empty, notes: 'Notes.', revision: 'r1', ai: 'codex', shared_with: 'claude', sharing: false }
  location.hash = '#/settings'
  render(<App />)

  const share = await within(await screen.findByRole('region', { name: 'Taste' })).findByRole('switch', {
    name: 'Share Taste notes with Codex',
  })
  expect(share).toHaveAttribute('aria-checked', 'false')
  expect(tasteSection()).toHaveTextContent('Paused because the Default AI is now Codex')
  fireEvent.click(share)
  await waitFor(() => expect(sent).toContainEqual({ method: 'PATCH', url: '/api/taste', body: { share: true, ai: 'codex' } }))
})

test('Settings › Taste: Erase taste data asks once, then deletes everything', async () => {
  taste = { ...empty, notes: 'Notes.', revision: 'r1', shared_with: 'claude', sharing: true }
  location.hash = '#/settings'
  render(<App />)
  const section = await screen.findByRole('region', { name: 'Taste' })

  fireEvent.click(within(section).getByRole('button', { name: 'Erase taste data…' }))
  expect(sent.some((s) => s.method === 'DELETE')).toBe(false)
  fireEvent.click(within(section).getByRole('button', { name: 'Erase' }))

  await waitFor(() => expect(sent).toContainEqual({ method: 'DELETE', url: '/api/taste' }))
  await waitFor(() => expect(within(tasteSection()).getByRole('textbox', { name: 'Taste notes' })).toHaveValue(''))
})

test('Settings › Taste: Talk to Claude again, and a link to review an own prompt that still has the old line', async () => {
  taste = { ...empty, notes: 'Notes.', revision: 'r1', old_prompt: true }
  location.hash = '#/settings'
  render(<App />)
  const section = await screen.findByRole('region', { name: 'Taste' })

  expect(within(section).getByText(/still says most videos don’t need a full watch/)).toBeInTheDocument()
  fireEvent.click(within(section).getByRole('button', { name: 'Talk to Claude again' }))
  expect(location.hash).toBe('#/settings/talk')
  expect(await screen.findByText(FIRST)).toBeInTheDocument()
})

test('Settings › Taste: switching the Default AI on the same page shows the notes paused for the new AI at once', async () => {
  defaultAi = 'claude'
  taste = { ...empty, notes: 'Notes.', revision: 'r1', shared_with: 'claude', sharing: true }
  location.hash = '#/settings'
  render(<App />)
  await within(await screen.findByRole('region', { name: 'Taste' })).findByRole('switch', { name: 'Share Taste notes with Claude' })

  fireEvent.change(screen.getByRole('combobox', { name: 'Default AI' }), { target: { value: 'codex' } })

  const share = await within(tasteSection()).findByRole('switch', { name: 'Share Taste notes with Codex' })
  expect(share).toHaveAttribute('aria-checked', 'false')
})

test('Settings › Taste: Taste loads again once a Default AI switch has landed, so the switch never names the old AI', async () => {
  // Seen in UAT: Taste reloaded before the switch reached the server, kept saying Claude, and sharing went to Codex.
  defaultAi = 'claude'
  taste = { ...empty, notes: 'Notes.', revision: 'r1' }
  let land!: () => void
  settingsGate = new Promise((resolve) => (land = resolve))
  location.hash = '#/settings'
  render(<App />)
  await within(await screen.findByRole('region', { name: 'Taste' })).findByRole('switch', { name: 'Share Taste notes with Claude' })

  fireEvent.change(screen.getByRole('combobox', { name: 'Default AI' }), { target: { value: 'codex' } })
  await act(async () => {}) // the server still has Claude
  land()

  const share = await within(tasteSection()).findByRole('switch', { name: 'Share Taste notes with Codex' })
  fireEvent.click(share)
  await waitFor(() => expect(sent).toContainEqual({ method: 'PATCH', url: '/api/taste', body: { share: true, ai: 'codex' } }))
  await waitFor(() => expect(within(tasteSection()).getByRole('switch', { name: 'Share Taste notes with Codex' })).toHaveAttribute('aria-checked', 'true'))
})

test('Settings › Taste: when the Default AI changed elsewhere, turning sharing on shares nothing and Taste shows the new AI', async () => {
  taste = { ...empty, notes: 'Notes.', revision: 'r1' }
  location.hash = '#/settings'
  render(<App />)
  const share = await within(await screen.findByRole('region', { name: 'Taste' })).findByRole('switch', {
    name: 'Share Taste notes with Claude',
  })
  taste = { ...taste, ai: 'codex' } // switched in another window

  fireEvent.click(share)

  await waitFor(() => expect(sent).toContainEqual({ method: 'PATCH', url: '/api/taste', body: { share: true, ai: 'claude' } }))
  const now = await within(tasteSection()).findByRole('switch', { name: 'Share Taste notes with Codex' })
  expect(now).toHaveAttribute('aria-checked', 'false')
  expect(taste.shared_with).toBeNull()
})

test('the chat: when the AI fails, the user can write the notes themselves instead', async () => {
  location.hash = '#/talk'
  render(<App />)
  await screen.findByText(FIRST)
  replies = [{ status: 502, detail: 'Claude’s reply didn’t make sense. Try again.' }]

  await answer('My answer.')
  fireEvent.click(within(await screen.findByRole('alert')).getByRole('button', { name: 'Write them myself' }))

  expect(await screen.findByRole('textbox', { name: 'Draft taste notes' })).toHaveValue('')
})

test('the chat: each turn names the AI on screen; after a switch elsewhere nothing is sent and the chat names the new AI', async () => {
  location.hash = '#/talk'
  render(<App />)
  await screen.findByText(FIRST)
  await screen.findByText(/Claude sees your replies/)
  taste = { ...taste, ai: 'codex' } // switched in another window
  replies = [{ question: 'Q2?' }]

  await answer('My answer.')

  expect(await screen.findByRole('alert')).toHaveTextContent('The Default AI is now Codex')
  expect(talks.at(-1)!.ai).toBe('claude')
  expect(replies).toHaveLength(1) // refused: no AI answered
  expect(await screen.findByText(/Codex sees your replies/)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
  expect(await screen.findByText('Q2?')).toBeInTheDocument()
  expect(talks.at(-1)).toMatchObject({ ai: 'codex', turns: [{ question: FIRST, answer: 'My answer.' }] })
})

const shared: Taste = { ...empty, notes: 'Notes.', revision: 'r1', shared_with: 'claude', sharing: true }
const live = (now: Partial<Recheck>) => act(async () => FakeSource.emit('recheck', (recheck = { ...recheck, ...now })))

test('Settings › Taste: Re-check all stamps shows only with notes shared with the Default AI', async () => {
  taste = { ...empty, notes: 'Notes.', revision: 'r1' } // not shared
  location.hash = '#/settings'
  render(<App />)
  const section = await screen.findByRole('region', { name: 'Taste' })
  await within(section).findByRole('switch', { name: 'Share Taste notes with Claude' })
  expect(within(section).queryByRole('button', { name: 'Re-check all stamps with my taste' })).not.toBeInTheDocument()

  fireEvent.click(within(section).getByRole('switch', { name: 'Share Taste notes with Claude' }))

  expect(await within(tasteSection()).findByRole('button', { name: 'Re-check all stamps with my taste' })).toBeInTheDocument()
})

test('Settings › Taste: Re-check asks once in the page, naming the AI and how many Videos, then starts', async () => {
  taste = shared
  const dialog = vi.fn()
  vi.stubGlobal('confirm', dialog)
  location.hash = '#/settings'
  render(<App />)
  const section = await screen.findByRole('region', { name: 'Taste' })

  fireEvent.click(await within(section).findByRole('button', { name: 'Re-check all stamps with my taste' }))

  expect(await within(section).findByText(
    'Re-check 42 Videos with Claude? This redoes only Worth it?, about a minute each, and uses some of your Claude usage.',
  )).toBeInTheDocument()
  expect(sent.some((s) => s.url === '/api/taste/recheck')).toBe(false)
  fireEvent.click(within(section).getByRole('button', { name: 'Re-check' }))
  await waitFor(() => expect(sent).toContainEqual({ method: 'POST', url: '/api/taste/recheck', body: { ai: 'claude', retry: false } }))
  expect(await within(section).findByText('Re-checking 1 of 42…')).toBeInTheDocument()
  expect(dialog).not.toHaveBeenCalled()
})

test('Settings › Taste: Re-check with every stamp up to date says so instead of asking', async () => {
  taste = shared
  recheck = { ...recheck, stale: 0 }
  location.hash = '#/settings'
  render(<App />)
  const section = await screen.findByRole('region', { name: 'Taste' })

  fireEvent.click(await within(section).findByRole('button', { name: 'Re-check all stamps with my taste' }))

  expect(await within(section).findByText(/Every stamp already uses your current notes/)).toBeInTheDocument()
  expect(within(section).queryByRole('button', { name: 'Re-check' })).not.toBeInTheDocument()
})

test('Settings › Taste: a run shows its progress live with Stop, then counts what couldn’t be re-checked, for Retry', async () => {
  taste = shared
  recheck = { ...recheck, state: 'running', ai: 'claude', total: 42, done: 2, checked: 2 }
  location.hash = '#/settings'
  render(<App />)
  const section = await screen.findByRole('region', { name: 'Taste' })
  expect(await within(section).findByText('Re-checking 3 of 42…')).toBeInTheDocument()

  await live({ done: 3, checked: 3 })
  expect(within(section).getByText('Re-checking 4 of 42…')).toBeInTheDocument()
  fireEvent.click(within(section).getByRole('button', { name: 'Stop' }))
  await waitFor(() => expect(sent).toContainEqual({ method: 'POST', url: '/api/taste/recheck/stop' }))
  expect(await within(section).findByText(/Stopping after this Video/)).toBeInTheDocument()

  await live({ state: 'stopped', done: 4, checked: 2, failed: ['a', 'b'], stale: 40 })
  expect(within(section).getByText(/Stopped\. Re-checked 2 of 42\./)).toBeInTheDocument()
  expect(within(section).getByText(/2 couldn’t be re-checked\./)).toBeInTheDocument()
  fireEvent.click(within(section).getByRole('button', { name: 'Retry them' }))
  await waitFor(() => expect(sent).toContainEqual({ method: 'POST', url: '/api/taste/recheck', body: { ai: 'claude', retry: true } }))
})

test('Settings › Taste: a run stopped by a Default AI switch says why', async () => {
  taste = { ...shared, ai: 'codex', sharing: false }
  recheck = { ...recheck, state: 'stopped', ai: 'claude', total: 42, done: 3, checked: 3, why: 'switched' }
  location.hash = '#/settings'
  render(<App />)
  const section = await screen.findByRole('region', { name: 'Taste' })

  expect(await within(section).findByText(/Stopped because the Default AI is now Codex\. Re-checked 3 of 42\./)).toBeInTheDocument()
  expect(within(section).queryByRole('button', { name: 'Re-check all stamps with my taste' })).not.toBeInTheDocument()
})

// ── Review replies and one suggested edit (ticket 51) ──

const reply = (video: string, title: string, answer: 'all' | 'parts' | 'tldr', why: string | null, days: number) =>
  ({ video, title, answer, why, at: `2026-12-${16 - days}T10:00:00+00:00`, days })
const REPLIES = [
  reply('v1', 'DHH · The future of programming', 'parts', null, 0),
  reply('v2', 'Building OpenClaw', 'all', 'I liked the long debugging story.', 4),
  reply('v3', 'Fixing a slow app', 'parts', 'Show me how they debugged it.', 12),
]
const SUGGESTED: Suggestion = {
  kind: 'add', old: null, new: 'Give me the debugging steps even if they take a while.',
  why: 'You mentioned debugging in two of your last three replies.', from: ['v2', 'v3'],
  titles: ['Building OpenClaw', 'Fixing a slow app'], at: '2026-12-16T10:00:00+00:00',
}
const withReplies = (): Taste => ({
  ...empty, notes: 'I build AI tools.', revision: 'r1', shared_with: 'claude', sharing: true,
  answers: REPLIES.map((a) => ({ video: a.video, title: a.title, answer: a.answer, why: a.why, at: a.at })), review: REPLIES, offer_review: true,
})

test('Settings › Taste: Review shows exactly what is sent; a removed reply is not sent; the edit applies only on Use change', async () => {
  taste = withReplies()
  suggestion = SUGGESTED
  location.hash = '#/settings'
  render(<App />)
  const section = await screen.findByRole('region', { name: 'Taste' })

  fireEvent.click(await within(section).findByRole('button', { name: 'Review 3 replies' }))
  const review = within(section).getByRole('group', { name: 'Review replies' })
  expect(review).toHaveTextContent('DHH · The future of programming · Just parts')
  expect(review).toHaveTextContent('Building OpenClaw · All of it')
  expect(review).toHaveTextContent('“I liked the long debugging story.”')
  expect(review).toHaveTextContent('4 days ago')
  expect(review).toHaveTextContent('Claude will see these replies and your notes to suggest an edit. Never a Transcript.')

  fireEvent.click(within(review).getByRole('button', { name: 'Remove DHH · The future of programming' }))
  fireEvent.click(within(review).getByRole('button', { name: 'Ask Claude' }))
  await waitFor(() => expect(sent).toContainEqual({ method: 'POST', url: '/api/taste/review', body: { ai: 'claude', videos: ['v2', 'v3'] } }))

  const change = await within(tasteSection()).findByRole('group', { name: 'Suggested change' })
  expect(change).toHaveTextContent('+ Give me the debugging steps even if they take a while.')
  expect(change).toHaveTextContent('You mentioned debugging in two of your last three replies.')
  expect(change).toHaveTextContent('From: Building OpenClaw, Fixing a slow app')
  expect(within(tasteSection()).getByRole('textbox', { name: 'Taste notes' })).toHaveValue('I build AI tools.') // not yet

  fireEvent.click(within(change).getByRole('button', { name: 'Use change' }))
  await waitFor(() => expect(sent).toContainEqual({ method: 'POST', url: '/api/taste/suggestion', body: { use: true } }))
  await waitFor(() => expect(within(tasteSection()).getByRole('textbox', { name: 'Taste notes' })).toHaveValue(
    'I build AI tools.\n\nGive me the debugging steps even if they take a while.'))
  expect(within(tasteSection()).getByText(/Before a suggested change/)).toBeInTheDocument() // in the history, with Restore
})

test('Settings › Taste: Dismiss leaves the notes alone', async () => {
  taste = { ...withReplies(), suggestion: SUGGESTED }
  location.hash = '#/settings'
  render(<App />)
  const change = await within(await screen.findByRole('region', { name: 'Taste' })).findByRole('group', { name: 'Suggested change' })

  fireEvent.click(within(change).getByRole('button', { name: 'Dismiss' }))

  await waitFor(() => expect(sent).toContainEqual({ method: 'POST', url: '/api/taste/suggestion', body: { use: false } }))
  expect(await within(tasteSection()).findByText('Suggestion dismissed. Your notes stayed the same.')).toBeInTheDocument()
  expect(within(tasteSection()).getByRole('textbox', { name: 'Taste notes' })).toHaveValue('I build AI tools.')
})

test('Settings › Taste: Nothing to change is a fine result', async () => {
  taste = withReplies()
  location.hash = '#/settings/review' // from the Hub's Review 3 replies
  render(<App />)
  const review = await within(await screen.findByRole('region', { name: 'Taste' })).findByRole('group', { name: 'Review replies' })

  fireEvent.click(within(review).getByRole('button', { name: 'Ask Claude' }))

  expect(await within(tasteSection()).findByText('Nothing to change. Your notes already fit these replies.')).toBeInTheDocument()
})

test('Settings › Taste: while paused, Review can’t send and says why', async () => {
  taste = { ...withReplies(), sharing: false, shared_with: null }
  location.hash = '#/settings'
  render(<App />)
  const section = await screen.findByRole('region', { name: 'Taste' })

  fireEvent.click(await within(section).findByRole('button', { name: 'Review 3 replies' }))

  const review = within(section).getByRole('group', { name: 'Review replies' })
  expect(within(review).getByRole('button', { name: 'Ask Claude' })).toBeDisabled()
  expect(review).toHaveTextContent('Turn on Personalize Worth it? to share your notes with Claude first.')
})
