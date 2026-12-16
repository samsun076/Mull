import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import type { Episode, Summary, Taste } from '../lib/api'
import { FakePlayer, FakeSource, FakeYT } from '../test-fakes'

/** Stands in for the server (the network edge). */
const ready: Episode = {
  id: 'SyHM5hNPAEo',
  title: 'AIs might overthrow the government within a year',
  show: 'Dwarkesh Patel',
  duration: 5926,
  status: 'ready',
  step: null,
  progress: null,
  note: null,
  steps_done: ['audio', 'transcript', 'speakers', 'names', 'summary'],
  error: null,
  waiting_for_ai: null,
  can_cancel: false,
  warning: null,
}
const youtube = {
  url: 'https://www.youtube.com/watch?v=SyHM5hNPAEo',
  upload_date: '2026-12-04',
  description: 'Paul Christiano on how an AI takeover could happen.',
  chapters: [{ start: 0, title: 'YouTube intro chapter' }],
}
const written: Summary = {
  written: '2026-12-04T10:00:00+00:00',
  ai: 'claude',
  theme: 'The likeliest way AI goes wrong is a slow handover.',
  key_points: [
    { text: 'A takeover would look boring at first.', time: 1120, speaker_id: 'S2', speaker: 'Paul', quote: 'It looks boring.' },
  ],
  topics: [
    { start: 0, end: 221, title: 'Intro', gist: 'How it starts.' },
    { start: 221, end: 5926, title: 'An economy run by AIs', gist: 'One step at a time.' },
  ],
  guests: [{ speaker_id: 'S2', name: 'Paul Christiano', bio: 'AI safety researcher.' }],
  mentioned: Array.from({ length: 12 }, (_, i) => ({
    name: `Thing ${i + 1}`,
    kind: 'Book',
    note: null,
    url: i === 0 ? 'https://alignment.org' : null,
    time: i === 1 ? 524 : null,
    own_work: i === 0,
  })),
  quotes: [{ text: 'We hand them the keys.', time: 1142, speaker_id: 'S2', speaker: 'Paul' }],
  starters: ['Why would a takeover look boring?', 'What would change his odds?', 'What should labs do first?'],
  ad_breaks: [],
  worth_it: {
    tldr: ['AI takes over by a slow handover.', 'No rule gets broken.'],
    for: 'People who wonder how AI could go wrong',
    parts: [{ start: 750, end: 1500, why: 'The boring takeover, step by step' }],
    verdict: 'best_part',
    reason: 'The middle has the whole argument.',
    if: null,
    fit: 'unknown',
    taste: null,
    for_you: false,
  },
}
const older = { version: '2026-12-03-09-00-00', written: '2026-12-03T09:00:00+00:00', ai: 'claude', theme: 'An older take.' }
let episode: Episode
let summary: Summary | null
let early: Summary['worth_it'] // Worth it?, written before the rest of the first Summary
let asked: string[]
let taste: Taste
let bodies: { url: string; method: string; body: unknown }[] // what the web app sent to Taste's answers
let restore: { at: string; text: string } | null // an Undo's offer: the notes from before a change it fed
const noTaste: Taste = { notes: '', revision: null, ai: 'claude', shared_with: null, sharing: false, history: [], old_prompt: false, answers: [], review: [], offer_review: false, suggestion: null }
const sharing: Taste = { ...noTaste, notes: 'I build AI tools.', revision: 'rev-2', shared_with: 'claude', sharing: true }

