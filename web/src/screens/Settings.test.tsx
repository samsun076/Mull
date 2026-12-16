import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { FakeSource } from '../test-fakes'

/** Stands in for the server's settings endpoints (the network edge). `sent` is every change the page sent. */
const DEFAULT_PROMPT = 'You are writing a Summary of one Video.'
let saved: Record<string, unknown>
let prompt: { prompt: string; edited: boolean }
let sent: { method: string; url: string; body?: unknown }[]
let moveAnswer: { status: number; body: unknown } | null
/** Mull's own update, as GET /api/update says it. `updateAnswer`: what POST /api/update answers instead of updating. */
let update: Record<string, unknown>
let updateAnswer: { status: number; body: unknown } | null
const UPDATE = { state: 'up_to_date', commit: '1111111', latest: null, progress: null, details: null, busy: null }

function settings() {
  return {
    default_ai: 'claude',
    ais: [
      { id: 'claude', name: 'Claude (my login)', set_up: true, model: 'recommended',
        models: [{ id: 'recommended', name: 'Recommended' }, { id: 'sonnet', name: 'Sonnet' }] },
      { id: 'codex', name: 'Codex (my login)', set_up: false, model: 'recommended',
        models: [{ id: 'recommended', name: 'Recommended' }] },
    ],
    transcript_quality: 'fast',
    best_model: { state: 'missing', percent: null, error: null },
    models_download: { state: 'ready', percent: 100, bytes_done: 1, bytes_total: 1, seconds_left: null, error: null },
    look: 'system',
    light_style: 'mist',
    episode_folder: '/Users/me/Mull',
    episodes: 2,
    version: '0.1.0',
    move_problem: null,
    ...saved,
  }
}

beforeEach(() => {
  saved = {}
  prompt = { prompt: DEFAULT_PROMPT, edited: false }
  sent = []
  moveAnswer = null
  update = UPDATE
  updateAnswer = null
  location.hash = ''
  document.documentElement.classList.remove('dark')
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    const body = init?.body ? JSON.parse(String(init.body)) : undefined
    if (method !== 'GET') sent.push({ method, url, ...(body !== undefined && { body }) })
    const reply = (status: number, data: unknown) =>
      new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } })
    if (url === '/api/settings' && method === 'PATCH') {
      saved = { ...saved, ...body }
      return reply(200, settings())
    }
    if (url === '/api/settings') return reply(200, settings())
    if (url === '/api/settings/summary-prompt') {
      if (method === 'PUT') prompt = { prompt: body.prompt, edited: true }
      if (method === 'DELETE') prompt = { prompt: DEFAULT_PROMPT, edited: false }
      return reply(200, prompt)
    }
    if (url === '/api/settings/episode-folder') {
      if (moveAnswer) return reply(moveAnswer.status, moveAnswer.body)
      saved = { ...saved, episode_folder: body.folder }
      return reply(200, settings())
    }
    if (url === '/api/update' && method === 'POST') {
      if (updateAnswer) return reply(updateAnswer.status, updateAnswer.body)
      update = { ...update, state: 'updating', progress: null }
      return reply(200, update)
    }
    if (url === '/api/update' || url === '/api/update/check') return reply(200, update)
    if (url === '/api/claude/sign-in') return reply(200, { signed_in: true })
    if (url === '/api/codex/sign-in') return reply(200, { signed_in: false })
    if (url === '/api/episodes') return reply(200, { episodes: [] })
    if (url === '/api/problems') return reply(200, { problems: [] })
    return reply(200, {})
  })
})

afterEach(() => vi.unstubAllGlobals())

async function openSettings() {
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
  return screen.findByRole('heading', { name: 'Settings', level: 1 })
}

test('the gear on Home opens one Settings page with a section list', async () => {
  await openSettings()
  const list = screen.getByRole('navigation', { name: 'Settings sections' })
  expect(within(list).getAllByRole('link').map((a) => a.textContent)).toEqual(
    ['AI', 'Taste', 'Transcript', 'Summary prompt', 'Storage', 'Look', 'About'],
  )
  for (const name of ['AI', 'Transcript', 'Summary prompt', 'Storage', 'Look', 'About']) {
    expect(screen.getByRole('heading', { name, level: 2 })).toBeInTheDocument()
  }
  expect(screen.getByText('Changes save by themselves.')).toBeInTheDocument()
})

test('Look: picking Dark turns the page dark and saves it', async () => {
  await openSettings()
  const look = await screen.findByRole('group', { name: 'Mode' })
  fireEvent.click(within(look).getByRole('button', { name: 'Dark' }))
  expect(document.documentElement).toHaveClass('dark')
  expect(sent).toContainEqual({ method: 'PATCH', url: '/api/settings', body: { look: 'dark' } })
  fireEvent.click(within(look).getByRole('button', { name: 'Light' }))
  expect(document.documentElement).not.toHaveClass('dark')
})

