// A simulated person in front of a simulated webcam: strokes and everyday movements, as body landmarks with a lens, shake and a frame rate.
const min = Math.min, max = Math.max, sin = Math.sin, cos = Math.cos
export const seeded = n => () => ((n = n * 16807 % 2147483647) / 2147483647)
const RD = { R: [.08, -.28, .3], L: [-.04, -.27, .32], turn: 0 }
// Keys: [seconds from contact, right hand, left hand, shoulder turn]. Hands in metres from the middle of the shoulders: right, up, toward the camera.
const S = {
  fh: [[-.8, RD.R, RD.L, 0], [-.42, [.55, .02, -.15], [-.1, -.1, .42], .9], [-.17, [.6, -.28, -.2], [-.15, -.1, .4], .8], [0, [.44, -.14, .48], [-.25, -.15, .15], .15], [.07, [.12, 0, .6], [-.28, -.2, .1], -.1], [.22, [-.36, .2, .28], [-.25, -.2, .12], -.4], [.75, RD.R, RD.L, 0]],
  fhTop: [[-.8, RD.R, RD.L, 0], [-.42, [.52, .05, -.15], [-.1, -.1, .42], .9], [-.17, [.55, -.5, -.15], [-.15, -.1, .4], .8], [0, [.42, -.12, .46], [-.25, -.15, .15], .15], [.08, [.2, .28, .5], [-.28, -.2, .1], -.1], [.24, [-.25, .4, .2], [-.25, -.2, .12], -.4], [.8, RD.R, RD.L, 0]],
  fhFlat: [[-.8, RD.R, RD.L, 0], [-.42, [.55, .02, -.15], [-.1, -.1, .42], .9], [-.17, [.6, -.18, -.2], [-.15, -.1, .4], .8], [0, [.44, -.14, .48], [-.25, -.15, .15], .15], [.07, [.12, -.1, .6], [-.28, -.2, .1], -.1], [.22, [-.36, .04, .28], [-.25, -.2, .12], -.4], [.75, RD.R, RD.L, 0]],
  // From slow motion of Nadal: the hand falls to the knee, comes up beside the body and whips over the head on the same side.
  fhHeavy: [[-.8, RD.R, RD.L, 0], [-.45, [.42, -.02, -.1], [-.1, -.05, .42], .9], [-.17, [.3, -.6, -.1], [-.2, -.05, .4], .7], [0, [.46, -.1, .42], [-.28, -.15, .15], .15], [.08, [.34, .26, .42], [-.28, -.22, .1], -.05], [.2, [.12, .46, .12], [-.25, -.22, .12], -.2], [.38, [-.04, .4, -.02], [-.25, -.2, .12], -.25], [.95, RD.R, RD.L, 0]],
  bhFlat: [[-.8, RD.R, RD.L, 0], [-.42, [-.42, 0, .05], [-.5, .02, 0], -.9], [-.17, [-.46, -.18, 0], [-.55, -.16, -.03], -.85], [0, [-.26, -.14, .5], [-.36, -.13, .46], -.2], [.08, [.06, -.08, .6], [-.05, -.07, .56], .05], [.23, [.4, .06, .25], [.28, .07, .22], .4], [.75, RD.R, RD.L, 0]],
  bhHeavy: [[-.8, RD.R, RD.L, 0], [-.45, [-.36, 0, .05], [-.45, .02, 0], -.9], [-.17, [-.3, -.6, .02], [-.4, -.56, -.02], -.8], [0, [-.26, -.1, .46], [-.36, -.08, .42], -.2], [.08, [-.08, .22, .48], [-.18, .24, .44], .05], [.22, [.2, .42, .15], [.08, .42, .12], .35], [.8, RD.R, RD.L, 0]],
  fhSlice: [[-.8, RD.R, RD.L, 0], [-.4, [.5, .3, -.1], [-.1, -.05, .42], .9], [-.16, [.55, .26, -.05], [-.12, -.1, .4], .8], [0, [.4, -.08, .5], [-.2, -.15, .2], .2], [.09, [.08, -.34, .6], [-.25, -.2, .12], 0], [.24, [-.25, -.4, .4], [-.25, -.2, .12], -.2], [.8, RD.R, RD.L, 0]],
  fhDrop: [[-.8, RD.R, RD.L, 0], [-.42, [.44, .18, 0], [-.1, -.08, .4], .6], [-.18, [.46, .15, .05], [-.12, -.1, .38], .55], [0, [.34, .0, .42], [-.15, -.15, .3], .3], [.1, [.24, -.14, .48], [-.15, -.2, .25], .2], [.35, [.22, -.17, .46], [-.15, -.2, .25], .15], [.9, RD.R, RD.L, 0]],
  bh: [[-.8, RD.R, RD.L, 0], [-.42, [-.42, 0, .05], [-.5, .02, 0], -.9], [-.17, [-.46, -.28, 0], [-.55, -.26, -.03], -.85], [0, [-.26, -.14, .5], [-.36, -.13, .46], -.2], [.08, [.06, .02, .6], [-.05, .03, .56], .05], [.23, [.4, .24, .25], [.28, .25, .22], .4], [.75, RD.R, RD.L, 0]],
  bhOne: [[-.8, RD.R, RD.L, 0], [-.42, [-.4, .08, .02], [-.42, .1, -.02], -1], [-.17, [-.44, -.28, 0], [-.4, -.05, -.05], -.95], [0, [-.2, -.1, .55], [-.4, -.12, -.1], -.5], [.09, [.18, .14, .6], [-.42, -.12, -.15], -.3], [.25, [.55, .4, .15], [-.45, -.12, -.2], -.1], [.8, RD.R, RD.L, 0]],
  bhSlice: [[-.8, RD.R, RD.L, 0], [-.4, [-.34, .28, .02], [-.38, .22, 0], -.9], [-.16, [-.38, .26, .05], [-.38, .1, 0], -.85], [0, [-.18, -.06, .52], [-.4, -.05, -.1], -.5], [.09, [.14, -.3, .6], [-.42, -.1, -.15], -.4], [.24, [.42, -.36, .4], [-.42, -.12, -.15], -.2], [.8, RD.R, RD.L, 0]],
  bhDrop: [[-.8, RD.R, RD.L, 0], [-.42, [-.3, .17, .08], [-.3, .12, .05], -.7], [-.18, [-.32, .15, .1], [-.32, .05, .05], -.65], [0, [-.18, 0, .44], [-.35, -.1, .05], -.45], [.1, [-.06, -.14, .5], [-.35, -.12, .05], -.35], [.35, [-.04, -.17, .48], [-.35, -.14, .05], -.3], [.9, RD.R, RD.L, 0]],
  fhLob: [[-.8, RD.R, RD.L, 0], [-.42, [.45, -.3, 0], [-.1, -.1, .4], .7], [-.18, [.42, -.55, .1], [-.12, -.12, .38], .6], [0, [.36, -.3, .42], [-.2, -.15, .2], .2], [.14, [.28, .16, .5], [-.22, -.2, .15], 0], [.34, [.18, .4, .35], [-.22, -.2, .15], 0], [.95, RD.R, RD.L, 0]],
  fhVolley: [[-.6, RD.R, RD.L, 0], [-.2, [.36, .08, .16], [-.1, -.1, .4], .3], [0, [.33, .04, .5], [-.15, -.12, .35], .2], [.12, [.28, .0, .56], [-.15, -.14, .3], .15], [.5, RD.R, RD.L, 0]],
  bhVolley: [[-.6, RD.R, RD.L, 0], [-.2, [-.24, .1, .16], [-.26, .08, .1], -.4], [0, [-.2, .03, .52], [-.3, .02, .05], -.3], [.12, [-.12, -.02, .56], [-.32, 0, 0], -.25], [.5, RD.R, RD.L, 0]],
  smash: [[-.9, RD.R, RD.L, 0], [-.5, [.3, .3, -.1], [-.12, .5, .25], .7], [-.2, [.25, .4, -.2], [-.1, .45, .25], .7], [0, [.14, .68, .2], [-.2, .1, .2], .1], [.12, [.02, .2, .55], [-.2, -.1, .2], -.2], [.28, [-.25, -.35, .35], [-.2, -.15, .15], -.4], [.9, RD.R, RD.L, 0]],
  serve: [[-1.6, RD.R, RD.L, 0], [-1.3, [.2, -.35, .1], [-.1, -.35, .35], .4], [-.95, [.4, -.2, -.15], [-.1, .5, .25], .8], [-.4, [.35, .3, -.15], [-.08, .62, .2], .9], [-.14, [.25, .2, -.3], [-.15, .2, .2], .5], [0, [.12, .7, .2], [-.2, -.05, .2], .05], [.12, [-.02, .15, .55], [-.2, -.15, .15], -.3], [.28, [-.3, -.4, .3], [-.2, -.2, .1], -.5], [1, RD.R, RD.L, 0]],
  chip: [[-.5, RD.R, RD.L, 0], [-.2, [.4, .08, .12], [-.1, -.1, .4], .4], [0, [.34, .0, .46], [-.15, -.12, .35], .25], [.14, [.24, -.05, .52], [-.15, -.14, .3], .15], [.6, RD.R, RD.L, 0]],
}
export const STROKES = Object.keys(S)
/** Smooth through the keys, like a limb: no corners, no stops. */
function along(K, t) {
  if (t <= K[0][0]) return K[0].slice(1); if (t >= K.at(-1)[0]) return K.at(-1).slice(1)
  let i = 0; while (K[i + 1][0] < t) i++; const a = K[i], b = K[i + 1], p = K[max(0, i - 1)], q = K[min(K.length - 1, i + 2)], h = b[0] - a[0], u = (t - a[0]) / h
  const one = (P, A, B, Q) => { const m0 = i ? (B - P) / (b[0] - p[0]) * h : 0, m1 = i + 2 < K.length ? (Q - A) / (q[0] - a[0]) * h : 0, u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * A + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * B + (u3 - u2) * m1 }
  return [1, 2, 3].map(k => Array.isArray(a[k]) ? a[k].map((_, c) => one(p[k][c], a[k][c], b[k][c], q[k][c])) : one(p[k], a[k], b[k], q[k]))
}
/** A stroke as people really prepare it, never twice the same: a unit turn, a loop up and behind the body, the drop, sometimes a wait. Returns its keys; the forward swing starts at -.2. */
export function looped(r, side) {
  const g = (a, b) => a + (b - a) * r(), s = side === 'fh' ? 1 : -1, wait = r() < .4 ? g(.1, .6) : 0, quick = g(.22, .5), out = g(.38, .62), hi = g(-.1, .42), back = g(-.32, .02), low = g(-.5, -.15), behind = g(.12, .5), turn = g(.35, 1.25), end = -.2 - wait
  const L = side === 'fh' ? [g(-.2, .1), g(-.15, 0), .4] : null, lh = R => L || [R[0] - .1, R[1], R[2] - .03], c = (x, y, z) => [s * x, y, z], A = c(out * .8, hi * .7, .12), B = c(out, hi, (.12 + back) / 2), C = c(behind, g(-.1, hi * .8), back), D = c(out * .9, low, back + .05)
  const X = c(.4, -.12, .48), Y = c(.05, .05, .6), Z = c(-.36, .2, .28), K = [[-3, RD.R, RD.L, 0], [end - quick * 1.6, RD.R, RD.L, 0], [end - quick, A, lh(A), s * turn * .6], [end - quick * .55, B, lh(B), s * turn], [end - quick * .22, C, lh(C), s * turn], [end, D, lh(D), s * turn]]
  if (wait) K.push([-.2, [D[0] + s * .01, D[1] - .02, D[2]], lh(D), s * turn])
  K.push([0, X, L ? [-.25, -.15, .15] : lh(X), s * .15], [.08, Y, L ? [-.28, -.2, .1] : lh(Y), -s * .1], [.24, Z, L ? [-.25, -.2, .12] : lh(Z), -s * .4], [.8, RD.R, RD.L, 0]); return K
}
export const keyed = (K, t) => { const [R, L, turn] = along(K, t); return { ...R0(), R, L, turn, low: .05 } }
const R0 = () => ({ R: RD.R, L: RD.L, turn: 0, x: 0, z: 0, lean: 0, low: 0, air: 0 }), st = (a, b, x) => { x = min(1, max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x) }, hump = (a, b, c, d, x) => st(a, b, x) * (1 - st(c, d, x))
/** Everyday movements: none of these is a stroke. */
export const IDLE = {
  still: () => R0(), sway: t => ({ ...R0(), x: .14 * sin(t * 3.2) }), bounce: t => ({ ...R0(), low: .05 + .05 * sin(t * 9) }),
  split: t => ({ ...R0(), low: .1 * hump(-.25, -.1, -.08, 0, t) + .08 * hump(.25, .3, .35, .6, t), air: t > 0 && t < .26 ? .09 * 4 * (t / .26) * (1 - t / .26) : 0 }),
  shuffle: t => ({ ...R0(), x: .8 * st(-.4, .4, t) }), lean: t => ({ ...R0(), lean: .4 * hump(-.4, 0, .6, 1, t) }), crouch: t => ({ ...R0(), low: .3 * hump(-.4, 0, .5, 1, t) }), closer: t => ({ ...R0(), z: .6 * st(-.6, .3, t) }),
  twirl: t => ({ ...R0(), R: [.08 + .05 * sin(t * 8), -.28 + .04 * cos(t * 8), .3] }),
  takeback: t => { const [R, L, turn] = along([[-.5, RD.R, RD.L, 0], [-.12, [.55, .02, -.15], [-.1, -.1, .42], .9], [1.4, [.56, 0, -.15], [-.1, -.1, .42], .9]], t); return { ...R0(), R, L, turn } },
  takebackBh: t => { const [R, L, turn] = along([[-.5, RD.R, RD.L, 0], [-.12, [-.42, 0, .05], [-.5, .02, 0], -.9], [1.4, [-.43, -.02, .05], [-.5, 0, 0], -.9]], t); return { ...R0(), R, L, turn } },
  wipe: t => { const [R, L, turn] = along([[-.5, RD.R, RD.L, 0], [0, [.1, .16, .2], RD.L, 0], [.3, [-.02, .18, .2], RD.L, 0], [.8, RD.R, RD.L, 0]], t); return { ...R0(), R, L, turn } },
  dropArms: t => { const [R, L, turn] = along([[-.4, RD.R, RD.L, 0], [.1, [.28, -.55, .05], [-.28, -.55, .05], 0], [1, [.28, -.55, .05], [-.28, -.55, .05], 0]], t); return { ...R0(), R, L, turn } },
  raiseArms: t => { const [R, L, turn] = along([[-1, [.28, -.55, .05], [-.28, -.55, .05], 0], [-.6, [.28, -.55, .05], [-.28, -.55, .05], 0], [-.1, RD.R, RD.L, 0], [1, RD.R, RD.L, 0]], t); return { ...R0(), R, L, turn } },
}
/** The same stroke sent another way: the hand leaves the ball further out (way 1, toward the racquet side) or further across (-1). */
const sent = (K, way) => K.map(([t, R, ...r]) => [t, t < 0 || t > .5 ? R : [R[0] + way * (t === 0 ? .1 : t < .2 ? .26 : .3), R[1], R[2]], ...r])
export function pose(kind, t, { tempo = 1, big = 1, way = 0 } = {}) {
  if (IDLE[kind]) return IDLE[kind](t); const [R, L, turn] = along(way ? sent(S[kind], way) : S[kind], t * tempo), g = (p, r) => p.map((v, i) => r[i] + (v - r[i]) * big)
  return { ...R0(), R: g(R, RD.R), L: g(L, RD.L), turn: turn * big, low: .06 }
}
/** What the body tracker would report. Turned for a forehand (turn > 0) the racquet shoulder goes back, away from the camera; for a backhand it comes toward it. dist: metres to the camera. shake: metres of jitter. */
export function shoot(p, { dist = 2.2, shake = .006, rnd = Math.random, lefty = false, feet = true, cut = 1, depth = .8 } = {}) {
  const f = lefty ? -1 : 1, lm = Array.from({ length: 33 }, () => ({ x: .5, y: .5, z: 0, visibility: 1 })), g = () => (rnd() + rnd() + rnd() - 1.5) * 1.15
  const tip = Math.asin(min(1, p.lean / .5)), hip = .95 - p.low + p.air, top = hip + .5 * cos(tip), c = cos(p.turn), n = -sin(p.turn), wide = (w, y, z) => [w * c, y, z + w * n]
  const at = (i, [x, y, z], k = 1) => { const d = dist - p.z - z, j = shake * k; lm[lefty && i > 10 ? (i % 2 ? i + 1 : i - 1) : i] = { x: .5 - ((x + p.x) * f + g() * j) / d * .83, y: .5 - (y + g() * j - 1.12) / d * 1.107, z: -(z * depth + g() * j * 3) / d * .83, visibility: 1 } }
  { const a = p.hy || 0, b = p.hp || 0, q = p.hr || 0, m = [0, top + .22, p.lean - .02], turned = (x, y, z) => { [x, y] = [x * cos(q) + y * sin(q), y * cos(q) - x * sin(q)]; [y, z] = [y * cos(b) + z * sin(b), z * cos(b) - y * sin(b)]; [x, z] = [x * cos(a) + z * sin(a), z * cos(a) - x * sin(a)]; return [m[0] + x, m[1] + y, m[2] + z] }, [r, l] = lefty ? [7, 8] : [8, 7]; at(0, turned(0, 0, .1)); at(r, turned(.075, .02, 0)); at(l, turned(-.075, .02, 0)) } at(12, wide(.185, top, p.lean)); at(11, wide(-.185, top, p.lean)); at(24, wide(.13, hip, 0)); at(23, wide(-.13, hip, 0))
  const hand = (h, sh, el, wr) => { const w = [h[0], top + h[1], p.lean + h[2]], s = [sh * c, top, p.lean + sh * n]; at(el, s.map((v, i) => (v + w[i]) / 2 - (i === 1 ? .09 : 0))); at(wr, w, 1.4) }; hand(p.R, .185, 14, 16); hand(p.L, -.185, 13, 15)
  for (const [i, x] of [[26, .16], [25, -.16]]) at(i, [x, hip * .52, .06]); for (const [i, x] of [[28, .2], [27, -.2]]) { at(i, [x, .08 + p.air, 0]); if (!feet) lm[i].visibility = .1 }
  return lm
}
