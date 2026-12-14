// Like promo/capture.mjs, sample Chrome's real page at high resolution and log the controls for the edit.
import { chromium } from 'playwright-core'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import fs from 'node:fs'
import { setTimeout as wait } from 'node:timers/promises'

const run = fs.mkdtempSync(process.env.T + '/take-')
const settings = run + '/settings'
const server = spawn(process.env.T + '/venv/bin/python', ['-B', 'library.py'], {
  env: { ...process.env, MULL_SETTINGS_DIR: settings, HF_HUB_OFFLINE: '1' },
  stdio: ['ignore', 'ignore', 'inherit'],
})
const position = {}
let browser
try {
  browser = await chromium.launchPersistentContext(run + '/chrome', {
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: true,
    serviceWorkers: 'block',
    args: [
      '--use-mock-keychain',
      '--mute-audio',
      '--disable-background-networking',
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
    ],
    viewport: { width: 1440, height: 1024 },
    deviceScaleFactor: 2.5,
  })
  for (let i = 0; i < 150 && !fs.existsSync(settings + '/open'); i++) await wait(100)
  const local = new URL(fs.readFileSync(settings + '/open', 'utf8'))
  if (local.hostname !== '127.0.0.1') throw Error('Expected local app')
  const blocked = []
  await browser.route('**/*', (route) => {
    if (new URL(route.request().url()).origin === local.origin) return route.continue()
    blocked.push(route.request().resourceType())
    return route.abort()
  })
  // Supply the player boundary before Mull can request the external iframe API.
  // Only its media rectangle is illustrated. Both seeks and the Transcript's highlight are Mull's.
  await browser.addInitScript(() => {
    window.YT = {
      PlayerState: { PLAYING: 1 },
      Player: class {
        constructor(el, { videoId, events }) {
          this.el = el
          this.events = events
          el.style.cssText = `display:grid;place-items:center;width:100%;height:100%;background:center/cover url(/api/episodes/${videoId}/thumbnail.jpg)`
          el.innerHTML =
            '<svg width="68" height="68" viewBox="0 0 68 68"><circle cx="34" cy="34" r="33" fill="#100e15bf"/><path d="M28 22L46 34L28 46Z" fill="white" stroke="white" stroke-width="3" stroke-linejoin="round"/></svg>'
          queueMicrotask(events.onReady)
        }
        seekTo(seconds) {
          this.at = seconds
        }
        getCurrentTime() {
          return this.at
        }
        playVideo() {
          this.el.replaceChildren()
          this.el.dataset.playing = this.at
          this.events.onStateChange({ data: 1 })
        }
        destroy() {
          this.el.remove()
        }
      },
    }
  })
  const p = browser.pages()[0]
  p.setDefaultTimeout(12000)
  const text = (s) => p.getByText(s, { exact: true }).first()
  const label = (s) => p.getByLabel(s, { exact: true }).first()
  const tab = (name) => p.getByRole('tab', { name })
  const button = (name) => p.getByRole('button', { name, exact: true }).first()
  const snap = async (name, pause = 220, clip) => {
    await wait(pause)
    await p.screenshot({ path: 'public/' + name + '.png', clip })
    console.log(name)
  }
  const mark = async (name, locator) => {
    await locator.waitFor()
    const { x, y, width, height } = await locator.boundingBox()
    position[name] = [x, y, width, height].map((n) => Math.round(n * 10) / 10)
    return locator
  }
  const next = (name) => fs.writeFileSync(settings + '/' + name, '')
  await wait(300)
  await p.goto(local.href).catch(() => {
    throw Error('Start Mull again')
  })
  await text('A Field Guide to Saturn’s Rings').waitFor()
  await p.evaluate(() => document.fonts.ready)
  await mark('paste', label('YouTube link'))
  await snap('home', 700)
  // Real paste handler, without reading or changing the system clipboard.
  await p.evaluate(() => {
    const clipboardData = new DataTransfer()
    clipboardData.setData('text/plain', 'https://youtu.be/LanternMile')
    document.body.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }),
    )
  })
  await text('Checking…').waitFor()
  await snap('paste')
  for (const [name, match] of [
    ['audio', 'Getting the audio · 37%'],
    ['transcript', 'Making the Transcript · 64%'],
    ['speakers', 'Finding who is speaking · 92%'],
    ['summary', 'Writing the rest of the Summary'],
  ]) {
    await mark(name, text(match))
    await snap(name, 550)
    next(name)
  }
  const row = label('Ready for you').getByText('Why One Train Sounds Like Two', { exact: true })
  const stamp = label('Start here').getByRole('button', { name: /Watch the best part/ })
  await mark('row', row)
  await mark('stamp', stamp)
  await mark('open', button('Open Hub'))
  await mark('title', label('Start here').getByRole('heading'))
  await p.getByRole('status').filter({ hasText: 'Ready.' }).waitFor({ state: 'hidden' })
  await snap('ready')
  await stamp.hover()
  await mark('tldr', p.getByRole('tooltip'))
  await snap('tldr')
  await label('Start here').getByRole('heading').click()
  await text('Worth it?').waitFor()
  await mark('worth', label('Worth it?'))
  await mark('best', button('Play from 1:42:18'))
  await mark('player', label('Video'))
  await mark('home', button('Home'))
  await mark('starters', label('Starter questions'))
  await mark('input', label('Ask about this Video'))
  await mark('transcriptTab', tab('Transcript'))
  await snap('hub', 750)
  await button('Play from 1:42:18').hover()
  await snap('best')
  await button('Play from 1:42:18').click()
  await p.locator('[data-playing="6138"]').waitFor()
  await p.mouse.move(700, 420)
  await snap('valley')
  await button('Home').click()
  await mark('pickup', label('Pick up where you left off'))
  await snap('pickup', 750)
  await label('Pick up where you left off')
    .getByRole('button', { name: /Watch the best part/ })
    .click()
  await p.locator('[data-playing="6138"]').waitFor()
  await p.locator('article[aria-current="true"]').waitFor()
  await snap('fromStamp', 600)
  await button('Home').click()
  await button('Open Hub').click()
  await text('Worth it?').waitFor()
  const input = label('Ask about this Video')
  await input.click()
  await snap('focus')
  const question = 'Where does the second whistle come from?'
  const inputBox = await input.boundingBox()
  for (const [i, char] of [...question].entries()) {
    await p.keyboard.insertText(char)
    await snap('key' + (i + 1), 0, inputBox)
  }
  position.type = [...question].length
  await mark('send', button('Send'))
  await button('Send').hover()
  await snap('typed')
  await button('Send').click()
  await p.locator('[data-role="user"]').waitFor()
  await snap('sent')
  await text('It’s an echo.').waitFor()
  await snap('echo', 60)
  await label('Chat').getByRole('button', { name: 'Play from 1:42:18' }).waitFor()
  await snap('draft', 100)
  await text('Keep').waitFor()
  await p.mouse.move(780, 500)
  const chat = label('Chat')
  const chip = chat.getByRole('button', { name: 'Play from 1:44:36' })
  await mark('chip', chip)
  await mark('firstChip', chat.getByRole('button', { name: 'Play from 1:42:18' }))
  await mark('keep', button('Keep'))
  await mark('question', p.locator('[data-role="user"]'))
  await snap('answer')
  await chip.hover()
  await mark('quote', p.getByRole('tooltip'))
  await snap('quote')
  await chip.click()
  await p.locator('[data-playing="6276"]').waitFor()
  await p.mouse.move(727, 450)
  await snap('ridge')
  await tab('Transcript').click()
  await mark('line', text('Now listen from the ridge. The two notes almost overlap.'))
  await snap('line', 650)
  await button('Keep').hover()
  await snap('save')
  await button('Keep').click()
  await mark('kept', button('Kept'))
  await mark('tab', tab(/Kept/))
  await snap('saved')
  await tab(/Kept/).click()
  await mark('article', p.getByRole('article'))
  await snap('kept', 600)
  const replay = p.getByRole('article').getByRole('button', { name: 'Play from 1:42:18' })
  await mark('replay', replay)
  await replay.hover()
  await snap('replay')
  await replay.click()
  await p.locator('[data-playing="6138"]').waitFor()
  await p.mouse.move(697, 497)
  await snap('return')
  fs.writeFileSync('positions.json', JSON.stringify(position, null, 2))
  if (blocked.length) throw Error('Unexpected external request blocked: ' + blocked.join(', '))
  console.log('Capture finished. Only loopback resources requested.')
} finally {
  try {
    await browser?.close()
  } finally {
    if (server.exitCode === null && !server.signalCode) {
      const closed = once(server, 'exit')
      server.kill('SIGTERM')
      await closed
    }
    fs.rmSync(run, { recursive: true, force: true })
  }
}
