// Four invented championships, each in a real city on its usual surface. Dimensions are metres.
// when: UTC instants of a real session day, used to work out where the sun actually is.
export const SLAMS = [
  {
    id: 'ao', name: 'Southern Slam', arena: 'River Arena', low: 22, city: 'Melbourne', lang: 'en', surface: 'Hard court', board: ['MELBOURNE', 'SOUTHERN SLAM'], ground: 'MELBOURNE',
    lat: -37.8216, lon: 144.9785, when: { morning: '2026-01-25T00:30Z', evening: '2026-01-25T06:45Z' },
    surf: { e: .75, mu: .58 }, kind: 0, inner: '#2673a8', outer: '#2f9ad2', line: '#ffffff', accent: '#1f9be0',
    wall: '#2b3035', tone: '#6d7378', seat: '#1f4f8c', fascia: '#24292e', hx: 11.5, hz: 20.5, r: 7.5, wallH: 1.35,
    tiers: [{ rows: 23, d: .84, h: .36, gap: 0 }, { rows: 15, d: .82, h: .5, gap: 2.6 }],
    roof: { kind: 'slide', color: '#d9dee2', under: '#59636b', open: [17, 25], h: 5 }, kit: '#7fd0f0',
  },
  {
    id: 'rg', name: 'Seine Clay Championships', arena: 'Court des Roses', city: 'Paris', lang: 'fr', surface: 'Clay', board: ['PARIS', 'SEINE CLAY CHAMPIONSHIPS'],
    motto: { west: '« PATIENCE WINS THE LONGEST POINT »', east: '« LA PATIENCE GAGNE LE PLUS LONG POINT »' },
    lat: 48.8472, lon: 2.2492, when: { morning: '2026-06-04T09:00Z', evening: '2026-06-04T16:15Z' },
    surf: { e: .82, mu: .78 }, kind: 1, inner: '#a9532f', outer: '#a9532f', line: '#f6eee4', accent: '#d9622f',
    wall: '#17382b', tone: '#aaa79f', seat: '#b99a6b', fascia: '#cfc9bf', hx: 12.5, hz: 21, r: 2.2, wallH: 1.2,
    tiers: [{ rows: 24, d: .84, h: .37, gap: 0 }, { rows: 15, d: .84, h: .6, gap: 4.2 }],
    roof: { kind: 'wings', color: '#e6dfd3', under: '#bfb3a4', open: [31, 42], h: 2.4 }, kit: '#ece4d4', boxes: '#8f8d87', flowers: true, pavilion: true,
  },
  {
    id: 'wim', name: 'London Grass Championships', arena: 'The Main Court', az: -150, low: 34, city: 'London', lang: 'en', surface: 'Grass', board: ['', ''],
    lat: 51.4338, lon: -.2140, when: { morning: '2026-07-08T11:30Z', evening: '2026-07-08T16:00Z' },
    surf: { e: .69, mu: .43 }, kind: 2, inner: '#465f2a', outer: '#415927', line: '#fbfbf4', accent: '#3f7d46',
    wall: '#12271c', tone: '#4a5750', seat: '#174b33', fascia: '#1a2a22', hx: 11, hz: 19.5, r: 4, wallH: 1.2,
    tiers: [{ rows: 16, d: .8, h: .33, gap: 0 }, { rows: 19, d: .8, h: .44, gap: 2.0 }],
    roof: { kind: 'fold', color: '#eef0ee', under: '#101a15', rim: '#77827b', open: [19, 28], h: 3 }, kit: '#1f2f55', white: true, royal: true,
  },
  {
    id: 'uso', name: 'New York Hardcourt Open', arena: 'Liberty Stadium', az: -150, low: 35, city: 'New York', lang: 'en', surface: 'Hard court', board: ['NEW YORK', 'NEW YORK HARDCOURT OPEN'], ground: 'NEW YORK',
    lat: 40.7499, lon: -73.8470, when: { morning: '2026-09-03T15:30Z', evening: '2026-09-03T21:00Z' },
    surf: { e: .76, mu: .6 }, kind: 0, inner: '#2d4f94', outer: '#4b7a4a', line: '#ffffff', accent: '#3c78e0',
    wall: '#1a3d7a', tone: '#b3a78f', seat: '#1f3158', seatTop: '#2a62c8', fascia: '#9c5640', hx: 12.5, hz: 20.5, r: 9, chamfer: true, wallH: 1.3,
    tiers: [{ rows: 19, d: .84, h: .34, gap: 0 }, { rows: 10, d: .84, h: .5, gap: 4.6 }, { rows: 24, d: .8, h: .58, gap: 2.4 }],
    roof: { kind: 'octagon', color: '#eceff1', under: '#aab1b8', open: [34, 42], h: 9 }, kit: '#1f4fa8',
  },
]
/** Solar azimuth (clockwise from north) and elevation, degrees. */
export function sunAt(lat, lon, date) {
  const r = Math.PI / 180, n = date / 864e5 + 2440587.5 - 2451545, g = (357.529 + .98560028 * n) * r, q = 280.459 + .98564736 * n
  const L = (q + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * r, e = (23.439 - 3.6e-7 * n) * r, ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L))
  const ha = ((18.697374558 + 24.06570982441908 * n) * 15 + lon) * r - ra, el = Math.asin(Math.sin(lat * r) * Math.sin(dec) + Math.cos(lat * r) * Math.cos(dec) * Math.cos(ha))
  const az = Math.atan2(-Math.sin(ha), Math.tan(dec) * Math.cos(lat * r) - Math.sin(lat * r) * Math.cos(ha))
  return { az: ((az / r) % 360 + 360) % 360, el: el / r }
}
/** The last hour of sun: low over the far left corner, where it really does set in Paris and London in summer. It is held just high enough to clear the stands. */
const lowSun = (s, later) => ({ ...s, session: 'evening', sky: { top: '#2560b4', horizon: '#dccfbd', sun: '#ffeace', az: (s.az || -138) + later * .002, el: (s.low || 26.5) - later * .0004, clouds: s.id === 'wim' ? .46 : .36, night: false }, key: 8.2, env: .85, fill: 1.4, haze: .0014, air: .00075, glare: .2, exposure: ({ ao: .78, wim: .78, uso: .94 }[s.id] || 1.05), grade: [.99, 1, 1.025], split: 1 })
/** The same court at a chosen session. All four main courts run close to north-south; the far end is north. */
export function atSession(s, session, later = 0) { // later: seconds since the session began
  if (session === 'night') return { ...s, session, sky: { top: '#040711', horizon: '#141c36', sun: '#ffffff', az: 0, el: 60, clouds: .3, night: true }, key: 1.4, env: .52, haze: .0013, air: .034, split: .5, exposure: ({ rg: .8, wim: .95, ao: .92 }[s.id] || 1), grade: s.id === 'rg' ? [1, .94, .9] : [.985, 1, 1.04] }
  if (session === 'evening') return lowSun(s, later)
  const p = sunAt(s.lat, s.lon, new Date(+new Date(s.when[session]) + later * 1000)), w = Math.max(0, Math.min(1, (44 - p.el) / 26)), mix = (a, b) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - w) + parseInt(b.slice(i, i + 2), 16) * w).toString(16).padStart(2, '0')).join('')
  return { ...s, session, sky: { top: mix('#2468b8', '#3a66a8'), horizon: mix('#b9d6ea', '#f0c391'), sun: mix('#fff4e2', '#ffc184'), az: 180 - p.az, el: p.el, clouds: s.id === 'wim' ? .5 : .34, night: false }, air: .0016, glare: .12, split: .35, key: 5.2 + w * .6, env: 1.15 + w * .2, haze: .0014 + w * .0009, exposure: ({ ao: .72, wim: .8, uso: .94 }[s.id] || 1.12) * (1 + w * .16), grade: [1 + w * .035, 1, 1.01 - w * .045] }
}
