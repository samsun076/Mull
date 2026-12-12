// Map CDP timestamps to edit frames. Gaps are intentional holds on the last sample.
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
const root = process.env.T
if (!root) throw Error('Set T to the private recording directory')
fs.mkdirSync('public', { recursive: true })
const takes = {}
function still(frame, name) {
  fs.copyFileSync(root + '/' + name, 'public/' + name.replace('/', '-'))
  takes[frame] = name.replace('/', '-')
}
function take(name, from, to, start, end) {
  const events = JSON.parse(fs.readFileSync(root + '/' + name + '/events.json'))
  for (let f = from; f < to; f++) {
    const ms = start + ((end - start) * (f - from)) / (to - from)
    const id = (events.findLast((e) => e[0] <= ms) ?? events[0])[1]
    still(f, name + '/' + id + '.jpg')
  }
}
take('add', 480, 520, 0, 475)
take('add', 520, 565, 520, 2400)
take('add', 565, 580, 2435, 2935)
take('hub', 580, 604, 40, 5000)
for (let i = 0; i <= 16; i++) still(604 + i * 4, 'step' + i + '.png')
take('read', 672, 760, 0, 2550)
still(760, 'worth.png')
still(995, 'play/1.jpg')
fs.mkdirSync('public/clip', { recursive: true })
execFileSync('ffmpeg', [
  '-loglevel',
  'error',
  '-y',
  '-ss',
  '1342',
  '-i',
  root + '/talk.mp4',
  '-vf',
  'fps=30,scale=1440:-2',
  '-frames:v',
  '190',
  '-q:v',
  '2',
  'public/clip/%d.jpg',
])
for (let i = 0; i < 160; i++)
  takes[1006 + i] =
    'clip/' + (1 + i + Math.round(24 * Math.min(1, i / 88))) + '.jpg'
take('ask', 1166, 1210, 0, 490)
take('ask', 1210, 1310, 510, 4120)
take('ask', 1310, 1320, 4186, 4500)
take('ask', 1320, 1370, 5730, 7330)
still(1370, 'answer.png')
still(1449, 'hover.png')
still(1475, 'answer.png')
still(1525, 'keep/4.jpg')
still(1578, 'kept.png')
fs.writeFileSync('takes.json', JSON.stringify(takes))