test('Look: the light style is Mist until Linen is picked, which applies at once and saves', async () => {
  await openSettings()
  const style = await screen.findByRole('group', { name: 'Light style' })
  expect(within(style).getByRole('button', { name: 'Mist' })).toHaveAttribute('aria-pressed', 'true')
  expect(within(style).getByRole('button', { name: 'Linen' })).toHaveAttribute('aria-pressed', 'false')
  fireEvent.click(within(style).getByRole('button', { name: 'Linen' }))
  expect(document.documentElement).toHaveAttribute('data-light', 'linen')
  expect(sent).toContainEqual({ method: 'PATCH', url: '/api/settings', body: { light_style: 'linen' } })
  expect(within(style).getByRole('button', { name: 'Linen' })).toHaveAttribute('aria-pressed', 'true')
  fireEvent.click(within(style).getByRole('button', { name: 'Mist' }))
  expect(document.documentElement).toHaveAttribute('data-light', 'mist')
})

test('the Summary prompt saves by itself, and Reset to default brings the default back', async () => {
  await openSettings()
  const box = await screen.findByRole('textbox', { name: 'Summary prompt' })
  await screen.findByDisplayValue(DEFAULT_PROMPT)
  expect(screen.getByRole('button', { name: 'Reset to default' })).toBeDisabled()

  fireEvent.change(box, { target: { value: 'Keep it short.' } })
  fireEvent.blur(box)
  await vi.waitFor(() =>
    expect(sent).toContainEqual({ method: 'PUT', url: '/api/settings/summary-prompt', body: { prompt: 'Keep it short.' } }),
  )
  const reset = screen.getByRole('button', { name: 'Reset to default' })
  await vi.waitFor(() => expect(reset).toBeEnabled())
  fireEvent.click(reset)
  expect(await screen.findByDisplayValue(DEFAULT_PROMPT)).toBeInTheDocument()
  expect(sent).toContainEqual({ method: 'DELETE', url: '/api/settings/summary-prompt' })
})

test('moving the Video folder asks first, then moves them', async () => {
  await openSettings()
  fireEvent.click(await screen.findByRole('button', { name: 'Move…' }))
  fireEvent.change(screen.getByRole('textbox', { name: 'New Video folder' }), { target: { value: '/Volumes/Big/Pods' } })
  fireEvent.click(screen.getByRole('button', { name: 'Move' }))

  expect(screen.getByText('Move 2 Videos to /Volumes/Big/Pods?')).toBeInTheDocument()
  expect(sent.some((s) => s.url === '/api/settings/episode-folder')).toBe(false)
  fireEvent.click(screen.getByRole('button', { name: 'Move' }))

  expect(await screen.findByText('/Volumes/Big/Pods · 2 Videos')).toBeInTheDocument()
  expect(sent).toContainEqual({ method: 'POST', url: '/api/settings/episode-folder', body: { folder: '/Volumes/Big/Pods' } })
})

test('a move to another disk whose old copies could not all be removed says what is left behind', async () => {
  moveAnswer = {
    status: 200,
    body: { ...settings(), episode_folder: '/Volumes/Big/Pods', left_behind: ['/Users/me/Mull/Show/2026-11-17 Ep [x]'] },
  }
  await openSettings()
  fireEvent.click(await screen.findByRole('button', { name: 'Move…' }))
  fireEvent.change(screen.getByRole('textbox', { name: 'New Video folder' }), { target: { value: '/Volumes/Big/Pods' } })
  fireEvent.click(screen.getByRole('button', { name: 'Move' }))
  fireEvent.click(screen.getByRole('button', { name: 'Move' }))

  expect(await screen.findByText('/Volumes/Big/Pods · 2 Videos')).toBeInTheDocument()
  const note = screen.getByRole('status', { name: 'Moved. 1 old copy is still in the old folder.' })
  expect(note).toHaveTextContent('Everything is safe in the new folder. Delete the old copy in Finder when you like.')
})