beforeEach(() => {
  episode = ready
  summary = written
  early = null
  asked = []
  taste = noTaste
  bodies = []
  restore = null
  FakePlayer.made = []
  vi.stubGlobal('YT', FakeYT)
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    asked.push(`${init?.method ?? 'GET'} ${url}`)
    const reply = (body: unknown) =>
      new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })
    if (url === '/api/problems') return reply({ problems: [] })
    if (url === '/api/taste') return reply(taste)
    if (url === `/api/taste/answers/${episode.id}` || url === '/api/taste/restore') {
      const body = init?.body ? JSON.parse(String(init.body)) : undefined
      bodies.push({ url, method: init?.method ?? 'GET', body })
      if (url === '/api/taste/restore') return reply((taste = { ...taste, notes: restore!.text }))
      if (init?.method === 'DELETE') return reply({ ...(taste = { ...taste, answers: [] }), restore })
      const answer = { video: episode.id, title: episode.title, answer: body.answer, why: body.why, at: '2026-12-16T10:00:00+00:00' }
      return reply((taste = { ...taste, answers: [answer] }))
    }
    if (url === `/api/episodes/${episode.id}`) return reply({ episode, youtube })
    if (url === `/api/episodes/${episode.id}/summary`) return reply({ summary, worth_it: early, older: summary ? [older] : [] })
    if (url === `/api/episodes/${episode.id}/summary/rewrite`) {
      episode = { ...episode, status: 'in_line', step: 'summary', steps_done: episode.steps_done.slice(0, -1) }
      return reply({ episode })
    }
    if (url === `/api/episodes/${episode.id}/summary/switch`) {
      const picked = { ...written, theme: older.theme, written: older.written }
      return reply({ summary: picked, older: [{ ...older, theme: written.theme, written: written.written, version: 'now' }] })
    }
    if (url === `/api/episodes/${episode.id}/transcript`) return reply({ done: true, speakers: [], lines: [] })
    if (url === '/api/claude/sign-in' || url === '/api/codex/sign-in') return reply({ signed_in: false })
    return new Response('{}', { status: 404 })
  })
  location.hash = `#/episode/${ready.id}`
})

afterEach(() => vi.unstubAllGlobals())

const part = (name: string) => screen.getByRole('region', { name })

test('the Summary tab shows the 7 parts, and its ▶ links play the moment', async () => {
  render(<App />)

  expect(await screen.findByText('The likeliest way AI goes wrong is a slow handover.')).toBeInTheDocument()
  fireEvent.click(within(part('Key points')).getByRole('button', { name: 'Play from 18:40' }))
  expect(FakePlayer.made.at(-1)!.seeks).toEqual([1120])
  const topics = within(part('Topic timeline')).getAllByRole('listitem')
  expect(topics[1]).toHaveTextContent('An economy run by AIs')
  expect(within(topics[1]).getByRole('button', { name: 'Play from 3:41' })).toBeInTheDocument()
  expect(within(topics[1]).getByRole('button', { name: 'Ask about this' })).toBeInTheDocument()
  expect(part('Guest')).toHaveTextContent('Paul ChristianoAI safety researcher.')
  expect(within(part('Mentioned')).getByRole('link', { name: 'Thing 1' })).toHaveAttribute('href', 'https://alignment.org')
  expect(part('Best quotes')).toHaveTextContent('We hand them the keys.')
  expect(within(part('Best quotes')).getByRole('button', { name: 'Play from 19:02' })).toBeInTheDocument()
  expect(screen.queryByText('YouTube intro chapter')).not.toBeInTheDocument() // chapters only until the Summary exists
})

