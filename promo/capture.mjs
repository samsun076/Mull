import { chromium } from 'playwright-core'
import fs from 'node:fs'
const root = process.env.T
if (!root) throw Error('Set T to a new scratch directory')
const port = fs
  .readFileSync(root + '/chrome/DevToolsActivePort', 'utf8')
  .split('\n')[0]
const browser = await chromium.connectOverCDP('http://127.0.0.1:' + port)
const ctx = browser.contexts()[0],
  p = ctx.pages()[0],
  c = await ctx.newCDPSession(p)
await c.send('Emulation.setDeviceMetricsOverride', {
  width: 1920,
  height: 1080,
  deviceScaleFactor: 4 / 3,
  mobile: false,
})
const sleep = (ms) => p.waitForTimeout(ms)
const snap = (name) => p.screenshot({ path: root + '/' + name + '.png' })
const inspect = async () => {
  await snap('check')
}
let dir,
  events = [],
  n = 0,
  start
const time = () => Date.now() - start
async function record(name) {
  dir = root + '/' + name
  fs.mkdirSync(dir)
  start = Date.now()
  c.on('Page.screencastFrame', ({ data, sessionId }) => {
    c.send('Page.screencastFrameAck', { sessionId }).catch(() => {})
    fs.writeFileSync(dir + '/' + n + '.jpg', Buffer.from(data, 'base64'))
    events.push([time(), n++])
  })
  await c.send('Page.startScreencast', {
    format: 'jpeg',
    quality: 95,
    maxWidth: 2560,
    maxHeight: 1440,
  })
  await sleep(450)
}
const end = async () => {
  await c.send('Page.stopScreencast')
  fs.writeFileSync(dir + '/events.json', JSON.stringify(events))
  console.log(n, time())
}
const click = async (l) => {
  const { x, y, width, height } = await l.boundingBox()
  console.log('click', time(), x + width / 2, y + height / 2)
  await l.click()
}
const text = (s) => p.getByText(s, { exact: true }).first()
switch (process.argv[2]) {
  case 'hub':
    await text('Open it now').click({ timeout: 60000 })
    await sleep(1800)
    await record('hub')
    await sleep(5000)
    await end()
    break
  case 'steps':
    for (let i = 0; i < 45; i++) {
      await snap('step' + i)
      if (i >= 16 && (await text('Worth it?').count())) break
      await sleep(950)
    }
    break
  case 'read':
    await text('Transcript').waitFor({ timeout: 240000 })
    await text('Transcript').click()
    await sleep(600)
    await snap('read')
    await record('read')
    await p.mouse.move(594, 848)
    for (let i = 0; i < 40; i++) {
      await p.mouse.wheel(0, Math.round(9 * Math.sin((i / 40) * Math.PI)))
      await sleep(20)
    }
    await sleep(700)
    await end()
    await text('Summary').click()
    await sleep(700)
    break
  case 'play':
    await text('Worth it?').waitFor({ timeout: 240000 })
    await snap('worth')
    await record('play')
    await click(p.getByLabel('Play from 22:22', { exact: true }).first())
    await sleep(9000)
    await end()
    break
  case 'ask':
    await record('ask')
    const input = p.getByLabel('Ask about this Video', { exact: true }).first()
    await click(input)
    await input.pressSequentially(
      'Why does temperature matter? One sentence.',
      { delay: 65 },
    )
    await sleep(770)
    await click(p.getByLabel('Send', { exact: true }))
    await text('Keep').waitFor({ timeout: 90000 })
    await sleep(900)
    await end()
    await snap('answer')
    break
  case 'keep':
    await record('keep')
    await click(p.getByLabel('Play from 19:46', { exact: true }).first())
    await sleep(1500)
    await click(text('Keep'))
    await sleep(1100)
    await click(p.getByRole('tab', { name: /Kept/ }).first())
    await sleep(1550)
    await end()
    await snap('kept')
    break
  case 'hover':
    await p.getByLabel('Play from 19:46', { exact: true }).first().hover()
    await sleep(430)
    await snap('hover')
    break
  case 'open':
    const local = new URL(
      fs
        .readFileSync(root + '/open', 'utf8')
        .trim()
        .split(' ')
        .pop(),
    )
    if (local.hostname !== '127.0.0.1') throw Error('Expected local app')
    await p.goto(local.href).catch(() => {
      throw Error('Start Mull again')
    })
    await sleep(2200)
    break
  case 'add':
    await record('add')
    await click(p.getByPlaceholder('Paste a YouTube link'))
    await sleep(400)
    await p.keyboard.insertText('https://www.youtube.com/watch?v=LR5QNrIfub8')
    await sleep(1500)
    await click(text('Add'))
    await sleep(14000)
    await end()
    break
}
await inspect()
process.exit()
