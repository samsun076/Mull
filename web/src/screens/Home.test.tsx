import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { FakeSource } from '../test-fakes'

/** Stands in for the server's /api/episodes (the network edge). */
type Answer = { status: number; body: unknown }
let library: unknown[]
let answers: Record<string, Answer>
let posted: unknown[]
let gets: Record<string, unknown>

const episode = {
  id: '1bR0gtecoHU',
  title: 'Databricks CEO: AGI Is Already Here',
  show: 'All-In Podcast',
  duration: 3726,
  status: 'in_line',
  step: null,
  progress: null,
  note: null,
  steps_done: [],
  error: null,
  can_cancel: true,
  warning: null,
}

beforeEach(() => {
  library = []
  posted = []
  answers = {}
  gets = {}
  localStorage.clear()
  location.hash = ''
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const reply = (status: number, body: unknown) =>
      new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
    if (init?.method === 'POST') {
      const body = JSON.parse(String(init.body))
      posted.push(body)
      const answer = answers[body.link] ?? { status: 201, body: { episode } }
      if (answer.status === 201) library.unshift((answer.body as { episode: unknown }).episode)
      return reply(answer.status, answer.body)
    }
    if (url === '/api/episodes') return reply(200, { episodes: library })
    if (url in gets) return reply(200, gets[url])
    const one = library.find((e) => url === `/api/episodes/${(e as { id: string }).id}`)
    return one ? reply(200, { episode: one }) : reply(404, {})
  })
})

afterEach(() => vi.unstubAllGlobals())

function pasteInto(target: Element, text: string) {
  fireEvent.paste(target, { clipboardData: { getData: () => text } })
}