test('Worth it? comes first: the verdict and why, the TL;DR, who it is for, and the Best part with ▶', async () => {
  render(<App />)

  const worth = await screen.findByRole('region', { name: 'Worth it?' })
  expect(worth.compareDocumentPosition(part('Theme')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(within(worth).getByText('Watch the best part')).toBeInTheDocument()
  expect(worth).toHaveTextContent('The middle has the whole argument.')
  expect(within(within(worth).getByRole('list', { name: 'TL;DR' })).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
    'AI takes over by a slow handover.',
    'No rule gets broken.',
  ])
  expect(worth).toHaveTextContent("Who it's forPeople who wonder how AI could go wrong")
  expect(worth).toHaveTextContent('12:30–25:00')
  expect(worth).toHaveTextContent('The boring takeover, step by step')
  fireEvent.click(within(worth).getByRole('button', { name: 'Play from 12:30' }))
  expect(FakePlayer.made.at(-1)!.seeks).toEqual([750])
})

test('Worth it? lists each part with its ▶ time, its reason and the total, and says when it would be worth more', async () => {
  summary = {
    ...written,
    worth_it: {
      ...written.worth_it!,
      parts: [
        { start: 914, end: 1246, why: 'Where the Basecamp build went wrong' },
        { start: 5556, end: 6037, why: 'A setup for 16 parallel tasks' },
      ],
      if: 'Worth it in full if you’re also curious about his views on work and politics.',
    },
  }
  render(<App />)

  const worth = await screen.findByRole('region', { name: 'Worth it?' })
  expect(worth).toHaveTextContent('2 parts · 14 min')
  expect(worth).toHaveTextContent('Where the Basecamp build went wrong')
  expect(worth).toHaveTextContent('Worth it in full if you’re also curious about his views on work and politics.')
  fireEvent.click(within(worth).getByRole('button', { name: 'Play from 1:32:36' }))
  expect(FakePlayer.made.at(-1)!.seeks).toEqual([5556])
  expect(within(worth).queryByRole('link', { name: 'For you' })).not.toBeInTheDocument()
})

test('a verdict shaped by Taste notes says For you, which opens Settings', async () => {
  taste = { ...sharing, revision: 'rev-1' }
  summary = { ...written, worth_it: { ...written.worth_it!, fit: 'matched', taste: 'rev-1', for_you: true } }
  render(<App />)

  const worth = await screen.findByRole('region', { name: 'Worth it?' })
  fireEvent.click(within(worth).getByRole('link', { name: 'For you' }))
  expect(location.hash).toBe('#/settings')
})

test('once Taste notes are shared, a verdict written without them, or with older notes, offers Rewrite with current notes', async () => {
  taste = sharing
  for (const [written_with, says] of [
    [null, 'Judged without your Taste notes.'],
    ['rev-1', 'Your Taste notes changed since this verdict.'],
  ] as const) {
    summary = { ...written, worth_it: { ...written.worth_it!, taste: written_with } }
    const { unmount } = render(<App />)
    const worth = await screen.findByRole('region', { name: 'Worth it?' })
    expect(await within(worth).findByRole('button', { name: 'Rewrite with current notes' })).toBeInTheDocument()
    expect(worth).toHaveTextContent(says)
    unmount()
  }

  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: 'Rewrite with current notes' }))
  await vi.waitFor(() => expect(asked).toContain(`POST /api/episodes/${ready.id}/summary/rewrite`))
  // The old verdict stays on show until the new one is saved.
  expect(screen.getByRole('region', { name: 'Worth it?' })).toHaveTextContent('Watch the best part')
})

test('no Rewrite with current notes while the notes are paused, or for a verdict written with these notes', async () => {
  for (const [now, written_with] of [[{ ...sharing, sharing: false, shared_with: null }, null], [sharing, 'rev-2']] as const) {
    taste = now
    summary = { ...written, worth_it: { ...written.worth_it!, taste: written_with } }
    const { unmount } = render(<App />)
    await screen.findByRole('region', { name: 'Worth it?' })
    await act(async () => {})
    expect(screen.queryByRole('button', { name: 'Rewrite with current notes' })).not.toBeInTheDocument()
    unmount()
  }
})

test('Worth it? with no parts leaves that line out', async () => {
  summary = { ...written, worth_it: { ...written.worth_it!, parts: [], verdict: 'tldr' } }
  render(<App />)

  const worth = await screen.findByRole('region', { name: 'Worth it?' })
  expect(within(worth).getByText('TL;DR is enough')).toBeInTheDocument()
  expect(worth).not.toHaveTextContent('Best part')
})

test('an old Summary without Worth it? offers "Rewrite to get Worth it?", which rewrites it', async () => {
  summary = { ...written, worth_it: undefined }
  render(<App />)
  await screen.findByText('The likeliest way AI goes wrong is a slow handover.')
  expect(screen.queryByRole('region', { name: 'Worth it?' })).not.toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: 'Rewrite to get Worth it?' }))

  expect(await screen.findByRole('button', { name: 'Rewriting…' })).toBeDisabled()
  expect(asked).toContain(`POST /api/episodes/${ready.id}/summary/rewrite`)
})

