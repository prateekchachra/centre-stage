import test from 'node:test'
import assert from 'node:assert/strict'
import { enter, bracket, field, rival, form, played, champion, mend, sessionOf, ME, ROUNDS } from '../src/draw.js'
const win = r => played(r, true, '3-1'), runs = Array.from({ length: 60 }, (_, i) => enter({ slam: ['ao', 'rg', 'wim', 'uso'][i % 4], tour: i % 2 ? 'f' : 'm', level: ['easy', 'normal', 'hard'][i % 3], seed: i * 7919 + 3 }))
test('128 different players, seeds kept apart, and an unseeded first opponent', () => {
  for (const r of runs) { const { P, slots } = field(r); assert.equal(new Set(slots).size, 128); assert.equal(new Set(P.slice(1).map(p => p.name)).size, 127); assert.ok(slots.indexOf(1) < 64 !== slots.indexOf(2) < 64); assert.equal(new Set([1, 2, 3, 4].map(s => slots.indexOf(s) >> 5)).size, 4); assert.equal(rival(r).seed, 0) }
})
test('a saved draw is the same draw later, and what has happened never changes', () => {
  for (let r of runs.slice(0, 12)) { let seen = []; for (let i = 0; i <= 7; i++) { const b = bracket(JSON.parse(JSON.stringify(r))); field(runs[40]); assert.deepEqual(bracket(r), b); seen.forEach((M, k) => assert.deepEqual(b.rounds[k], M)); seen = b.rounds.slice(0, i); for (let k = 0; k < 7; k++) assert.equal(b.rounds[k].every(m => m.w !== null), k < i); if (i < 7) r = win(r) } assert.ok(champion(r)); assert.equal(rival(r), null); assert.equal(bracket(r).rounds[6][0].w, ME) }
})
test('seven different opponents, each one there because they won', () => {
  for (let r of runs) { const met = []; for (let i = 0; i < 7; i++) { const o = rival(r); assert.ok(o && o.name && o.look); met.push(o.id); if (i) assert.ok(bracket(r).rounds[i - 1].some(m => m.w === o.id)); r = win(r) } assert.equal(new Set(met).size, 7) }
  const late = runs.map(r => { for (let i = 0; i < 6; i++) r = win(r); return rival(r) }); assert.ok(late.filter(o => o.seed && o.seed <= 8).length > 40, 'finals are mostly against top seeds')
})
test('losing ends your run and the others finish without you', () => { let r = win(win(runs[5])); const o = rival(r); r = played(r, false, '1-3'); const b = bracket(r); assert.ok(r.lost && !champion(r)); assert.ok(b.rounds.every(M => M.every(m => m.w !== null))); assert.equal(rival(r).id, o.id); assert.notEqual(b.rounds[6][0].w, ME) })
test('they get better every round, and your own window is left alone', () => {
  for (const base of runs) { const F = ROUNDS.map((_, i) => form({ ...base }, 0) && form(((r, n) => { while (n--) r = win(r); return r })(base, i))); for (const f of F) { for (const v of [...f.pace, f.serve, f.run, f.err, f.miss, f.iq]) assert.ok(Number.isFinite(v) && v > 0); assert.ok(!('window' in f) && !('assist' in f) && !('reach' in f)) } assert.ok(F[6].iq > F[0].iq && F[6].serve > F[0].serve * 1.05 && F[6].err < F[0].err) }
})
test('only a draw that makes sense is carried on', () => { assert.ok(mend(JSON.parse(JSON.stringify(win(runs[3]))))); for (const bad of [null, 5, {}, { ...runs[0], round: 9 }, { ...runs[0], slam: 'x' }, { ...runs[0], level: '__proto__' }, { ...runs[0], log: 3 }]) assert.equal(mend(bad), null); for (let i = 0; i < 7; i++) assert.ok(['morning', 'evening', 'night'].includes(sessionOf({ ...runs[0], round: i }))) })