test('Home shows the heading over the paste box', () => {
  render(<App />)
  expect(
    screen.getByRole('heading', { name: 'What are we talking about tonight?' }),
  ).toBeInTheDocument()
  expect(screen.getByPlaceholderText('Paste a YouTube link')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Add' })).toBeInTheDocument()
})

test('pasting a link in the box adds it: a toast and a card that is In line', async () => {
  render(<App />)
  pasteInto(screen.getByLabelText('YouTube link'), 'https://www.youtube.com/watch?v=1bR0gtecoHU')

  expect(await screen.findByText('Added.')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Open it' })).toBeInTheDocument()
  const card = await screen.findByRole('region', { name: 'Your first Video' }) // the only one: shown big
  expect(card).toHaveTextContent('Databricks CEO: AGI Is Already Here')
  expect(card).toHaveTextContent('All-In Podcast')
  expect(card).toHaveTextContent('In line')
  expect(posted).toEqual([{ link: 'https://www.youtube.com/watch?v=1bR0gtecoHU', long_ok: false }])
})

test('⌘V anywhere on Home adds the link on the clipboard', async () => {
  render(<App />)
  pasteInto(document.body, 'https://youtu.be/1bR0gtecoHU')
  expect(await screen.findByText('Added.')).toBeInTheDocument()
  expect(posted).toEqual([{ link: 'https://youtu.be/1bR0gtecoHU', long_ok: false }])
})

test('typing a link and pressing Add adds it', async () => {
  render(<App />)
  fireEvent.change(screen.getByLabelText('YouTube link'), { target: { value: 'https://youtu.be/1bR0gtecoHU' } })
  fireEvent.click(screen.getByRole('button', { name: 'Add' }))
  expect(await screen.findByText('Added.')).toBeInTheDocument()
})

test('a refused link shows one red line and no card', async () => {
  answers['https://example.com'] = {
    status: 422,
    body: { refused: "That isn't a YouTube link. Paste a link to one YouTube video." },
  }
  render(<App />)
  pasteInto(document.body, 'https://example.com')
  expect(await screen.findByRole('alert')).toHaveTextContent(
    "That isn't a YouTube link. Paste a link to one YouTube video. Nothing was added.",
  )
  expect(screen.queryByRole('article')).not.toBeInTheDocument()
  expect(screen.queryByText('Added.')).not.toBeInTheDocument()
})

test('a long Video asks first; Add sends it again, Cancel drops it', async () => {
  const long = 'https://youtu.be/longlonglon'
  answers[long] = { status: 409, body: { confirm: 'This is 10 h long and will take a while. Add anyway?' } }
  render(<App />)
  pasteInto(document.body, long)
  expect(await screen.findByText('This is 10 h long and will take a while. Add anyway?')).toBeInTheDocument()

  const ask = screen.getByRole('group', { name: 'Long Video' })
  fireEvent.click(within(ask).getByRole('button', { name: 'Cancel' }))
  expect(screen.queryByText(/Add anyway/)).not.toBeInTheDocument()

  pasteInto(document.body, long)
  await screen.findByText(/Add anyway/)
  answers[long] = { status: 201, body: { episode } }
  const askAgain = screen.getByRole('group', { name: 'Long Video' })
  fireEvent.click(within(askAgain).getByRole('button', { name: 'Add' }))
  expect(await screen.findByText('Added.')).toBeInTheDocument()
  expect(posted.at(-1)).toEqual({ link: long, long_ok: true })
})

test('a not-English Video card carries the warning', async () => {
  const warning = 'Made for English. This Transcript may be rough.'
  library = [{ ...episode, warning }]
  render(<App />)
  expect(await screen.findByRole('region', { name: 'Your first Video' })).toHaveTextContent(warning)
  library = [card('other', 'Acquired'), { ...card('rough', 'All-In'), warning }]
  cleanup()
  render(<App />)
  expect(await screen.findByRole('article', { name: 'Video rough' })).toHaveTextContent(warning)
})

test('the same video again opens its Hub with "Already in your library"', async () => {
  library = [episode]
  answers['https://youtu.be/1bR0gtecoHU'] = { status: 200, body: { episode, already: true } }
  render(<App />)
  pasteInto(document.body, 'https://youtu.be/1bR0gtecoHU')

  expect(await screen.findByText('Already in your library')).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Databricks CEO: AGI Is Already Here' })).toBeInTheDocument()
  expect(screen.queryByPlaceholderText('Paste a YouTube link')).not.toBeInTheDocument()
})

test('Open it on the toast opens the Hub', async () => {
  render(<App />)
  pasteInto(document.body, 'https://youtu.be/1bR0gtecoHU')
  fireEvent.click(await screen.findByRole('button', { name: 'Open it' }))
  await act(async () => {})
  expect(await screen.findByRole('heading', { name: 'Databricks CEO: AGI Is Already Here' })).toBeInTheDocument()
  expect(screen.queryByText('Already in your library')).not.toBeInTheDocument()
})

/** A library from three Shows: each card as the server sends it. */
function card(id: string, show: string, more: Record<string, unknown> = {}) {
  return {
    ...episode,
    id,
    title: `Video ${id}`,
    show,
    status: 'ready',
    can_cancel: false,
    added: '2026-12-01T10:00:00+00:00',
    opened: '2026-12-02T10:00:00+00:00',
    show_url: `https://www.youtube.com/@${show.replace(/ /g, '')}`,
    new: false,
    ...more,
  }
}

test('each Channel gets a shelf of its Videos, ending in More from ‹Channel› on YouTube', async () => {
  library = [
    card('lex1', 'Lex Fridman'),
    card('acq1', 'Acquired'),
    card('lex2', 'Lex Fridman', { status: 'working', step: 'transcript', progress: 46, can_cancel: true }),
    card('dw1', 'Dwarkesh Patel'),
  ]
  render(<App />)

  const lex = await screen.findByRole('region', { name: 'Lex Fridman' })
  expect(within(lex).getAllByRole('article').map((a) => a.getAttribute('aria-label'))).toEqual([
    'Video lex1',
    'Video lex2',
  ])
  expect(within(lex).getByText('2 Videos')).toBeInTheDocument()
  expect(within(lex).getByRole('link', { name: /More from Lex Fridman/ })).toHaveAttribute(
    'href',
    'https://www.youtube.com/@LexFridman',
  )
  expect(screen.getAllByRole('region', { name: /^(Lex Fridman|Acquired|Dwarkesh Patel)$/ })).toHaveLength(3)
  expect(within(screen.getByRole('region', { name: 'Acquired' })).getAllByRole('article')).toHaveLength(1)
})

test('In the works lists what is being made; Ready for you lists what finished and is not opened yet', async () => {
  library = [
    card('work', 'Acquired', { status: 'working', step: 'transcript', progress: 46, can_cancel: true }),
    card('line', 'Acquired', { status: 'in_line', can_cancel: true }),
    card('fail', 'All-In', { status: 'failed', step: 'audio', error: { message: 'YouTube blocked the download.', advice: '', details: '' } }),
    card('wait', 'All-In', { status: 'waiting', step: 'audio', can_cancel: true }),
    card('away', 'Lex Fridman', { opened: null, new: true }),
    card('fresh', 'Lex Fridman', { opened: null }),
    card('seen', 'Lex Fridman'),
  ]
  render(<App />)

  const works = await screen.findByRole('region', { name: 'In the works' })
  const titles = (region: HTMLElement) => within(region).getAllByRole('listitem').map((row) => row.textContent)
  expect(titles(works)).toEqual([
    expect.stringContaining('Making the Transcript · 46%'),
    expect.stringContaining('Waiting for internet…'),
    expect.stringContaining('In line'),
    expect.stringContaining('YouTube blocked the download.'),
  ])
  expect(within(works).getByRole('button', { name: 'Retry' })).toBeInTheDocument()

  const ready = screen.getByRole('region', { name: 'Ready for you' })
  expect(titles(ready)).toEqual([
    expect.stringMatching(/Video away.*Finished while you were away/),
    expect.stringMatching(/Video fresh.*Not opened yet/),
  ])
})

/** A library with one Video per verdict, and one from before Worth it?. */
function verdicts(more: Record<string, unknown> = {}) {
  return [
    card('full', 'Lex Fridman', { worth_it: { verdict: 'full', tldr: ['Every minute counts.'], best_at: null }, ...more }),
    card('best', 'Lex Fridman', {
      worth_it: { verdict: 'best_part', tldr: ['AI takes over slowly.', 'No rule gets broken.'], best_at: 6138 },
      ...more,
    }),
    card('tldr', 'Lex Fridman', { worth_it: { verdict: 'tldr', tldr: ['The TL;DR says it.'], best_at: 754 }, ...more }),
    card('old', 'Lex Fridman', { worth_it: null, ...more }), // a Summary written before Worth it?
  ]
}

test('each card has a verdict stamp on its thumbnail: full watch, the best part with its time, TL;DR, or none', async () => {
  library = verdicts()
  render(<App />)

  const [full, best, tldr, old] = within(await screen.findByRole('region', { name: 'Lex Fridman' })).getAllByRole('article')
  expect(within(full).getByText('Worth the full watch')).toBeInTheDocument()
  expect(within(best).getByRole('button', { name: 'Watch the best part, from 1:42:18' })).toHaveTextContent('1:42:18')
  expect(within(tldr).getByText('TL;DR is enough')).toBeInTheDocument()
  expect(tldr).not.toHaveTextContent('12:34') // its Best part isn't the verdict: no time
  expect(old).not.toHaveTextContent(/TL;DR|best part|full watch/)
})

test('hovering or focusing a stamp shows the TL;DR', async () => {
  library = verdicts()
  render(<App />)

  const [full, best] = within(await screen.findByRole('region', { name: 'Lex Fridman' })).getAllByRole('article')
  const stamp = within(best).getByRole('button', { name: /Watch the best part/ })
  fireEvent.mouseEnter(stamp)
  expect(screen.getByRole('tooltip')).toHaveTextContent('AI takes over slowly.No rule gets broken.')
  fireEvent.mouseLeave(stamp)
  expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()

  fireEvent.focus(within(full).getByText('Worth the full watch').closest('[tabindex]')!)
  expect(screen.getByRole('tooltip')).toHaveTextContent('Every minute counts.')
})

test('a parts stamp shows their total minutes, says it all to screen readers, and opens the first pick', async () => {
  library = [
    card('dhh', 'Lex Fridman', {
      worth_it: {
        verdict: 'best_part', tldr: ['Agents at Basecamp.'], best_at: 914, parts: 3, total: 1407,
        reason: 'You get the failed build and his setup.', if: 'Worth it in full if you’re also curious about politics.',
        for_you: true,
      },
    }),
    card('short', 'Lex Fridman', {
      worth_it: { verdict: 'best_part', tldr: ['Short.'], best_at: 30, parts: 1, total: 45, reason: 'One bit.', if: null },
    }),
  ]
  render(<App />)

  const [dhh, short] = within(await screen.findByRole('region', { name: 'Lex Fridman' })).getAllByRole('article')
  const stamp = within(dhh).getByRole('button', {
    name: 'Watch the best part for you: 3 parts, 23 min in all, from 15:14',
  })
  expect(stamp).toHaveTextContent('23 min')
  expect(within(short).getByRole('button', { name: /1 part, 45 s in all/ })).toHaveTextContent('45 s')
  fireEvent.mouseEnter(stamp)
  expect(screen.getByRole('tooltip')).toHaveTextContent('You get the failed build and his setup.')
  expect(screen.getByRole('tooltip')).toHaveTextContent('Worth it in full if you’re also curious about politics.')
  expect(screen.getByRole('tooltip')).toHaveTextContent('Agents at Basecamp.')
  expect(screen.getByRole('tooltip')).toHaveTextContent('Starts at 15:14')
  fireEvent.click(stamp)
  expect(location.hash).toBe('#/episode/dhh/at/914')
})

test('clicking a best-part stamp opens the Hub playing from that moment; the rest of the card opens the Hub', async () => {
  library = verdicts()
  render(<App />)

  const [, best] = within(await screen.findByRole('region', { name: 'Lex Fridman' })).getAllByRole('article')
  fireEvent.click(within(best).getByRole('button', { name: /Watch the best part/ }))
  expect(location.hash).toBe('#/episode/best/at/6138')

  location.hash = ''
  fireEvent.click(within(best).getByText('Video best'))
  expect(location.hash).toBe('#/episode/best')
})

test('Pick up and Ready for you rows carry the stamp too: full watch says Worth it, TL;DR has none on a row', async () => {
  library = [
    card('fresh', 'Acquired', { opened: null, worth_it: { verdict: 'best_part', tldr: ['A.'], best_at: 95 } }),
    card('gem', 'Acquired', { opened: null, worth_it: { verdict: 'full', tldr: ['G.'], best_at: null } }),
    card('skim', 'Acquired', { opened: null, worth_it: { verdict: 'tldr', tldr: ['S.'], best_at: null } }),
    card('last', 'Lex Fridman', { worth_it: { verdict: 'full', tldr: ['B.'], best_at: null } }),
  ]
  render(<App />)

  const ready = await screen.findByRole('region', { name: 'Ready for you' })
  const [fresh, gem, skim] = within(ready).getAllByRole('listitem')
  expect(within(fresh).getByRole('button', { name: 'Watch the best part, from 1:35' })).toBeInTheDocument()
  expect(within(gem).getByText('Worth the full watch').parentElement).toHaveTextContent(/Worth it$/) // a word, not just ★
  expect(skim).not.toHaveTextContent('TL;DR')
  expect(within(screen.getByRole('region', { name: 'Pick up where you left off' })).getByText('Worth the full watch')).toBeInTheDocument()
})

test('Pick up where you left off: the last opened Video, its counts and its last Chat\'s Recap', async () => {
  library = [
    card('older', 'Acquired', { opened: '2026-12-01T09:00:00+00:00' }),
    card('last', 'Dwarkesh Patel', { duration: 5926, opened: '2026-12-09T21:00:00+00:00' }),
    card('never', 'All-In', { opened: null }),
  ]
  gets['/api/episodes/last/chats'] = {
    chats: [
      { id: 'c3', name: 'Why would it look boring?', recap: 'The handover is gradual and legal [00:18:40].' },
      { id: 'c2', name: 'His odds', recap: 'Not a majority.' },
      { id: 'c1', name: 'Who is the guest?', recap: null },
    ],
  }
  gets['/api/episodes/last/kept'] = { kept: [{ id: 'k1' }, { id: 'k2' }] }
  render(<App />)

  const pick = await screen.findByRole('region', { name: 'Pick up where you left off' })
  expect(pick).toHaveTextContent('Video last')
  expect(await within(pick).findByText('3 Chats')).toBeInTheDocument()
  expect(within(pick).getByText('2 Kept answers')).toBeInTheDocument()
  expect(within(pick).getByText('1 h 39 m')).toBeInTheDocument()
  expect(pick).toHaveTextContent('Last Chat · Why would it look boring? The handover is gradual and legal.')

  fireEvent.click(within(pick).getByRole('button', { name: 'Open Hub' }))
  expect(location.hash).toBe('#/episode/last')
})

test('a card says New if it finished while you were away, else when it was last opened', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-11T20:00:00'))
  library = [
    card('away', 'Acquired', { opened: null, new: true }),
    card('today', 'Acquired', { opened: new Date('2026-12-11T09:00:00').toISOString() }),
    card('before', 'Acquired', { opened: new Date('2026-11-21T09:00:00').toISOString() }),
  ]
  render(<App />)
  const shelf = await screen.findByRole('region', { name: 'Acquired' })
  const [away, today, before] = within(shelf).getAllByRole('article')
  expect(away).toHaveTextContent(/^Acquired\s*NewVideo away/)
  expect(away).toHaveTextContent('1 h 02 m · Not opened yet')
  expect(today).toHaveTextContent('1 h 02 m · Opened today')
  expect(before).toHaveTextContent('1 h 02 m · Opened Nov 21')
  vi.useRealTimers()
})

test('Channel chips pick one Show\'s shelf; All brings every shelf back', async () => {
  library = [card('lex1', 'Lex Fridman'), card('acq1', 'Acquired'), card('lex2', 'Lex Fridman')]
  render(<App />)
  await screen.findByRole('region', { name: 'Acquired' })
  const chips = screen.getByRole('group', { name: 'Channels' })
  expect(within(chips).getAllByRole('button').map((b) => b.textContent)).toEqual(['All 3', 'Lex Fridman 2', 'Acquired 1'])

  fireEvent.click(within(chips).getByRole('button', { name: 'Acquired 1' }))
  expect(within(chips).getByRole('button', { name: 'Acquired 1' })).toHaveAttribute('aria-pressed', 'true')
  expect(screen.queryByRole('region', { name: 'Lex Fridman' })).not.toBeInTheDocument()
  expect(screen.getByRole('region', { name: 'Acquired' })).toBeInTheDocument()

  fireEvent.click(within(chips).getByRole('button', { name: 'All 3' }))
  expect(screen.getByRole('region', { name: 'Lex Fridman' })).toBeInTheDocument()
})

test('List shows dense rows and a Channels sidebar, and stays List after a reload', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-11T20:00:00'))
  library = [
    card('lex1', 'Lex Fridman', { added: new Date('2026-12-04T09:00:00').toISOString(), opened: null }),
    card('acq1', 'Acquired', { added: new Date('2026-11-02T09:00:00').toISOString() }),
    card('lex2', 'Lex Fridman', { status: 'working', step: 'audio', progress: 10, can_cancel: true }),
  ]
  const first = render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: 'List' }))

  const rows = screen.getAllByRole('row').slice(1) // under the column names
  expect(rows.map((row) => within(row).getAllByRole('cell').map((cell) => cell.textContent))).toEqual([
    ['', 'Video lex1Lex Fridman', '', '1 h 02 m', 'Dec 4', 'Not opened yet'],
    ['', 'Video acq1Acquired', '', '1 h 02 m', 'Nov 2', 'Dec 2'],
    ['', 'Video lex2Lex Fridman · Getting the audio · 10%', '', '1 h 02 m', 'Dec 1', '—'],
  ])
  const sidebar = screen.getByRole('navigation', { name: 'Channels' })
  fireEvent.click(within(sidebar).getByRole('button', { name: 'Acquired 1' }))
  expect(screen.getAllByRole('row')).toHaveLength(2)
  expect(screen.queryByRole('region', { name: 'Acquired' })).not.toBeInTheDocument() // no shelves in List

  first.unmount()
  render(<App />)
  expect(await screen.findByRole('navigation', { name: 'Channels' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'List' })).toHaveAttribute('aria-pressed', 'true')
  vi.useRealTimers()
})

