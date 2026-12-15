// Read-only preflight. Load the promo key only in this process, using Node's --env-file.
import fs from 'node:fs'

const count = (film) =>
  fs
    .readFileSync(process.env.T + '/' + film + '/script.md', 'utf8')
    .split('\n')
    .filter((line) => line.startsWith('> '))
    .map((line) => line.slice(2))
    .join('\n\n').length
const perTake = [count('worth-it'), count('talk-to-it')]
const res = await fetch('https://api.elevenlabs.io/v1/user/subscription', {
  headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY },
  redirect: 'error',
})
if (!res.ok) throw Error('Stop. Quota check returned HTTP ' + res.status)
const { tier, character_count: used, character_limit: limit } = await res.json()
console.log({ tier, used, remaining: limit - used, perTake })
// Reserve both 102-character samples and two full reads per film (one possible retake).
if (tier !== 'free' || Math.min(limit, 10000) - used < 204 + 2 * (perTake[0] + perTake[1])) {
  throw Error('Stop. Check free quota before generating.')
}