test('a move that fails says why and keeps the old folder', async () => {
  moveAnswer = { status: 409, body: { detail: "A Video is being processed. Move the folder once it's done." } }
  await openSettings()
  fireEvent.click(await screen.findByRole('button', { name: 'Move…' }))
  fireEvent.change(screen.getByRole('textbox', { name: 'New Video folder' }), { target: { value: '/tmp/Pods' } })
  fireEvent.click(screen.getByRole('button', { name: 'Move' }))
  fireEvent.click(screen.getByRole('button', { name: 'Move' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('A Video is being processed.')
  expect(screen.getByText('/Users/me/Mull · 2 Videos')).toBeInTheDocument()
})

test('AI: each AI with its status, the Default AI picker and a Model per AI', async () => {
  await openSettings()
  const picker = await screen.findByRole('combobox', { name: 'Default AI' })
  expect(within(picker).getByRole('option', { name: 'Codex (my login) · not set up' })).toBeDisabled()
  expect(await screen.findByText('Ready')).toBeInTheDocument() // Claude is signed in
  expect(screen.getByText('Not set up')).toBeInTheDocument() // Codex
  expect(screen.getByRole('combobox', { name: 'Model for Codex (my login)' })).toBeDisabled()

  const model = screen.getByRole('combobox', { name: 'Model for Claude (my login)' })
  expect(within(model).getAllByRole('option')[0]).toHaveTextContent('Recommended')
  fireEvent.change(model, { target: { value: 'sonnet' } })
  expect(sent).toContainEqual({ method: 'PATCH', url: '/api/settings', body: { models: { claude: 'sonnet' } } })
})

test('AI: each signed-in AI is checked on its own, and Sign in on Codex opens Terminal running codex login', async () => {
  saved = { ais: settings().ais.map((ai) => ({ ...ai, set_up: true })) }
  await openSettings()
  expect(await screen.findByText('Ready')).toBeInTheDocument() // Claude
  expect(await screen.findByText('Signed out')).toBeInTheDocument() // Codex
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
  expect(sent).toContainEqual({ method: 'POST', url: '/api/codex/sign-in' })
})

test('Transcript: picking Best shows its download as it goes', async () => {
  await openSettings()
  const quality = await screen.findByRole('group', { name: 'Quality' })
  fireEvent.click(within(quality).getByRole('button', { name: 'Best' }))
  expect(sent).toContainEqual({ method: 'PATCH', url: '/api/settings', body: { transcript_quality: 'best' } })

  act(() => FakeSource.emit('best_model', { state: 'downloading', percent: 40, error: null }))
  expect(await screen.findByRole('status')).toHaveTextContent('Downloading the Best model… 40%')
  act(() => FakeSource.emit('best_model', { state: 'ready', percent: null, error: null }))
  expect(await screen.findByText('Best model ready')).toBeInTheDocument()
})

test('About: the version, Quit Mull, the SponsorBlock credit and the download note', async () => {
  await openSettings()
  expect(await screen.findByText('Mull 0.1.0')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'https://sponsor.ajay.app/' })).toBeInTheDocument()
  expect(screen.getByText(/You are responsible for what you download\./)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Quit Mull' }))
  expect(sent).toContainEqual({ method: 'POST', url: '/api/quit' })
})

test('About: a failed update says this version still runs, offers Try again and the install line (Copy copies it)', async () => {
  const copied: string[] = []
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: async (text: string) => void copied.push(text) } })
  update = { ...UPDATE, state: 'failed', details: 'error: Failed to fetch' }
  await openSettings()
  const line = 'curl -LsSf https://raw.githubusercontent.com/samsun076/Mull/main/install.sh | sh'
  const about = screen.getByRole('region', { name: 'About' })
  expect(await within(about).findByText('Mull couldn’t update')).toBeInTheDocument()
  expect(within(about).getByText(/still running this version/)).toBeInTheDocument()
  expect(within(about).getByText('error: Failed to fetch')).toBeInTheDocument()
  expect(within(about).getByText(line)).toBeInTheDocument()
  expect(within(about).queryByText(/uv tool upgrade/)).not.toBeInTheDocument()
  await act(async () => fireEvent.click(within(about).getByRole('button', { name: 'Copy the install line' })))
  expect(copied).toEqual([line])
  fireEvent.click(within(about).getByRole('button', { name: 'Try again' }))
  expect(sent).toContainEqual({ method: 'POST', url: '/api/update', body: { when_done: false } })
})

test('About: a copy not installed with the install line updates by pasting it', async () => {
  update = { ...UPDATE, state: 'unknown', commit: null }
  await openSettings()
  const about = screen.getByRole('region', { name: 'About' })
  expect(await within(about).findByText(/install\.sh \| sh/)).toBeInTheDocument()
  expect(within(about).queryByRole('button', { name: 'Update and restart' })).not.toBeInTheDocument()
})

test('About: opening Settings checks for an update; none means Up to date and the commit', async () => {
  await openSettings()
  const about = screen.getByRole('region', { name: 'About' })
  expect(await within(about).findByText('Up to date · 1111111')).toBeInTheDocument()
  expect(sent).toContainEqual({ method: 'POST', url: '/api/update/check' })
  expect(within(about).queryByRole('button', { name: 'Update and restart' })).not.toBeInTheDocument()
})