test("List has a Worth it? column with the same stamps, the best part's time jumping there", async () => {
  library = verdicts()
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: 'List' }))

  expect(screen.getByRole('columnheader', { name: 'Worth it?' })).toBeInTheDocument()
  const worth = screen.getAllByRole('row').slice(1).map((row) => within(row).getAllByRole('cell')[2])
  expect(worth[0]).toHaveTextContent('Worth the full watch')
  expect(worth[2]).toHaveTextContent('TL;DR is enough')
  expect(worth[3]).toHaveTextContent(/^$/)
  fireEvent.click(within(worth[1]).getByRole('button', { name: 'Watch the best part, from 1:42:18' }))
  expect(location.hash).toBe('#/episode/best/at/6138')
})

test('on a narrow window List puts the stamp under the title instead of its own column, so nothing scrolls sideways', async () => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query !== '(min-width: 900px)',
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
  library = verdicts()
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: 'List' }))

  expect(screen.queryByRole('columnheader', { name: 'Worth it?' })).not.toBeInTheDocument()
  const best = screen.getAllByRole('row')[2]
  expect(within(best).getAllByRole('cell')[1]).toHaveTextContent('Video bestLex Fridman')
  expect(within(within(best).getAllByRole('cell')[1]).getByRole('button', { name: /Watch the best part/ })).toBeInTheDocument()
})