test('Mentioned shows the top 8, then Show more and Show less', async () => {
  render(<App />)
  const mentioned = await screen.findByRole('region', { name: 'Mentioned' })

  expect(within(mentioned).getAllByRole('listitem')).toHaveLength(8)
  fireEvent.click(within(mentioned).getByRole('button', { name: 'Show more' }))
  expect(within(mentioned).getAllByRole('listitem')).toHaveLength(12)
  fireEvent.click(within(mentioned).getByRole('button', { name: 'Show less' }))
  expect(within(mentioned).getAllByRole('listitem')).toHaveLength(8)
})

test('the Guest part is hidden when there is no guest', async () => {
  summary = { ...written, guests: [] }
  render(<App />)

  await screen.findByRole('region', { name: 'Key points' })
  expect(screen.queryByRole('region', { name: 'Guest' })).not.toBeInTheDocument()
})

test('a short video\'s Summary hides the parts it has none of: Topic timeline, Guest, Mentioned, Best quotes', async () => {
  summary = { ...written, topics: [], guests: [], mentioned: [], quotes: [] }
  render(<App />)

  await screen.findByRole('region', { name: 'Key points' })
  for (const name of ['Topic timeline', 'Guest', 'Mentioned', 'Best quotes']) {
    expect(screen.queryByRole('region', { name })).not.toBeInTheDocument()
  }
})

test('signed out, the Summary waits with Sign in and Open Settings; YouTube chapters show meanwhile', async () => {
  summary = null
  episode = {
    ...ready,
    status: 'waiting_ai',
    step: 'summary',
    steps_done: ['audio', 'transcript', 'speakers', 'names'],
    waiting_for_ai: { reason: 'signed_out', details: 'Not logged in', resets_at: null, since: 0 },
  }
  render(<App />)

  const box = await screen.findByRole('status', { name: 'Your Summary is waiting for Claude.' })
  expect(box).toHaveTextContent('Claude is signed out.')
  expect(within(box).getByRole('button', { name: 'Open Settings' })).toBeInTheDocument()
  fireEvent.click(within(box).getByRole('button', { name: 'Sign in' }))
  expect(asked).toContain('POST /api/claude/sign-in')
  expect(screen.getByText('YouTube intro chapter')).toBeInTheDocument()
})

test('waiting for a signed-out Codex, the Summary says so and Sign in goes to Codex', async () => {
  summary = null
  episode = {
    ...ready,
    status: 'waiting_ai',
    step: 'summary',
    steps_done: ['audio', 'transcript', 'speakers', 'names'],
    waiting_for_ai: { reason: 'signed_out', details: 'Not signed in', resets_at: null, since: 0, ai: 'codex' },
  }
  render(<App />)

  const box = await screen.findByRole('status', { name: 'Your Summary is waiting for Codex.' })
  expect(box).toHaveTextContent('Codex is signed out.')
  fireEvent.click(within(box).getByRole('button', { name: 'Sign in' }))
  expect(asked).toContain('POST /api/codex/sign-in')
})

test('at its usage limit, the Summary says when it will continue', async () => {
  summary = null
  const fourPm = new Date().setHours(16, 0, 0, 0) / 1000 // today
  episode = {
    ...ready,
    status: 'waiting_ai',
    step: 'summary',
    waiting_for_ai: { reason: 'usage_limit', details: '', resets_at: fourPm, since: 0 },
  }
  render(<App />)

  expect(
    await screen.findByRole('status', { name: "Claude's limit resets at 4 pm. Your Summary will continue then." }),
  ).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Sign in' })).not.toBeInTheDocument()
})