test('About: Update available, then Update and restart shows how it goes', async () => {
  update = { ...UPDATE, state: 'available', latest: '2222222' }
  await openSettings()
  const about = screen.getByRole('region', { name: 'About' })
  expect(await within(about).findByText('Update available')).toBeInTheDocument()

  fireEvent.click(within(about).getByRole('button', { name: 'Update and restart' }))
  expect(sent).toContainEqual({ method: 'POST', url: '/api/update', body: { when_done: false } })
  act(() => FakeSource.emit('update', { ...UPDATE, state: 'updating', progress: 'Downloading the new version…' }))
  expect(await within(about).findByText('Downloading the new version…')).toBeInTheDocument()
  act(() => FakeSource.emit('update', { ...UPDATE, state: 'restarting' }))
  expect(await within(about).findByText('Restarting…')).toBeInTheDocument()
})

test('About: while a Video is being processed, it offers to update once that is done', async () => {
  update = { ...UPDATE, state: 'available', latest: '2222222' }
  updateAnswer = { status: 409, body: { detail: 'A Video is being processed.' } }
  await openSettings()
  const about = screen.getByRole('region', { name: 'About' })
  fireEvent.click(await within(about).findByRole('button', { name: 'Update and restart' }))
  expect(await within(about).findByText(/A Video is being processed\./)).toBeInTheDocument()

  updateAnswer = { status: 200, body: { ...UPDATE, state: 'waiting', busy: 'A Video is being processed.' } }
  fireEvent.click(within(about).getByRole('button', { name: 'Update when it’s done' }))
  expect(sent).toContainEqual({ method: 'POST', url: '/api/update', body: { when_done: true } })
  expect(await within(about).findByText('Mull updates once it’s done.', { exact: false })).toBeInTheDocument()
})

test('About: Not now leaves the update for later', async () => {
  update = { ...UPDATE, state: 'available', latest: '2222222' }
  updateAnswer = { status: 409, body: { detail: 'A Chat is answering.' } }
  await openSettings()
  const about = screen.getByRole('region', { name: 'About' })
  fireEvent.click(await within(about).findByRole('button', { name: 'Update and restart' }))
  fireEvent.click(await within(about).findByRole('button', { name: 'Not now' }))
  expect(within(about).getByRole('button', { name: 'Update and restart' })).toBeInTheDocument()
  expect(sent.filter((s) => s.url === '/api/update')).toHaveLength(1)
})

test('the gear wears a dot while an update is available, and loses it once updated', async () => {
  update = { ...UPDATE, state: 'available', latest: '2222222' }
  render(<App />)
  const gear = screen.getByRole('button', { name: 'Settings' })
  await waitFor(() => expect(gear).toHaveAccessibleDescription('Settings · Update available'))
  act(() => FakeSource.emit('update', { ...UPDATE, commit: '2222222' }))
  await waitFor(() => expect(gear).toHaveAccessibleDescription('Settings'))
})

test('the gear in the Hub opens Settings too', async () => {
  location.hash = '#/episode/1bR0gtecoHU'
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
  expect(await screen.findByRole('heading', { name: 'Settings', level: 1 })).toBeInTheDocument()
})

test('Settings › AI shows the models download like Setup, with Retry once it failed', async () => {
  saved = { models_download: { state: 'failed', percent: 30, bytes_done: 3, bytes_total: 10, seconds_left: null, error: 'helper: No internet' } }
  await openSettings()
  const ai = screen.getByRole('region', { name: 'AI' })
  expect(within(ai).getByText(/The models didn’t download/)).toBeInTheDocument()
  fireEvent.click(within(ai).getByRole('button', { name: 'Retry' }))
  await vi.waitFor(() => expect(sent).toContainEqual({ method: 'POST', url: '/api/models/retry' }))

  act(() => FakeSource.emit('models', { state: 'ready', percent: 100, bytes_done: 10, bytes_total: 10, seconds_left: null, error: null }))
  expect(within(ai).getByText('Speech-to-text and speaker labels are ready.')).toBeInTheDocument()
})

test('Storage says once when Mull could not move its Videos from the old Pod_Convo folder', async () => {
  saved = { move_problem: "Mull couldn't move your Videos from /Users/me/Pod_Convo to /Users/me/Mull, so it is still using /Users/me/Pod_Convo." }
  await openSettings()
  const notes = screen.getAllByText(/couldn't move your Videos/)
  expect(notes).toHaveLength(1)
  expect(notes[0]).toHaveTextContent('so it is still using /Users/me/Pod_Convo.')
})

test('no move note when the move went fine', async () => {
  await openSettings()
  expect(screen.queryByText(/couldn't move/)).not.toBeInTheDocument()
})