test('Worth watching shows only full-watch and best-part Videos, with a count, in grid and List', async () => {
  library = [...verdicts(), card('acq1', 'Acquired', { worth_it: { verdict: 'full', tldr: ['C.'], best_at: null } })]
  render(<App />)
  const chips = await screen.findByRole('group', { name: 'Channels' })
  expect(within(chips).getAllByRole('button').map((b) => b.textContent)).toEqual([
    'All 5',
    'Worth watching 3',
    'Lex Fridman 4',
    'Acquired 1',
  ])

  fireEvent.click(within(chips).getByRole('button', { name: 'Worth watching 3' }))
  expect(within(chips).getByRole('button', { name: 'Worth watching 3' })).toHaveAttribute('aria-pressed', 'true')
  const shown = () => screen.getAllByRole('article').map((a) => a.getAttribute('aria-label'))
  expect(shown()).toEqual(['Video full', 'Video best', 'Video acq1'])
  fireEvent.click(within(chips).getByRole('button', { name: 'Acquired 1' })) // a Channel instead
  expect(shown()).toEqual(['Video acq1'])

  fireEvent.click(screen.getByRole('button', { name: 'List' }))
  const sidebar = screen.getByRole('navigation', { name: 'Channels' })
  fireEvent.click(within(sidebar).getByRole('button', { name: 'Worth watching 3' }))
  expect(screen.getAllByRole('row').slice(1).map((row) => within(row).getAllByRole('cell')[1].textContent)).toEqual([
    'Video fullLex Fridman',
    'Video bestLex Fridman',
    'Video acq1Acquired',
  ])
})