test('Rewrite writes the Summary again; the current one stays on show until the new one is written', async () => {
  render(<App />)
  await screen.findByText('The likeliest way AI goes wrong is a slow handover.')

  fireEvent.click(screen.getByRole('button', { name: 'Rewrite' }))

  expect(await screen.findByRole('button', { name: 'Rewriting…' })).toBeDisabled()
  expect(asked).toContain(`POST /api/episodes/${ready.id}/summary/rewrite`)
  expect(screen.getByText('The likeliest way AI goes wrong is a slow handover.')).toBeInTheDocument()

  summary = { ...written, theme: 'A new take.' }
  await act(async () => FakeSource.emit('episode', ready))
  expect(await screen.findByText('A new take.')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Rewrite' })).toBeEnabled()
})

test('Older versions lists the other versions; picking one makes it the current Summary', async () => {
  render(<App />)
  await screen.findByText('The likeliest way AI goes wrong is a slow handover.')

  fireEvent.click(screen.getByRole('button', { name: 'Older versions · 1' }))
  fireEvent.click(within(screen.getByRole('menu')).getByRole('menuitem', { name: /An older take\./ }))

  expect(await screen.findByText('An older take.', { selector: 'p' })).toBeInTheDocument()
  expect(asked).toContain(`POST /api/episodes/${ready.id}/summary/switch`)
  expect(screen.queryByRole('menu')).not.toBeInTheDocument()
})

test('a Rewrite that didn\'t come out right says so with Retry, over the Summary that is still there', async () => {
  episode = {
    ...ready,
    status: 'failed',
    step: 'summary',
    steps_done: ready.steps_done.slice(0, -1),
    error: { message: "The Summary didn't come out right.", advice: 'Press Retry to write it again.', details: '' },
  }
  render(<App />)

  expect(await screen.findByText('The likeliest way AI goes wrong is a slow handover.')).toBeInTheDocument()
  expect(screen.getByText("The Summary didn't come out right.")).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument()
})

test('a Rewrite that failed or waits for an AI leaves Older versions working; waiting, it says Rewriting…', async () => {
  episode = {
    ...ready,
    status: 'waiting_ai',
    step: 'summary',
    steps_done: ready.steps_done.slice(0, -1),
    waiting_for_ai: { reason: 'signed_out', details: '', resets_at: null, since: 0 },
  }
  render(<App />)

  expect(await screen.findByRole('button', { name: 'Rewriting…' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Older versions · 1' })).toBeEnabled()
})

test('Worth it? comes first: it shows at the top while the rest of the Summary is written, then all 7 parts', async () => {
  summary = null
  early = written.worth_it
  episode = {
    ...ready,
    status: 'working',
    step: 'summary',
    progress: null,
    note: 'Writing the rest of the Summary',
    steps_done: ['audio', 'transcript', 'speakers', 'names'],
    worth_it: { verdict: 'best_part', tldr: written.worth_it!.tldr },
  }
  render(<App />)

  const worth = await screen.findByRole('region', { name: 'Worth it?' })
  expect(within(worth).getByText('Watch the best part')).toBeInTheDocument()
  const rest = screen.getByText('Writing the rest of the Summary…')
  expect(worth.compareDocumentPosition(rest) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(screen.queryByRole('region', { name: 'Theme' })).not.toBeInTheDocument()
  expect(screen.queryByRole('list', { name: 'Steps' })).not.toBeInTheDocument()

  summary = written
  early = null
  episode = ready
  await act(async () => FakeSource.emit('episode', ready))
  expect(await screen.findByRole('region', { name: 'Theme' })).toBeInTheDocument()
  expect(screen.getByRole('region', { name: 'Worth it?' })).toBeInTheDocument()
  expect(screen.queryByText('Writing the rest of the Summary…')).not.toBeInTheDocument()
})

test('the Summary tab fetches Worth it? as soon as the card says it is written', async () => {
  summary = null
  episode = { ...ready, status: 'working', step: 'summary', progress: 0, steps_done: ['audio', 'transcript', 'speakers', 'names'] }
  render(<App />)
  await screen.findByRole('list', { name: 'Steps' })
  expect(screen.queryByRole('region', { name: 'Worth it?' })).not.toBeInTheDocument()

  early = written.worth_it
  episode = { ...episode, progress: null, note: 'Writing the rest of the Summary', worth_it: { verdict: 'best_part', tldr: [] } }
  await act(async () => FakeSource.emit('episode', episode))

  expect(await screen.findByRole('region', { name: 'Worth it?' })).toBeInTheDocument()
})

// ── How much was worth it? (ticket 51) ──

test('How much was worth it?: one tap keeps the answer on this Mac, Add why saves a reason, Undo removes it', async () => {
  render(<App />)
  const worth = await screen.findByRole('region', { name: 'Worth it?' })
  expect(await within(worth).findByText('How much was worth it?')).toBeInTheDocument()

  fireEvent.click(within(worth).getByRole('button', { name: 'Just parts' }))
  await vi.waitFor(() => expect(bodies).toContainEqual({
    url: `/api/taste/answers/${ready.id}`, method: 'PUT', body: { answer: 'parts', why: null } }))
  expect(await within(worth).findByText('Saved on this Mac. Your notes haven’t changed.')).toBeInTheDocument()

  fireEvent.click(within(worth).getByRole('button', { name: 'Add why' }))
  const why = within(worth).getByRole('textbox', { name: 'Why?' })
  fireEvent.change(why, { target: { value: 'Only the middle was new to me.' } })
  fireEvent.blur(why)
  await vi.waitFor(() => expect(bodies).toContainEqual({
    url: `/api/taste/answers/${ready.id}`, method: 'PUT', body: { answer: 'parts', why: 'Only the middle was new to me.' } }))

  fireEvent.click(within(worth).getByRole('button', { name: 'Undo' }))
  await vi.waitFor(() => expect(bodies.at(-1)).toEqual({ url: `/api/taste/answers/${ready.id}`, method: 'DELETE', body: undefined }))
  expect(await within(worth).findByRole('button', { name: 'All of it' })).toBeInTheDocument()
})

test('a new tap replaces the answer', async () => {
  render(<App />)
  const worth = await screen.findByRole('region', { name: 'Worth it?' })
  fireEvent.click(await within(worth).findByRole('button', { name: 'TL;DR' }))
  await within(worth).findByText('Saved on this Mac. Your notes haven’t changed.')

  fireEvent.click(within(worth).getByRole('button', { name: 'Change answer' }))
  fireEvent.click(within(worth).getByRole('button', { name: 'All of it' }))

  await vi.waitFor(() => expect(bodies.at(-1)!.body).toEqual({ answer: 'all', why: null }))
})

test('after 3 answers from different Videos, Review 3 replies opens the review in Settings › Taste', async () => {
  const three = ['a', 'b', 'c'].map((video) => ({ video, title: video, answer: 'parts' as const, why: null, at: '2026-12-16T10:00:00+00:00', days: 0 }))
  taste = { ...sharing, answers: [{ ...three[0], video: ready.id }], review: three, offer_review: true }
  render(<App />)
  const worth = await screen.findByRole('region', { name: 'Worth it?' })

  fireEvent.click(await within(worth).findByRole('link', { name: 'Review 3 replies' }))

  expect(location.hash).toBe('#/settings/review')
})

test('Undo of an answer that fed an accepted change offers to restore the notes from before it', async () => {
  taste = { ...sharing, notes: 'I build AI tools.\n\nGive me the debugging steps.',
    answers: [{ video: ready.id, title: ready.title, answer: 'parts', why: null, at: '2026-12-16T10:00:00+00:00' }] }
  restore = { at: '2026-12-16T11:00:00+00:00', text: 'I build AI tools.' }
  render(<App />)
  const worth = await screen.findByRole('region', { name: 'Worth it?' })

  fireEvent.click(await within(worth).findByRole('button', { name: 'Undo' }))

  const offer = await within(worth).findByRole('group', { name: 'Restore your notes?' })
  expect(offer).toHaveTextContent('I build AI tools.')
  fireEvent.click(within(offer).getByRole('button', { name: 'Restore' }))
  await vi.waitFor(() => expect(bodies.at(-1)).toEqual({ url: '/api/taste/restore', method: 'POST', body: { at: restore!.at } }))
  expect(await within(worth).findByText('Your notes from before that change are back.')).toBeInTheDocument()
})
