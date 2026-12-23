// Records the umpires once with ElevenLabs and saves them as sound files, so playing never needs the key or uses credits.
// Put ELEVENLABS_API_KEY=... on its own line in .env.local (git-ignored), then: node scripts/voices.mjs [extra player names...]
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { slug, PHRASES } from '../src/umpire.js'
const key = process.env.ELEVENLABS_API_KEY || (existsSync('.env.local') ? readFileSync('.env.local', 'utf8') : '').match(/^ELEVENLABS_API_KEY=["']?([^"'\s]+)/m)?.[1]
if (!key) { console.error('No ELEVENLABS_API_KEY in .env.local'); process.exit(1) }
const api = (path, o = {}) => fetch('https://api.elevenlabs.io/v1/' + path, { ...o, headers: { 'xi-api-key': key, 'content-type': 'application/json' } })
const r = await api('voices'); if (!r.ok) { console.error('ElevenLabs said', r.status); process.exit(1) }
const { voices } = await r.json(), score = (v, g) => { const l = v.labels || {}; return (l.gender === g ? 9 : 0) + (/british|english/i.test(l.accent || '') ? 3 : 0) + (/middle/i.test(l.age || '') ? 2 : 0) + (/news|narrat|inform|announc/i.test(`${l.use_case} ${l.description} ${v.name}`) ? 1 : 0) }
const best = g => voices.filter(v => v.category !== 'cloned').sort((a, b) => score(b, g) - score(a, g))[0], dir = 'public/sound/ump', file = `${dir}/index.json`, index = JSON.parse(readFileSync(file, 'utf8')), names = ['Player', 'Nadal', ...process.argv.slice(2)]
let n = 0; const jobs = []
for (const [who, g] of [['f', 'female'], ['m', 'male']]) for (const lang of ['en', 'fr']) { const v = best(g), k = `${lang}-${who}`; index[k] ??= {}; mkdirSync(`${dir}/${k}`, { recursive: true }); for (const text of [...PHRASES[lang], ...names]) { const id = slug(text); if (!existsSync(`${dir}/${k}/${id}.mp3`)) jobs.push({ v, k, id, text, lang }); index[k][id] = 1 } }
console.log(`${jobs.length} lines to record, ${jobs.reduce((a, j) => a + j.text.length, 0)} characters`)
await Promise.all(Array.from({ length: 3 }, async () => { for (let j; j = jobs.shift();) {
  const q = await api(`text-to-speech/${j.v.voice_id}?output_format=mp3_44100_96`, { method: 'POST', body: JSON.stringify({ text: j.text, model_id: 'eleven_multilingual_v2', voice_settings: { stability: .62, similarity_boost: .8, style: .12, speed: .94 } }) })
  if (!q.ok) { console.error('failed:', j.text, q.status); delete index[j.k][j.id]; continue } writeFileSync(`${dir}/${j.k}/${j.id}.mp3`, Buffer.from(await q.arrayBuffer())); n++
} }))
writeFileSync(file, JSON.stringify(index)); console.log('recorded', n)