test('once no Video is worth watching the filter goes, and a new gem later does not bring it back by itself', async () => {
  const gem = card('gem', 'Lex Fridman', { worth_it: { verdict: 'full', tldr: ['G.'], best_at: null } })
  library = [gem, card('other', 'Lex Fridman')]
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: 'Worth watching 1' }))
  expect(screen.getAllByRole('article')).toHaveLength(1)

  act(() => FakeSource.emit('episode', { ...gem, worth_it: { verdict: 'tldr', tldr: ['G.'], best_at: null } })) // rewritten
  expect(screen.queryByRole('button', { name: /Worth watching/ })).not.toBeInTheDocument()
  act(() => FakeSource.emit('episode', gem)) // a gem again, later
  expect(screen.getByRole('button', { name: 'Worth watching 1' })).toHaveAttribute('aria-pressed', 'false')
  expect(screen.getAllByRole('article')).toHaveLength(2)
})

test('with no verdict on any Video there is no Worth watching filter', async () => {
  library = [card('lex1', 'Lex Fridman'), card('old', 'Lex Fridman', { worth_it: null })]
  render(<App />)
  await screen.findByRole('region', { name: 'Lex Fridman' })
  expect(screen.queryByRole('button', { name: /Worth watching/ })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'List' }))
  expect(screen.queryByRole('button', { name: /Worth watching/ })).not.toBeInTheDocument()
})

