// Reuse the promo's TTS model, settings, quota guard and timestamp output with a different premade voice.
// This parent process never loads the key. Only the Node process running the promo script gets --env-file.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

const voices = { George: 'JBFqnCBsd6RMkjVDRZzb', Eric: 'cjVigY5qzO86Huf0OWal' }
const passage =
  'How big is Orion? Does it have beds? Each time in the answer links to the transcript. Click to listen.'
const [voice, take] = process.argv.slice(2)
if (!Object.hasOwn(voices, voice) || !['sample', 'worth-it', 'talk-to-it'].includes(take))
  throw Error('Choose George or Eric, then sample, worth-it or talk-to-it.')
const t = process.env.T
const sample = take === 'sample'
const dest = path.join(os.homedir(), 'Mull-walkthroughs/drafts/voice-samples')
const output = path.join(dest, voice + '.mp3')
if (sample && fs.existsSync(output)) throw Error('Move the previous audition before using more credits.')
const dir = path.join(t, sample ? 'sample-' + voice : take)
if (sample) {
  fs.mkdirSync(dir)
  fs.writeFileSync(path.join(dir, 'script.md'), '> ' + passage + '\n')
}
const script = fs.readFileSync(path.join(dir, 'script.md'), 'utf8')
const count = script
  .split('\n')
  .filter((s) => s.startsWith('> '))
  .map((s) => s.slice(2))
  .join('\n\n').length
if (!count || (sample && count >= 200)) throw Error('Check the script length')
const log = path.join(t, 'voice-spend.json')
const spent = fs.existsSync(log) ? JSON.parse(fs.readFileSync(log)) : []
if (
  spent.filter((s) => s.take === take && (!sample || s.voice === voice)).length >= (sample ? 1 : 2) ||
  spent.reduce((n, s) => n + s.count, count) >= 2500
)
  throw Error('Stop. Recording budget reached.')
const template = fs.readFileSync(new URL('../promo/voice.mjs', import.meta.url), 'utf8')
const runner = path.join(dir, 'voice.mjs')
const adapted = template.replace(
  /const voices = \{[^}]+\}/,
  'const voices = ' + JSON.stringify({ [voice]: voices[voice] }),
)
if (template === adapted || fs.existsSync(path.join(dir, 'speech.mp3')))
  throw Error('Check the promo template and existing takes.')
fs.writeFileSync(runner, adapted)
fs.writeFileSync(log, JSON.stringify([...spent, { voice, take, count }]))
execFileSync(
  process.execPath,
  ['--env-file=' + path.join(os.homedir(), '.config/mull-promo/.env'), runner, 'full'],
  {
    cwd: dir,
    env: { ...process.env, T: dir },
    stdio: 'inherit',
  },
)
if (sample) {
  fs.mkdirSync(dest, { recursive: true })
  fs.copyFileSync(path.join(dir, 'speech.mp3'), output, fs.constants.COPYFILE_EXCL)
}
