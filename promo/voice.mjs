// Explicit opt-in only. Node 22+, load credentials with --env-file.
import fs from 'node:fs'
const voices = {
  Roger: 'CwhRBWXzGAHq8TQ4Fs17',
  River: 'SAz9YHcvj6GT2YYXdXww',
  Chris: 'iP95p4xoKVk53GoZ742B',
}
const dir = process.env.T
const headers = {
  'xi-api-key': process.env.ELEVENLABS_API_KEY,
  'Content-Type': 'application/json',
}
async function call(path, body) {
  const r = await fetch('https://api.elevenlabs.io/v1/' + path, {
    headers,
    redirect: 'error',
    ...(body && { method: 'POST', body: JSON.stringify(body) }),
  })
  const data = await r.json()
  if (!r.ok) throw Error('Stop. HTTP ' + r.status + ' ' + data.detail?.status)
  return data
}
const script = fs
  .readFileSync('script.md', 'utf8')
  .split('\n')
  .filter((s) => s.startsWith('> '))
  .map((s) => s.slice(2))
  .join('\n\n')
const mode = process.argv[2]
if (!dir || !['test', 'full'].includes(mode))
  throw Error('Choose test or full, set T to scratch dir.')
for (const name of mode === 'test' ? Object.keys(voices) : ['River']) {
  const text =
    mode === 'test' ? 'Ten minutes to spare. Is it worth watching?' : script
  const base = dir + '/' + (mode === 'test' ? name : 'speech')
  if (!text || fs.existsSync(base + '.mp3'))
    throw Error('Empty text or already rendered')
  const { tier, character_count, character_limit } =
    await call('user/subscription')
  if (
    tier !== 'free' ||
    character_count + text.length * 2 > Math.min(character_limit, 10000)
  )
    throw Error('Stop. Check free quota.')
  const result = await call(
    'text-to-speech/' + voices[name] + '/with-timestamps',
    {
      text,
      model_id: 'eleven_multilingual_v2',
      voice_settings: { stability: 0.5, similarity_boost: 0.75, speed: 0.84 },
    },
  )
  fs.writeFileSync(base + '.mp3', Buffer.from(result.audio_base64, 'base64'))
  fs.writeFileSync(base + '.json', JSON.stringify(result.alignment))
  console.log(
    name,
    text.length,
    result.alignment.character_end_times_seconds.at(-1),
  )
}
console.log(
  'Credits on account used:',
  (await call('user/subscription')).character_count,
)