test('an empty Home shows the heading, the paste box and how it works in 3 boxes', async () => {
  render(<App />)
  const how = await screen.findByRole('region', { name: 'How it works' })
  expect(within(how).getAllByRole('heading').map((h) => h.textContent)).toEqual([
    'Paste a YouTube link',
    'Your Mac writes the Transcript',
    'Read the Summary, then ask',
  ])
  expect(screen.getByPlaceholderText('Paste a YouTube link')).toBeInTheDocument()
  expect(screen.queryByRole('group', { name: 'Channels' })).not.toBeInTheDocument()
})

test('while the very first Video is made, Home shows it big with While you wait tips', async () => {
  library = [card('lego', 'Acquired', { status: 'working', step: 'transcript', progress: 46, can_cancel: true, opened: null })]
  gets['/api/settings'] = { default_ai: 'claude', ais: [{ id: 'claude', name: 'Claude (my login)', set_up: true }], episode_folder: '/Users/me/Mull', models_download: { state: 'ready' } }
  render(<App />)

  const first = await screen.findByRole('region', { name: 'Your first Video' })
  expect(first).toHaveTextContent('Making the Transcript · 46% · about 20 s left')
  expect(first).toHaveTextContent("Chat opens when it's done.")
  const tips = screen.getByRole('region', { name: 'While you wait' })
  expect(within(tips).getAllByRole('heading', { level: 4 }).map((h) => h.textContent)).toEqual([
    'Open it now',
    'Paste more links',
    'Close the window if you like',
  ])
  expect(await within(tips).findByText('Claude (my login) is set up')).toBeInTheDocument()
  expect(within(tips).getByText('Videos saved to ~/Mull')).toBeInTheDocument()
  expect(within(tips).getByText('Models ready')).toBeInTheDocument()
  expect(screen.queryByRole('region', { name: 'Acquired' })).not.toBeInTheDocument()

  fireEvent.click(within(first).getByRole('button', { name: 'Open it now' }))
  expect(location.hash).toBe('#/episode/lego')
})

test('a first Video waiting for the models says so in one sentence', async () => {
  library = [card('lego', 'Acquired', { status: 'waiting', step: 'transcript', note: 'Waiting for models…', progress: null, can_cancel: true, opened: null })]
  render(<App />)
  const first = await screen.findByRole('region', { name: 'Your first Video' })
  expect(first).toHaveTextContent("Waiting for models… Chat opens when it's done.")
  expect(first).not.toHaveTextContent('….')
})

