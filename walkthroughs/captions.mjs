// The storyboards supply George's exact script, the burn-in, and the WebVTT cues.
import fs from 'node:fs'

const seconds = (s) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3))
const stamp = (t) => new Date(t * 1000).toISOString().slice(11, 23)
const films = {}
for (const slug of ['worth-it', 'talk-to-it']) {
  const board = fs.readFileSync(process.argv[2] + '/' + slug + '/storyboard.md', 'utf8')
  const cues = [...board.matchAll(/^\| ([\d.:]+)–([\d.:]+) \| (.+?) \| (George|NASA|Edit|Credits) \|/gm)]
  let last = 0
  const captions = []
  const voice = []
  const vtt = cues.map(([, from, to, words, source]) => {
    const start = seconds(from)
    last = check(last, start, seconds(to))
    captions.push([start, words, source])
    const plain = words.replaceAll('**', '')
    if (source === 'George') voice.push('> ' + plain)
    const cue = source === 'NASA' ? '<v Jessica Vos>' + plain + '</v>' : plain
    return stamp(start) + ' --> ' + stamp(last) + '\n' + cue
  })
  if (last < 60 || last > 120 || captions.at(-1)[2] !== 'Credits') throw Error('Check duration: ' + slug)
  const dir = process.env.T + '/' + slug
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(dir + '/script.md', voice.join('\n\n') + '\n')
  fs.writeFileSync(slug + '.vtt', 'WEBVTT\n\n' + vtt.join('\n\n') + '\n')
  films[slug] = { captions, duration: last }
}
fs.writeFileSync('timing.json', JSON.stringify(films))

function check(last, start, end) {
  if (start !== last || end <= last) throw Error('Check timing at ' + start)
  return end
}
