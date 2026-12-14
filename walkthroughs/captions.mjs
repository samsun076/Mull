// The storyboards are the single source for both the burn-in and its sidecar.
import fs from 'node:fs'

const seconds = (s) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3))
const films = {}
for (const slug of ['decide', 'talk-to-it']) {
  const board = fs.readFileSync(process.argv[2] + '/' + slug + '/storyboard.md', 'utf8')
  const cues = [...board.matchAll(/^\| (\d\d:\d\d)–(\d\d:\d\d) \| (.+?) \|/gm)]
  let last = 0
  const captions = []
  const vtt = cues.map(([, start, end, words]) => {
    if (seconds(start) !== last || seconds(end) <= last) throw Error('Check timing at ' + start)
    captions.push([last, words])
    last = seconds(end)
    return '00:' + start + '.000 --> 00:' + end + '.000\n' + words.replaceAll('**', '')
  })
  if (last < 60 || last > 120) throw Error('Check duration: ' + slug)
  fs.writeFileSync(process.env.OUT + '/' + slug + '.vtt', 'WEBVTT\n\n' + vtt.join('\n\n') + '\n')
  films[slug] = { captions, duration: last }
}
fs.writeFileSync('timing.json', JSON.stringify(films))