test('a toast says when Chat opens, and another when the Video is ready', async () => {
  library = [card('acq1', 'Acquired'), card('lego', 'Acquired', { status: 'working', step: 'transcript', can_cancel: true })]
  render(<App />)
  await screen.findByRole('region', { name: 'Acquired' })
  const lego = library[1] as ReturnType<typeof card>

  act(() => FakeSource.emit('episode', { ...lego, step: 'speakers', progress: 100, steps_done: ['audio', 'transcript', 'speakers'], can_cancel: false }))
  const chat = await screen.findByRole('status')
  expect(chat).toHaveTextContent('Chat is open. Video lego')
  fireEvent.click(within(chat).getByRole('button', { name: 'Open it' }))
  expect(location.hash).toBe('#/episode/lego')

  location.hash = ''
  act(() => FakeSource.emit('episode', { ...lego, status: 'working', step: 'summary', progress: 50, can_cancel: false }))
  act(() => FakeSource.emit('episode', { ...lego, status: 'ready', step: null, can_cancel: false }))
  expect(await screen.findByText('Ready.')).toBeInTheDocument()
  expect(screen.getByRole('status')).toHaveTextContent('Ready. Video lego')
})

test('a Video opened while it worked is still Ready for you once it finishes', async () => {
  library = [
    card('early', 'Acquired', { opened: '2026-12-10T10:00:00+00:00', ready_at: '2026-12-10T11:00:00+00:00', new: true }),
    card('after', 'Acquired', { opened: '2026-12-10T12:00:00+00:00', ready_at: '2026-12-10T11:00:00+00:00' }),
  ]
  render(<App />)
  const ready = await screen.findByRole('region', { name: 'Ready for you' })
  expect(within(ready).getAllByRole('listitem').map((row) => row.textContent)).toEqual([
    expect.stringMatching(/Video early.*Finished while you were away/),
  ])
})

test('a Rewrite or Retry of a Video that was ready once does not bring back the first-Video Home', async () => {
  const wasReady = { ready_at: '2026-12-10T11:00:00+00:00', opened: '2026-12-10T12:00:00+00:00' }
  library = [card('lego', 'Acquired', { ...wasReady, status: 'working', step: 'summary', progress: 30 })]
  render(<App />)
  expect(await screen.findByRole('region', { name: 'In the works' })).toHaveTextContent('Writing the Summary · 30%')
  expect(screen.queryByRole('region', { name: 'Your first Video' })).not.toBeInTheDocument()
  expect(screen.queryByRole('region', { name: 'While you wait' })).not.toBeInTheDocument()
})

test('with Videos but none opened, Start here shows the newest ready one and opens its Hub', async () => {
  library = [
    card('making', 'Acquired', { status: 'working', step: 'transcript', progress: 46, can_cancel: true, opened: null }),
    card('ready2', 'Lex Fridman', { opened: null }),
    card('ready1', 'Acquired', { opened: null }),
  ]
  render(<App />)

  const start = await screen.findByRole('region', { name: 'Start here' })
  expect(start).toHaveTextContent('Start here · Lex Fridman')
  expect(start).toHaveTextContent('Video ready2')
  expect(screen.queryByRole('region', { name: 'Pick up where you left off' })).not.toBeInTheDocument()
  fireEvent.click(within(start).getByRole('button', { name: 'Open Hub' }))
  expect(location.hash).toBe('#/episode/ready2')
})

test('with none ready, Start here shows the one working with its step and % (before one in line); else the newest', async () => {
  library = [
    card('broke', 'Acquired', { status: 'failed', step: 'audio', opened: null, error: { message: 'No.', advice: '', details: '' } }),
    card('line', 'Acquired', { status: 'in_line', can_cancel: true, opened: null }),
    card('making', 'Lex Fridman', { status: 'working', step: 'transcript', progress: 46, can_cancel: true, opened: null }),
  ]
  render(<App />)
  const start = await screen.findByRole('region', { name: 'Start here' })
  expect(start).toHaveTextContent('Video making')
  expect(start).toHaveTextContent('Making the Transcript · 46%')
  cleanup()

  library = [
    card('broke2', 'Acquired', { status: 'failed', step: 'audio', opened: null, error: { message: 'No.', advice: '', details: '' } }),
    card('broke1', 'Acquired', { status: 'failed', step: 'audio', opened: null, error: { message: 'No.', advice: '', details: '' } }),
  ]
  render(<App />)
  expect(await screen.findByRole('region', { name: 'Start here' })).toHaveTextContent('Video broke2')
})

test('once a Video was opened, Pick up takes the left half instead of Start here', async () => {
  library = [card('ready2', 'Lex Fridman', { opened: null }), card('ready1', 'Acquired', { opened: null })]
  render(<App />)
  await screen.findByRole('region', { name: 'Start here' })

  act(() => FakeSource.emit('episode', { ...(library[1] as object), opened: '2026-12-12T10:00:00+00:00' }))
  const pick = await screen.findByRole('region', { name: 'Pick up where you left off' })
  expect(pick).toHaveTextContent('Video ready1')
  expect(screen.queryByRole('region', { name: 'Start here' })).not.toBeInTheDocument()
})

