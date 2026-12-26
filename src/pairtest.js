// A test, not part of the game: can one camera follow two people swinging, fast enough and without mixing them up?
import { Pair } from './pair.js'
const $ = s => document.querySelector(s), pair = new Pair($('canvas')), box = [...document.querySelectorAll('.one')].map(b => ({ cue: b.querySelector('.cue'), got: b.querySelector('.got'), num: b.querySelector('.num') }))
const TURNS = [['fh', null], [null, 'fh'], ['bh', null], [null, 'bh'], ['fh', 'fh'], ['bh', 'bh'], ['fh', 'bh']], WORD = { fh: 'Forehand', bh: 'Backhand' }
export const log = { events: [], asked: [0, 0], right: [0, 0], wrong: [0, 0], extra: [0, 0] }
let turn = -1, next = 0, open = [false, false]
pair.p.forEach((t, i) => t.onSwing = e => {
  const now = performance.now(); log.events.push({ i, type: e.type, wrong: !!e.wrong, power: +e.power.toFixed(2), at: now }); if (window.pairTest.free) return
  const cue = turn < 0 ? null : TURNS[turn % TURNS.length][i]; if (!cue) { log.extra[i]++; box[i].got.textContent = 'Read a swing while waiting'; return } if (!open[i]) return
  if (e.wrong) { log.wrong[i]++; box[i].got.textContent = `Read as a ${WORD[e.type].toLowerCase()}` } else { open[i] = false; log.right[i]++; box[i].got.textContent = `Got it: ${e.shot}, ${Math.round(e.power * 100)}% power` }
})
function step(now) {
  requestAnimationFrame(step); pair.draw()
  if (!window.pairTest.free) { if (!pair.ready && turn < 0) { box.forEach((b, i) => b.cue.textContent = pair.p[i].live ? 'Ready' : 'Step into view'); next = now + 2500 } else if (now > next) { turn++; next = now + 3500; const c = TURNS[turn % TURNS.length]; box.forEach((b, i) => { open[i] = !!c[i]; if (c[i]) log.asked[i]++; b.got.textContent = ''; b.cue.textContent = WORD[c[i]] || 'Wait'; pair.p[i].want = c[i] || 'fh' }) } }
  pair.p.forEach((t, i) => { box[i].num.textContent = `${log.right[i]} of ${log.asked[i]} swings read · ${log.wrong[i]} wrong side · ${log.extra[i]} while waiting · ${Math.round(t.lag * 1000)} ms delay · ${Math.round(t.rate)} readings a second${t.light ? ' (light model)' : ''}` })
}
export const go = async stream => { $('#err').textContent = 'Starting…'; try { await pair.start(stream); $('#hi').hidden = true; requestAnimationFrame(step) } catch (e) { $('#err').textContent = e.name === 'NotAllowedError' ? 'Camera access is blocked. Allow it from the camera icon in the address bar, then try again.' : `The camera could not start. (${e.message})` } }
$('button').onclick = () => go()
window.pairTest = { pair, log, go, free: false }
