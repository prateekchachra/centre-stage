// A whole Grand Slam: 128 names, seven rounds. Everything but your own results follows from one number, so a draw saved in two lines is the same draw next week.
import { LEVELS } from './game.js'
export const ROUNDS = ['First round', 'Second round', 'Third round', 'Fourth round', 'Quarter-final', 'Semi-final', 'Final']
export const ME = 0
const { floor, min, max, exp, abs } = Math, lerp = (a, b, t) => a + (b - a) * t
/** Players nobody has heard of yet. */
const FIELD = `ESP Cabello Ibarra Montalvo Requena Solana Villalba Arroyo Quintana|FRA Aubert Besson Chevalier Delorme Fabre Girault Lemoine Marchand Renaudin|ITA Barbieri Colombo Fontana Galli Marchetti Ricci Serra Valenti|USA Bennett Calloway Dawson Ellison Hargrove Langford Mercer Prescott Whitaker Sutton|AUS Barlow Carmody Dunstan Harrigan Penrose Walsh|GBR Ashworth Bramley Fairburn Hollis Kendrick Thornbury|GER Brandt Eichner Falk Hartwig Lindner Vogel Winkler|ARG Bustos Ferreyra Ledesma Olmedo Peralta Quiroga|BRA Azevedo Barros Cardoso Moraes Teixeira|CZE Hruska Jelinek Kolar Marek Tichy|POL Adamczyk Baran Gorski Mazur Wrona|SRB Ilic Markovic Pavlovic Stankovic Radic|CRO Babic Horvat Juric Perkovic|GRE Galanis Laskaris Vlahos|SWE Bergstrom Dahl Ekman Lindqvist Nyberg|NOR Haugen Solberg|DEN Holm Kjaer Winther|NED Bakker Hoekstra Vermeer Visser|BEL Claes Lambrecht Peeters|SUI Ammann Frei Keller Zuber|AUT Gruber Pichler Steiner|JPN Fujita Hayashi Kimura Mori Takeda Yamane|KOR Baek Han Seo|CHN Gao Lin Shen Tang Xu|IND Bhatia Iyer Kapoor Menon Rao Sethi|KAZ Akhmet Suleimen|UKR Koval Melnyk Shevchuk|CAN Beaulieu Fraser Gagnon Tremblay|MEX Cordero Olvera Zamora|CHI Araya Fuentes|COL Cardona Ospina|RSA Botha Nkosi|EGY Farouk Nasser|MAR Alaoui Bennani|FIN Koskinen Laine|HUN Balogh Szabo|ROU Ionescu Munteanu Stoica|BUL Dimov Petkov|POR Nogueira Vaz|TUR Aydin Demir Yildiz|NZL McKenzie|SVK Hudak Kovac|SLO Kranjc Zupan|GEO Beridze|NGA Adeyemi Okafor`.split('|').flatMap(l => { const [c, ...n] = l.split(' '); return n.map(name => ({ name, from: c })) })
/** A small random number maker that always gives the same answers for the same question. */
const dice = (...k) => { let h = 2166136261; for (const v of k) { h = Math.imul(h ^ v, 16777619); h ^= h >>> 13 } return () => { h = h + 0x6d2b79f5 | 0; let t = Math.imul(h ^ h >>> 15, 1 | h); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
const shuffle = (a, r) => { for (let i = a.length - 1; i > 0; i--) { const j = floor(r() * (i + 1));[a[i], a[j]] = [a[j], a[i]] } return a }
const SCORES = { tiebreak: ['7-2', '7-3', '7-4', '7-5', '8-6', '9-7'], short: ['3-0', '3-1', '3-1', '4-2', '4-3'], full: ['6-1', '6-2', '6-3', '6-4', '6-4', '7-5', '7-6'] }
export const STYLES = {
  server: { note: 'Big serve', serve: 1.09 }, grinder: { note: 'Gets everything back', pace: .95, miss: .62, run: 1.06 }, attacker: { note: 'Hits hard and comes to the net', pace: 1.06, miss: 1.15, net: 1.8 }, artist: { note: 'Drop shots and angles', touch: .35, pace: .97 }, allround: { note: 'No obvious weakness' },
}
const KIT = ['#1fa39a', '#f0463a', '#2f7fe0', '#f2c230', '#f4f4f1', '#6d3fc0', '#1b8a4b', '#ff8a3d'], DARK = ['#1c2530', '#26303c', '#f3f3ef', '#20202a']
const LOOKS = { m: { faces: [0, 1, 2, 3, 4], hair: ['short', 'short', 'crop', 'curly', 'long', 'none'] }, f: { faces: [5, 6, 7, 8], hair: ['ponytail', 'ponytail', 'braid', 'bob', 'long'] } }
const HAIR = ['#1a110c', '#2b1a10', '#4a2f1c', '#8a5a2c', '#c79a55'], SKIN = ['#e6b795', '#e0ac8a', '#c98f68', '#b98258', '#8a5a3a', '#5e3b26']
/** The start of a run. `seed` fixes the whole draw. */
export const enter = ({ slam, tour = 'm', level = 'easy', mode = 'short', seed = floor(Math.random() * 2 ** 31) }) => ({ v: 1, slam, tour, level, mode, seed, round: 0, log: [], lost: false })
/** What was saved, or null if it is not a draw we can carry on with. */
export const mend = r => r && r.v === 1 && Number.isInteger(r.seed) && Number.isInteger(r.round) && r.round >= 0 && r.round <= 7 && [[LEVELS, r.level], [SCORES, r.mode], [LOOKS, r.tour]].every(([o, k]) => Object.hasOwn(o, k)) && ['ao', 'rg', 'wim', 'uso'].includes(r.slam) && Array.isArray(r.log) ? { ...r, lost: !!r.lost, log: r.log.slice(0, 7).map(String) } : null
/** Where the seeds stand: one and two can only meet in the final, the top four in the semi-finals, and so on. */
const lines = n => { let a = [1]; while (a.length < n) { const m = a.length * 2 + 1; a = a.flatMap(s => [s, m - s]) } return a }
const memo = new Map()
/** Everybody, by number. You are number 0. */
export function field(run) {
  const key = run.seed + run.tour; if (memo.has(key)) return memo.get(key)
  const r = dice(run.seed, 1), names = shuffle([...FIELD], r).slice(0, 127), P = [{ id: ME, me: true }]
  names.forEach((n, i) => { const seed = i < 32 ? i + 1 : 0; P.push({ id: i + 1, ...n, seed, power: seed ? 1 - seed * .014 : .46 - r() * .34 }) })
  // seeds on their lines, everybody else drawn from a hat; you start against somebody unseeded
  const order = lines(128), slots = order.map(s => s <= 32 ? s : null), open = []; slots.forEach((s, i) => { if (s === null) open.push(i) })
  const first = open.filter(i => slots[i ^ 1] === null), mine = first[floor(r() * first.length)], rest = shuffle(P.slice(33).map(p => p.id), r); slots[mine] = ME; for (const i of open) if (i !== mine) slots[i] = rest.pop()
  const out = { P, slots, mine }; memo.clear(); memo.set(key, out); return out
}
/** The draw as it stands: a list for each round, with who won wherever that is known. */
export function bracket(run) {
  const { P, slots } = field(run), rounds = [], known = run.lost ? 7 : run.round; let line = slots
  for (let r = 0; r < 7; r++) {
    const M = []; for (let i = 0; i < line.length; i += 2) {
      const a = line[i], b = line[i + 1], m = { a, b, w: null, s: '' }; M.push(m); if (a == null || b == null) continue
      if (a === ME || b === ME) { if (r < run.round) m.w = ME; else if (run.lost) m.w = a === ME ? b : a; m.s = run.log[r] || '' }
      else if (r < known) { const d = dice(run.seed, 7, r, i), p = 1 / (1 + exp((P[b].power - P[a].power) * 9)); m.w = d() < p ? a : b; m.s = SCORES[run.mode][floor(d() * SCORES[run.mode].length)] }
    }
    rounds.push(M); line = M.map(m => m.w)
  }
  return { P, rounds }
}
/** Whoever is across the net in the round you have reached (or were beaten in). */
export function rival(run, round = run.round) {
  if (round > 6) return null; const { P, rounds } = bracket(run), m = rounds[round].find(m => m.a === ME || m.b === ME); if (!m) return null
  const p = P[m.a === ME ? m.b : m.a]; if (!p) return null
  const r = dice(run.seed, 3, p.id), L = LOOKS[run.tour], of = a => a[floor(r() * a.length)], lefty = r() < .15, one = run.tour === 'm' && r() < .2, style = of(Object.keys(STYLES)), person = of(L.faces), tone = SKIN[(p.id * 7 + person) % SKIN.length], dark = tone === SKIN[4] || tone === SKIN[5]
  return { ...p, title: run.tour === 'f' ? 'Ms' : 'Mr', style, note: [p.seed ? `Seeded ${p.seed}` : 'Unseeded', lefty ? 'left-handed' : one ? 'one-handed backhand' : null, STYLES[style].note.toLowerCase()].filter(Boolean).join(', '),
    look: { person, skin: tone, hair: of(L.hair), hairColor: dark ? HAIR[0] : of(HAIR), top: of(['band', 'band', 'cap', 'none']), topColor: of(['#ffffff', '#1c2530', '#f0463a']), shirt: of(KIT), shorts: of(DARK), shoes: of(['#ffffff', '#f4f4f1', '#1c2530']), racquet: of(['#f0e02a', '#e02b2b', '#2b6fe0', '#1c1c1c']), frame: of(['apex', 'viento', 'forge']), lefty, backhand: one ? 'one' : 'two' } }
}
const STEP = ['easy', 'normal', 'hard'], START = { easy: -.35, normal: .55, hard: 1.35 }
/** How good they are: from a notch below your level in the first round to well above it in the final. Your own timing window never changes. */
export function form(run, round = run.round) {
  const d = START[run.level] + round / 6 * 1.25, i = max(0, min(1, floor(d))), A = LEVELS[STEP[i]], B = LEVELS[STEP[i + 1]], t = d - i, S = STYLES[rival(run, round)?.style] || {}, at = k => lerp(A[k], B[k], t)
  return { pace: A.pace.map((v, k) => lerp(v, B.pace[k], t) * (S.pace || 1)), serve: at('serve') * (S.serve || 1), run: at('run') * (S.run || 1), err: max(.25, at('err')), miss: max(.025, at('miss') * (S.miss || 1)), iq: max(.2, min(1, at('iq'))), net: S.net || 1, touch: S.touch || 0 }
}
/** Rounds move round the clock, and each Slam keeps its best light for the final. */
export const sessionOf = run => ['morning', 'evening', 'morning', 'evening', 'morning', run.slam === 'ao' || run.slam === 'uso' ? 'night' : 'evening', { ao: 'night', rg: 'evening', wim: 'evening', uso: 'evening' }[run.slam]][min(6, run.round)]
/** A match has finished: the run as it is now. */
export const played = (run, won, score) => ({ ...run, log: [...run.log, score], round: run.round + (won ? 1 : 0), lost: !won })
export const champion = run => run.round === 7