test("the More from ‹Channel› tile has the Channel's newest thumbnail behind its +", async () => {
  library = [card('lex2', 'Lex Fridman'), card('acq1', 'Acquired'), card('lex1', 'Lex Fridman')]
  render(<App />)
  const lex = await screen.findByRole('region', { name: 'Lex Fridman' })
  const more = within(lex).getByRole('link', { name: /More from Lex Fridman/ })
  expect(more.querySelector('img')).toHaveAttribute('src', '/api/episodes/lex2/thumbnail.jpg')
  expect(more).toHaveTextContent('Opens the Channel on YouTube ↗')
})

test('Worth it? is written first: In the works shows its verdict stamp while the rest of the Summary is written', async () => {
  library = [
    card('long', 'Lex Fridman', {
      status: 'working',
      step: 'summary',
      progress: null,
      note: 'Writing the rest of the Summary',
      steps_done: ['audio', 'transcript', 'speakers', 'names'],
      worth_it: { verdict: 'full', tldr: ['Every minute counts.'] },
    }),
    card('seen', 'Acquired'),
  ]
  render(<App />)

  const works = await screen.findByRole('region', { name: 'In the works' })
  expect(works).toHaveTextContent('Writing the rest of the Summary')
  expect(works).not.toHaveTextContent('%')
  expect(within(works).getByText('Worth the full watch')).toBeInTheDocument()
})

test('the very first Video shows its verdict stamp as soon as Worth it? is written', async () => {
  library = [
    card('first', 'Lex Fridman', {
      status: 'working',
      step: 'summary',
      progress: null,
      note: 'Writing the rest of the Summary',
      can_cancel: false,
      ready_at: null,
      opened: null,
      steps_done: ['audio', 'transcript', 'speakers', 'names'],
      worth_it: { verdict: 'full', tldr: ['Every minute counts.'] },
    }),
  ]
  render(<App />)

  const first = await screen.findByRole('region', { name: 'Your first Video' })
  expect(first).toHaveTextContent('Writing the rest of the Summary. Chat is open.')
  expect(within(first).getByText('Worth the full watch')).toBeInTheDocument()
})

/** A window this wide (Margins need 1,100 px). */
function windowWide(wide: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: wide && query === '(min-width: 1100px)',
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
}

test('on a wide window, Margins put saved thumbnails in their slots and starter tiles in the rest, hidden from screen readers', async () => {
  windowWide(true)
  library = [
    card('c3', 'Acquired', { added: '2026-12-03T10:00:00+00:00' }),
    card('c2', 'Acquired', { added: '2026-12-02T10:00:00+00:00' }),
    card('c1', 'Acquired', { added: '2026-12-01T10:00:00+00:00' }),
  ]
  const { container } = render(<App />)
  await screen.findByRole('region', { name: 'Acquired' })

  const margins = container.querySelector('[data-margins]')!
  expect(margins).toHaveAttribute('aria-hidden', 'true')
  const tiles = [...margins.querySelectorAll('[data-slot]')]
  expect(tiles).toHaveLength(12)
  const slot = (n: number) => tiles.find((t) => t.getAttribute('data-slot') === String(n))!
  expect(slot(1).querySelector('img')).toHaveAttribute('src', '/api/episodes/c1/thumbnail.jpg')
  expect(slot(2).querySelector('img')).toHaveAttribute('src', '/api/episodes/c2/thumbnail.jpg')
  expect(slot(3).querySelector('img')).toHaveAttribute('src', '/api/episodes/c3/thumbnail.jpg')
  expect(margins.querySelectorAll('[data-starter]')).toHaveLength(9)
  expect(slot(4)).toHaveAttribute('data-starter')
})

test('a Video whose thumbnail is missing gives its slot to the next one', async () => {
  windowWide(true)
  library = [
    card('c2', 'Acquired', { added: '2026-12-02T10:00:00+00:00' }),
    card('c1', 'Acquired', { added: '2026-12-01T10:00:00+00:00' }),
  ]
  const { container } = render(<App />)
  await screen.findByRole('region', { name: 'Acquired' })
  const img = () => container.querySelector('[data-margins] [data-slot="1"] img')
  fireEvent.error(img()!)
  expect(img()).toHaveAttribute('src', '/api/episodes/c2/thumbnail.jpg')
  expect(container.querySelectorAll('[data-margins] [data-starter]')).toHaveLength(11)
})

test('below 1,100 px wide there are no Margins', async () => {
  windowWide(false)
  library = [card('c1', 'Acquired')]
  const { container } = render(<App />)
  await screen.findByRole('region', { name: 'Acquired' })
  expect(container.querySelector('[data-margins]')).toBeNull()
})
