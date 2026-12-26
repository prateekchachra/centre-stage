import { Kid } from './habits.js'
import * as THREE from 'three'
import { LAMPS } from './glow.js'
import { playerSun } from './sun.js'
import { surf } from './surface.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { courtMaterial, skyMaterial } from './court.js'
import { netHeight } from './physics.js'
import { Human } from './human.js'
import { crowdMaterial, crowdU, crowdFlags } from './crowd.js'
export { crowdU }
const { PI, sin, cos, max, min, abs, hypot } = Math
let seed = 7
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
const pick = a => a[(rnd() * a.length) | 0]
const std = (color, roughness = .8, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...o })

/** Cast concrete from the baked tile. `uv` is in metres on everything swept round the bowl. */
function dressed(m, name, size, k) {
  const n = surf(name + '_n'), c = surf(name + '_c')
  m.onBeforeCompile = sh => {
    sh.uniforms.sN = n; sh.uniforms.sC = c
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vS;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS=uv;')
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vS; uniform sampler2D sN,sC; vec3 sq; float sB(vec2 p){ return texture2D(sC,p*.13+.2).g+texture2D(sC,p*.037).g; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n{ vec2 q=vS/${size.toFixed(2)}; sq=texture2D(sN,q).xyz; diffuseColor.rgb*=mix(vec3(1.),texture2D(sC,q).rgb*2.*sB(vS),${k.toFixed(2)})*mix(1.,sq.z,.8); }`)
      .replace('#include <normal_fragment_maps>', `{ vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition); vec3 r1=cross(sy,normal), r2=cross(normal,sx); float dt=dot(sx,r1); vec2 g=sq.xy*2.-1.; vec2 dh=-vec2(dot(dFdx(vS),g),dot(dFdy(vS),g)); normal=normalize(abs(dt)*normal-sign(dt)*(dh.x*r1+dh.y*r2)); }`)
  }
  m.customProgramCacheKey = () => 'dressed' + name + size + k; return m
}
// Rounded-rectangle ring at outward offset d. Straights keep their columns, corners fan out.
function ring(s, d, n = 9) {
  if (s.chamfer) n = 1
  const o = [], X = s.hx - s.r, Z = s.hz - s.r, R = s.r + d
  for (const [cx, cz, a0] of [[X, Z, 0], [-X, Z, PI / 2], [-X, -Z, PI], [X, -Z, PI * 1.5]])
    for (let i = 0; i <= n; i++) { const a = a0 + (i / n) * PI / 2; o.push([cx + cos(a) * R, cz + sin(a) * R]) }
  return o
}
/** Sweep a profile of [offset, height, shade] around the bowl; flat shaded, uv in metres. */
function sweep(s, prof, n = 9) {
  const pos = [], uv = [], col = [], idx = []
  for (let k = 0; k < prof.length - 1; k++) {
    const [d0, y0, c0 = 1] = prof[k], [d1, y1, c1 = c0] = prof[k + 1]
    const A = ring(s, d0, n), B = ring(s, d1, n); let u = 0
    for (let i = 0; i < A.length; i++) {
      const j = (i + 1) % A.length, b = pos.length / 3, l = hypot(A[j][0] - A[i][0], A[j][1] - A[i][1])
      pos.push(A[i][0], y0, A[i][1], A[j][0], y0, A[j][1], B[j][0], y1, B[j][1], B[i][0], y1, B[i][1])
      const h = hypot(d1 - d0, y1 - y0); uv.push(u, 0, u + l, 0, u + l, h, u, h); u += l
      for (const c of [c0, c0, c1, c1]) col.push(c, c, c)
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx); const f = g.toNonIndexed(); f.computeVertexNormals(); return f
}
export function textTex(draw, w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  t.redraw = f => { f(c.getContext('2d'), w, h); t.needsUpdate = true }; t.redraw(draw); return t
}
const F = (px, w = 700) => `${w} ${px}px "Avenir Next Condensed","Helvetica Neue",Arial,sans-serif`

// ---- spectators -------------------------------------------------------------------------------
const SKIN = ['#f0c9a8', '#e6b68f', '#d79f77', '#c08357', '#9a6240', '#6e432c', '#f3d2b8'], HAIRC = ['#17100c', '#2a1b12', '#4a2f1c', '#7a5331', '#b08a55', '#d6b77d', '#8d8a86', '#1b1b1f', '#2a1b12', '#3a2416', '#17100c', '#5b3a22', '#6b665f', '#b9b4ac']
function wardrobe(s) {
  const base = ['#f4f4f0', '#e9e9e4', '#dfe5ea', '#f7f3e8', '#1d2430', '#2b3442', '#59646f', '#8fb0cf', '#3e6ea5', '#c9b18a', '#b5443c', '#d98f86', '#6d8f5b', '#e2c65b', '#7d5a86']
  const a = s.id === 'ao' ? ['#f2d53a', '#2f8f4e', '#f7f7f7', '#7ec4ea'] : s.id === 'rg' ? ['#f5efe2', '#e7d3b1', '#c9683c', '#ffffff'] : s.id === 'wim' ? ['#ffffff', '#f3efe4', '#5a3a77', '#bcd3e8', '#1b2a44'] : ['#1f4fa8', '#ffffff', '#d23b3b', '#20242c']
  return [...base, ...a, ...a]
}
function crowd(s, seats, group, gl) {
  const C = new THREE.Color(), ward = wardrobe(s), mat = crowdMaterial(gl, s.sky.night), plane = new THREE.PlaneGeometry(1, 1, 1, 10)
  const sg = mergeGeometries([new THREE.BoxGeometry(.46, .05, .42).translate(0, -.09, -.12), new THREE.BoxGeometry(.46, .46, .05).translate(0, .16, .15)]), sm = std('#ffffff', .55), lowC = new THREE.Color(s.seat), topC = new THREE.Color(s.seatTop || s.seat)
  const bins = new Map()
  for (const q of seats) { const k = ((Math.atan2(q.z, q.x) + PI) / (2 * PI) * 12) | 0; (bins.get(k) || bins.set(k, []).get(k)).push(q) }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), U = new THREE.Vector3(0, 1, 0), S = new THREE.Vector3(1, 1, 1), P = new THREE.Vector3()
  let total = 0
  for (const l of bins.values()) {
    const full = l.filter(() => rnd() < .955), g = plane.clone(), im = new THREE.InstancedMesh(g, mat, full.length), st = new THREE.InstancedMesh(sg, sm, l.length)
    const at = { cShirt: 3, cSkin: 3, cPants: 3, cHair: 3, cAlt: 3, info: 4 }, buf = {}
    for (const n in at) buf[n] = new Float32Array(full.length * at[n])
    full.forEach((q, i) => {
      im.setMatrixAt(i, M.compose(P.set(q.x + (rnd() - .5) * .06, q.y + (rnd() - .5) * .07, q.z + (rnd() - .5) * .06), Q.identity(), S))
      const c = (n, h, v = .14, sat = 1) => { C.set(h); const gy = (C.r + C.g + C.b) / 3; C.lerp(new THREE.Color(gy, gy, gy), 1 - sat).multiplyScalar(1 - v / 2 + rnd() * v); buf[n].set([C.r, C.g, C.b], i * 3) }
      const v = (rnd() * 12) | 0
      c('cShirt', pick(ward), .2, .82); c('cAlt', rnd() < .5 ? '#f2f0ea' : pick(ward), .1, .7); c('cPants', pick(['#23304a', '#2d2f36', '#b5a684', '#cfcabd', '#47566b', '#1c1d21', '#6d6353'])); { const k = rnd() * SKIN.length | 0; c('cSkin', SKIN[k]); c('cHair', k === 3 || k === 4 || k === 5 ? pick(['#17100c', '#1b1b1f', '#231610', '#17100c', '#77736e']) : pick(HAIRC)) }
      if ([2, 5].includes(v)) c('cAlt', pick(['#e0d2b0', '#cdb98c', '#ece4d0', '#7a6448'])); if ([3, 7, 11].includes(v)) c('cAlt', pick(['#ecece6', '#1d2a44', s.accent, '#2a2a2c', '#7a2f2a']))
      buf.info.set([q.yaw + (rnd() - .5) * .35, rnd(), v, rnd() < .5 ? -1 : 1], i * 4)
    })
    for (const n in at) g.setAttribute(n, new THREE.InstancedBufferAttribute(buf[n], at[n]))
    l.forEach((q, i) => { st.setMatrixAt(i, M.compose(P.set(q.x, q.y + .5, q.z), Q.setFromAxisAngle(U, q.yaw), S)); st.setColorAt(i, q.top ? topC : lowC) })
    im.computeBoundingSphere(); im.boundingSphere.radius += 2; st.computeBoundingSphere(); im.receiveShadow = st.receiveShadow = true
    group.add(im, st); total += full.length
  }
  group.add(crowdFlags(seats.filter(() => rnd() < 26 / seats.length), wardrobe(s).slice(-4), rnd))
  return total
}

// ---- venue ------------------------------------------------------------------------------------
export function buildStadium(s, renderer) {
  seed = 7
  const root = new THREE.Group(), out = { root, s, props: [] }
  const concrete = std('#ffffff', .9, { vertexColors: true, side: THREE.DoubleSide })
  dressed(concrete, 'concrete', 1.6, 1); const tone = s.tone; concrete.color.set(tone).multiplyScalar(s.sky.night ? .24 : 1)
  const add = (g, m, o = {}) => { const k = new THREE.Mesh(g, m); k.castShadow = o.cast ?? false; k.receiveShadow = o.recv ?? true; root.add(k); return k }
  // court
  const fl = add(new THREE.PlaneGeometry(s.hx * 2 + 2, s.hz * 2 + 2).rotateX(-PI / 2), courtMaterial(s)); fl.name = 'court'; out.court = fl.material
  // courtside wall and boards
  add(sweep(s, [[0, 0, .75], [0, s.wallH, 1], [.18, s.wallH, 1]]), dressed(std(s.wall, .55, { side: THREE.DoubleSide, vertexColors: true }), 'concrete', 2.3, .5))
  const bt = i => new THREE.MeshStandardMaterial({ map: textTex((c, w, h) => { c.fillStyle = s.wall; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.globalAlpha = .94; c.font = F(i ? 78 : 104, 800); c.textAlign = 'center'; c.textBaseline = 'middle'; c.letterSpacing = i ? '8px' : '14px'; for (let px = i ? 78 : 104; c.measureText(s.board[i]).width > w * .95; px--) c.font = F(px, 800); c.fillText(s.board[i], w / 2, h / 2 + 5) }, 1024, 128), roughness: .5 })
  const boards = s.board[0] ? [bt(0), bt(1)] : null
  const bp = (m, x, z, ry, w = 6.8) => { const b = add(new THREE.PlaneGeometry(w, w / 8), m); b.position.set(x, s.wallH * .56, z); b.rotation.y = ry }
  if (boards) for (const e of [-1, 1]) { bp(boards[1], 0, e * (s.hz - .03), e < 0 ? 0 : PI); for (const z of [-9, 9]) bp(boards[0], e * (s.hx - .03), z, e < 0 ? PI / 2 : -PI / 2, 5.4) }
  if (s.ground) for (const e of [-1, 1]) { // tournament name painted behind each baseline
    const t = textTex((c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = F(150, 700); c.textAlign = 'center'; c.textBaseline = 'middle'; c.letterSpacing = '16px'; c.fillText(s.ground, w / 2, h / 2 + 8) }, 1024, 192)
    const m = add(new THREE.PlaneGeometry(6.2, 1.16).rotateX(-PI / 2), new THREE.MeshStandardMaterial({ map: t, transparent: true, opacity: .93, roughness: .7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); m.position.set(0, .003, e * 15.1); if (e < 0) m.rotation.y = 0
  }
  if (s.flowers) { // geraniums along the boards
    const n = 1500, g = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.055, 0), new THREE.MeshStandardMaterial({ roughness: .8 }), n), M = new THREE.Matrix4(), C = new THREE.Color()
    for (let i = 0; i < n; i++) { const e = i % 2 ? 1 : -1; M.makeRotationY(rnd() * 6).setPosition(e * (s.hx + .1 + rnd() * .12), s.wallH + .02 + rnd() * .1, (rnd() * 2 - 1) * (s.hz - 3)); g.setMatrixAt(i, M); g.setColorAt(i, C.set(rnd() < .42 ? pick(['#d8262c', '#e2453e', '#f3e9e4']) : pick(['#2f5b2c', '#3f7336']))) }
    g.receiveShadow = true; root.add(g)
  }
  // stands
  const seats = []; let d = .18, y = s.wallH, topBase = 0, pavD = 0
  const X = s.hx - s.r, Z = s.hz - s.r
  s.tiers.forEach((t, ti) => {
    if (ti) {
      const y1 = y + t.gap
      const gt = textTex((c, w, h) => { c.fillStyle = '#10161d'; c.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) { const v = s.sky.night ? 40 + rnd() * 120 : 26 + rnd() * 34; c.fillStyle = `rgb(${v * (s.sky.night ? 1.15 : .8)},${v},${v * (s.sky.night ? .74 : 1.15)})`; c.fillRect(i * 64 + 4, 10, 56, h - 14); c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(i * 64 + 4, 88, 56, h - 92); c.fillStyle = 'rgba(8,10,14,.6)'; c.fillRect(i * 64 + 31, 10, 2, h - 14) } }, 512, 128)
      gt.wrapS = THREE.RepeatWrapping; gt.repeat.set(1 / 11, 1 / max(.5, t.gap - .95))
      add(sweep(s, [[d, y], [d, y1 - .95]]), new THREE.MeshStandardMaterial({ map: gt, emissiveMap: gt, emissive: '#fff', emissiveIntensity: s.sky.night ? .4 : .25, roughness: .15, metalness: .3, side: THREE.DoubleSide }))
      const over = max(0, d - 1.6), fh = s.motto ? 1.35 : 1
      const band = dressed(std(s.fascia, .7, { side: THREE.DoubleSide, emissive: s.fascia, emissiveIntensity: s.sky.night ? .08 : 0 }), 'concrete', 2.1, .6)
      add(sweep(s, [[over, y1 - .95], [over, y1 - .95 + fh]]), band)
      const sign = (txt, x, z, ry, w, h, style) => { const t = textTex((c, W, H) => { c.clearRect(0, 0, W, H); style(c, W, H); let px = H * .62; do { c.font = c.font.replace(/[\d.]+px/, px + 'px'); px -= 1 } while (c.measureText(txt).width > W * .96); c.fillText(txt, W / 2, H / 2 + H * .04) }, 2048, Math.round(2048 * h / w)); const m = add(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: .7, emissiveMap: t, emissive: '#fff', emissiveIntensity: s.sky.night ? .35 : .04 })); m.position.set(x, y1 - .95 + fh / 2, z); m.rotation.y = ry }
      if (s.motto) { // the maxim in terracotta small capitals, English on one long side and French on the other
        const st = c => { c.fillStyle = '#9c3f22'; c.font = '600 60px "Copperplate","Optima","Cinzel",Georgia,serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.letterSpacing = '7px' }
        sign(s.motto.west, -(s.hx + over - .03), 0, PI / 2, 27, 1.05, st); sign(s.motto.east, s.hx + over - .03, 0, -PI / 2, 27, 1.05, st)
      } else if (s.id !== 'wim') {
        const st = c => { c.fillStyle = '#fff'; c.font = F(60, 700); c.textAlign = 'center'; c.textBaseline = 'middle'; c.letterSpacing = '6px' }, nm = s.name.toUpperCase()
        for (const e of [-1, 1]) { sign(nm, 0, e * (s.hz + over - .03), e < 0 ? 0 : PI, 7, .8, st); for (const z of [-9, 9]) sign(s.city.toUpperCase(), e * (s.hx + over - .03), z, e < 0 ? PI / 2 : -PI / 2, 7, .8, st) }
      }
      add(sweep(s, [[d + .5, y1 - .95, .35], [over, y1 - .95, .5]]), concrete)
      d = over; y = y1; if (ti === 1) { topBase = y1; pavD = over }
    }
    const pr = [[d, y - .1, .7]]
    for (let r = 0; r < t.rows; r++) { const a = .62 + .3 * (r / t.rows); pr.push([d + r * t.d, y + r * t.h, a * .6], [d + r * t.d, y + r * t.h, a], [d + (r + 1) * t.d, y + r * t.h, a * .72]) }
    add(sweep(s, pr), concrete, { cast: !s.sky.night })
    for (let r = 0; r < t.rows; r++) {
      const o = d + (r + .55) * t.d, yy = y + r * t.h, lod = ti > 0 || r > 11, sp = .53
      const put = (x, z, nx, nz) => { if (s.pavilion && ti && abs(nz) > .5) return; if (s.royal && ti === 1 && r < 5 && nz > .9 && abs(x) < 7) return; seats.push({ x, y: yy, z, yaw: Math.atan2(nx, nz), lod, top: ti === s.tiers.length - 1 }) }
      for (const e of [-1, 1]) {
        for (let u = -Z + .3; u < Z - .2; u += sp) if ((u + Z) % 7.2 > .95 && !(ti === 0 && r < 2 && abs(u) < 1.4)) put(e * (s.hx + o), u, e, 0)
        for (let u = -X + .3; u < X - .2; u += sp) if ((u + X) % 6.6 > .95) put(u, e * (s.hz + o), 0, e)
      }
      for (const [cx, cz, a0] of [[X, Z, 0], [-X, Z, PI / 2], [-X, -Z, PI], [X, -Z, PI * 1.5]])
        if (s.chamfer) { const R = s.r + o, x0 = cx + cos(a0) * R, z0 = cz + sin(a0) * R, x1 = cx + cos(a0 + PI / 2) * R, z1 = cz + sin(a0 + PI / 2) * R, l = hypot(x1 - x0, z1 - z0), nx = cos(a0 + PI / 4), nz = sin(a0 + PI / 4); for (let u = .55; u < l - .4; u += sp) if (abs(((u - l / 2) % 6.6 + 9.9) % 6.6 - 3.3) > .5) put(x0 + (x1 - x0) * u / l, z0 + (z1 - z0) * u / l, nx, nz) }
        else for (let a = .5 / (s.r + o); a < PI / 2 - .3 / (s.r + o); a += sp / (s.r + o)) if (abs(a - PI / 4) > .5 / (s.r + o)) put(cx + cos(a0 + a) * (s.r + o), cz + sin(a0 + a) * (s.r + o), cos(a0 + a), sin(a0 + a))
    }
    d += t.rows * t.d; y += t.rows * t.h
  })
  if (s.boxes) { // low-walled boxes with timber caps in the front rows
    const wall = std(s.boxes, .85), cap = std('#b98f5c', .6)
    for (const e of [-1, 1]) for (let z = -s.hz + 4; z < s.hz - 3; z += 5.4) for (const [h, m, y] of [[.62, wall, .31], [.05, cap, .645]]) { const L = 5.9 * .84, b = add(new THREE.BoxGeometry(L, h, .12), m, { cast: true }); b.position.set(e * (s.hx + .3 + L / 2), s.wallH + 5.9 * .37 / 2 + y, z); b.rotation.z = e * Math.atan2(.37, .84) }
  }
  if (s.pavilion) { // press and commentary glass at each end, in sandstone towers
    const w = 2 * (s.hx + 9), h = y - topBase - .6, zz = s.hz + pavD - .1
    const gt = textTex((c, W, H) => { c.fillStyle = '#0d1114'; c.fillRect(0, 0, W, H); for (let j = 0; j < 4; j++) for (let i = 0; i < 26; i++) { const v = s.sky.night ? 30 + rnd() * 110 : 14 + rnd() * 26, lit = rnd() < .3; c.fillStyle = lit ? `rgb(${v * 1.5 + 20},${v * 1.35 + 16},${v})` : `rgb(${v * .7},${v * .85},${v})`; c.fillRect(i * W / 26 + 2, j * H / 4 + 9, W / 26 - 4, H / 4 - 15) } c.fillStyle = '#8f8d87'; for (let j = 0; j < 5; j++) c.fillRect(0, j * H / 4 - 3, W, 7) }, 1024, 256)
    for (const e of [-1, 1]) {
      const f = add(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: gt, roughness: .12, metalness: .4, emissiveMap: gt, emissive: '#fff', emissiveIntensity: s.sky.night ? .9 : .3 })); f.position.set(0, topBase + h / 2 + .4, e * zz); if (e > 0) f.rotation.y = PI
      const slab = add(new THREE.BoxGeometry(w + 6, 1.1, 5), std('#d3cec4', .8), { cast: !s.sky.night }); slab.position.set(0, topBase + h + .7, e * (zz + 1.4))
      for (const x of [-1, 1]) { const t = add(new THREE.BoxGeometry(4.4, h + 1.4, 3), std('#c9a878', .75), { cast: !s.sky.night }); t.position.set(x * (w / 2 + 1), topBase + h / 2 + .4, e * (zz + .4)) }
    }
  }
  if (s.royal) { // Royal Box: timber surround, green wicker chairs
    const wood = std('#8a6a3c', .5), z0 = -(s.hz + max(0, .18 + s.tiers[0].rows * .8 - 1.6)), y0 = s.wallH + s.tiers[0].rows * .33 + 2; for (const [w, h, x, yy] of [[14.6, .28, 0, y0 + .15], [.28, 2.6, -7.2, y0 + 1.1], [.28, 2.6, 7.2, y0 + 1.1]]) { const b = add(new THREE.BoxGeometry(w, h, .3), wood); b.position.set(x, yy, z0 + .1) }
  }
  out.people = crowd(s, seats, root, renderer)
  // back wall and roof
  const rf = s.roof, top = y + rf.h, inX = rf.kind === 'wings' ? s.hx + d + 1 : rf.open[0], inZ = rf.kind === 'wings' ? s.hz + d + 1 : rf.open[1]
  const white = std(rf.color, .5, { side: THREE.DoubleSide, vertexColors: true }), under = std(new THREE.Color(rf.under).multiplyScalar(s.sky.night ? .35 : 1), .8, { side: THREE.DoubleSide, vertexColors: true })
  add(sweep(s, [[d, y - .3, .5], [d, y + 1.1, .8], [d + .4, y + 1.1, .8], [d + .4, -1, .5]]), concrete, { cast: !s.sky.night })
  const cs = { ...s, r: rf.kind === 'octagon' ? s.r : s.r }
  const inner = { ...cs, hx: inX, hz: inZ, r: rf.kind === 'octagon' ? 13 : rf.kind === 'slide' ? 1.5 : 1 }
  const n = rf.kind === 'octagon' ? 1 : 9
  const roofBand = (y0, y1, m, cast) => { // loft from opening to outer rim
    const A = ring(inner, 0, n), B = ring(s, d + 2.5, n), p = [], c = []
    for (let i = 0; i < A.length; i++) { const j = (i + 1) % A.length; for (const [q, yy, v] of [[A[i], y0, 1], [A[j], y0, 1], [B[j], y1, .6], [A[i], y0, 1], [B[j], y1, .6], [B[i], y1, .6]]) { p.push(q[0], yy, q[1]); c.push(v, v, v) } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals(); add(g, m, { cast })
  }
  roofBand(top, top + 1.5, under, !s.sky.night); roofBand(top + 1.6, top + 3.2, white, false)
  add(sweep(inner, [[-.02, top - .3, 1], [.5, top + 1.9, 1]], n), rf.rim ? std(rf.rim, .7, { side: THREE.DoubleSide, vertexColors: true }) : white)
  // steelwork
  const bars = [], bar = (a, b, r) => bars.push([a, b, r])
  const truss = (a, b, h, seg, r = .12) => {
    const up = new THREE.Vector3(0, h, 0), A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), at = t => A.clone().lerp(B, t)
    bar(A, B, r); bar(A.clone().add(up), B.clone().add(up), r)
    for (let i = 0; i < seg; i++) { const p = at(i / seg), q = at((i + 1) / seg); bar(p, q.clone().add(up), r * .55); bar(q, q.clone().add(up), r * .55) }
  }
  if (rf.kind === 'slide') { for (const z of [-inZ, inZ]) truss([-inX - 6, top - .5, z], [inX + 6, top - .5, z], 2.4, 20, .16); for (const x of [-inX, inX]) truss([x, top - .5, -inZ - 6], [x, top - .5, inZ + 6], 2, 26, .14) }
  if (rf.kind === 'fold') for (const e of [-1, 1]) for (let i = 0; i < 4; i++) { // arched trusses parked at each end with the fabric folded between them
    const z = e * (inZ + 1.5 + i * 1.6), N = 18, P = [...Array(N + 1)].map((_, k) => { const u = k / N * 2 - 1; return [u * (inX + 7), top + 2.2 + 5.4 * (1 - u * u), top + 1.6 + 1.6 * (1 - u * u)] })
    for (let k = 0; k < N; k++) { const [x0, a0, b0] = P[k], [x1, a1, b1] = P[k + 1], q = (x, y) => new THREE.Vector3(x, y, z); bar(q(x0, a0), q(x1, a1), .16); bar(q(x0, b0), q(x1, b1), .2); k % 2 ? bar(q(x0, a0), q(x1, b1), .1) : bar(q(x0, b0), q(x1, a1), .1) }
    if (i < 3) { const pos = []; for (let k = 0; k < N; k++) { const [x0, a0] = P[k], [x1, a1] = P[k + 1], zb = z + e * 1.6; pos.push(x0, a0, z, x1, a1, z, x1, a1 - .3, zb, x0, a0, z, x1, a1 - .3, zb, x0, a0 - .3, zb); if (!i) pos.push(x0, a0, z, x0, a0 - 2.4, z + e * .5, x1, a1, z, x1, a1, z, x0, a0 - 2.4, z + e * .5, x1, a1 - 2.4, z + e * .5) } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); add(g, std('#f1f2ef', .7, { side: THREE.DoubleSide })) }
  }
  if (rf.kind === 'wings') { // eleven ribbed wings, most of them parked over the south end
    const pt = textTex((c, w, h) => { c.fillStyle = '#b3a595'; c.fillRect(0, 0, w, h); c.fillStyle = '#e9d9bd'; c.fillRect(w * .36, 0, w * .2, h); c.fillStyle = '#fff6df'; c.fillRect(w * .7, 0, w * .02, h); c.fillStyle = '#d6c4a4'; c.fillRect(w * .58, 0, w * .12, h); c.strokeStyle = '#7f7468'; c.lineWidth = 2; for (let i = 0; i < 16; i++) { c.beginPath(); c.moveTo(0, i * h / 16); c.lineTo(w, i * h / 16); c.stroke() } }, 256, 1024)
    const m = new THREE.MeshStandardMaterial({ map: pt, roughness: .75, side: THREE.DoubleSide, emissiveMap: pt, emissive: '#ffe9c8', emissiveIntensity: s.sky.night ? .1 : .12 })
    for (let i = 0; i < 11; i++) { const g = new THREE.PlaneGeometry(6.6, inX * 2 + 10, 8, 1), q = g.attributes.position; for (let k = 0; k < q.count; k++) q.setZ(k, 1.1 * cos(q.getX(k) / 6.6 * PI)); g.rotateZ(PI / 2); g.rotateX(PI / 2); g.computeVertexNormals(); const w = add(g, m, { cast: !s.sky.night }); w.position.set(0, top + 3 + i * .05, inZ + 3 - i * 2.6) }
  }
  if (rf.kind === 'octagon') { for (const z of [-inZ + 6, inZ - 6]) truss([-inX - 3, top + .2, z], [inX + 3, top + .2, z], 3.2, 24, .2); for (const x of [-inX + 5, inX - 5]) truss([x, top + .2, -inZ - 3], [x, top + .2, inZ + 3], 3.2, 30, .2) }
  const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 6), std(rf.color, .45, { metalness: .2 }), bars.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0)
  bars.forEach(([a, b, r], i) => { const v = b.clone().sub(a), l = v.length(); im.setMatrixAt(i, M.compose(a.clone().add(b).multiplyScalar(.5), Q.setFromUnitVectors(UP, v.normalize()), new THREE.Vector3(r, l, r))) })
  im.frustumCulled = false; root.add(im)
  // floodlight banks round the opening
  const lp = []; const rl = ring(inner, .3, n)
  for (let i = 0; i < rl.length; i++) { const [x0, z0] = rl[i], [x1, z1] = rl[(i + 1) % rl.length], l = hypot(x1 - x0, z1 - z0); for (let u = 1.2; u < l - .6; u += 1.5) lp.push([x0 + (x1 - x0) * u / l, z0 + (z1 - z0) * u / l]) }
  const lm = new THREE.InstancedMesh(new THREE.BoxGeometry(.85, .5, .22), new THREE.MeshBasicMaterial({ color: new THREE.Color('#f4f8ff').multiplyScalar(s.sky.night ? 9 : 1.3), fog: false }), lp.length), O = new THREE.Object3D()
  lp.forEach(([x, z], i) => { O.position.set(x, top - .45, z); O.lookAt(0, 0, 0); O.updateMatrix(); lm.setMatrixAt(i, O.matrix) }); lm.frustumCulled = false; root.add(lm); out.lamps = Array.from({ length: LAMPS }, (_, i) => { const [x, z] = lp[Math.floor((i + .5) * lp.length / LAMPS)]; return new THREE.Vector3(x, top - .5, z) })
  // big screens
  const screen = out.screen = textTex((c, w, h) => { c.fillStyle = '#071021'; c.fillRect(0, 0, w, h) }, 1024, 512)
  const sm = new THREE.MeshBasicMaterial({ map: screen, color: new THREE.Color(1, 1, 1).multiplyScalar(s.sky.night ? 1.5 : 1.05) }), sy = s.pavilion ? topBase + (y - topBase) * .62 : s.id === 'wim' ? s.wallH + 7.4 : min(top - 3.4, y + 1.5), sz = s.pavilion ? s.hz + pavD - .6 : s.id === 'wim' ? s.hz + 12.6 : max(inZ + 1, s.hz + d * .62), sw = s.pavilion ? 9 : s.id === 'wim' ? 5.6 : 11, sx = s.id === 'wim' ? -10.5 : 0
  for (const e of [-1, 1]) {
    const box = add(new THREE.BoxGeometry(sw + .5, sw / 2 + .5, .5), std('#0c0f13', .5)); const p = add(new THREE.PlaneGeometry(sw, sw / 2), sm)
    box.position.set(sx, sy, e * sz); p.position.set(sx, sy, e * (sz - .27)); if (e > 0) p.rotation.y = PI
  }
  props(s, root, add, out)
  // sky and light
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 20), skyMaterial(s.sky)); sky.frustumCulled = false; sky.renderOrder = -1; root.add(sky); out.sky = sky
  const dir = sky.material.uniforms.sun.value, lights = []
  if (!s.sky.night) {
    const l = new THREE.DirectionalLight(s.sky.sun, s.key); l.position.copy(dir).multiplyScalar(110); l.castShadow = true
    l.shadow.mapSize.set(4096, 4096); Object.assign(l.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 10, far: 220 }); l.shadow.bias = -.0004; l.shadow.normalBias = .02; l.shadow.radius = 2.5
    lights.push(l, playerSun(dir, 2048), playerSun(dir, 1024)); out.sun = lights
  } else for (const [x, z, p] of [[-26, -30, .55], [26, -30, .8], [-26, 30, 3.1], [26, 30, .3]] /* one bank does most of the work, so a player has a true shadow, and the far ones edge them with light */) {
    const l = new THREE.DirectionalLight('#eef4ff', s.key * p); l.position.set(x, 44, z); l.castShadow = true; l.shadow.mapSize.set(2048, 2048)
    Object.assign(l.shadow.camera, { left: -17, right: 17, top: 19, bottom: -19, near: 10, far: 90 }); l.shadow.bias = -.0006; l.shadow.normalBias = .02; l.shadow.radius = 3; lights.push(l)
  }
  lights.forEach(l => root.add(l, l.target))
  root.add(new THREE.HemisphereLight(s.sky.night ? '#8fa6d8' : s.sky.top, new THREE.Color(s.outer).lerp(new THREE.Color('#8a8a86'), .55), s.sky.night ? .24 : s.fill ?? 1))
  // image-based light from this venue's own sky, stands and court
  const es = new THREE.Scene(); es.add(new THREE.Mesh(new THREE.SphereGeometry(90, 24, 16), sky.material))
  const g = new THREE.Mesh(new THREE.CircleGeometry(60, 24).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(s.inner).lerp(new THREE.Color('#8d8a84'), s.sky.night ? 0 : .35).multiplyScalar(s.sky.night ? .55 : 1.25) })); g.position.y = -2
  const w = new THREE.Mesh(new THREE.CylinderGeometry(62, 50, 34, 24, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(tone).multiplyScalar(s.sky.night ? .22 : .42), side: THREE.BackSide })); w.position.y = 13; es.add(g, w)
  if (s.sky.night) for (let i = 0; i < 24; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(5, 2, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(14, 14.5, 16) })); b.position.set(cos(i / 24 * PI * 2) * 46, 34, sin(i / 24 * PI * 2) * 46); b.lookAt(0, 0, 0); es.add(b) }
  const pm = new THREE.PMREMGenerator(renderer); out.env = pm.fromScene(es, .02).texture; pm.dispose()
  /** What glossy things mirror: this court as it really stands, stands, crowd, sky and lines, seen from a racquet's height. The sun itself is left out, or things in the shade would catch it too. */
  out.mirror = scene => {
    const pm = new THREE.PMREMGenerator(renderer), u = sky.material.uniforms.disc, thick = scene.fog.density; u.value = 0; scene.fog.density = 0 // clear air, not no fog: without fog every material would need a second program
    const e = pm.fromScene(scene, 0, .3, 900, { size: 256, position: new THREE.Vector3(0, 1.5, 0) }).texture; u.value = 1; scene.fog.density = thick; pm.dispose(); out.env.dispose(); return out.env = e
  }
  out.topY = top
  return out
}

function props(s, root, add, out) {
  // net: a woven alpha texture, white band, posts, strap
  const nt = textTex((c, w, h) => { c.clearRect(0, 0, w, h); c.strokeStyle = 'rgba(14,16,18,.96)'; c.lineWidth = 9; c.strokeRect(0, 0, w, h) }, 64, 64)
  nt.wrapS = nt.wrapT = THREE.RepeatWrapping; nt.repeat.set(12.8 / .045, 1 / .045)
  const seg = 96, g = new THREE.PlaneGeometry(12.8, 1, seg, 8), p = g.attributes.position
  const shape = (amp, t, cx) => { for (let i = 0; i < p.count; i++) { const x = p.getX(i), v = g.attributes.uv.getY(i); p.setY(i, .02 + v * (netHeight(x) - .04)); p.setZ(i, sin(x * 3.1) * .008 + amp * Math.exp(-((x - cx) ** 2) * 1.2) * sin(v * PI * .8 + .4) * cos(t * 22)) } p.needsUpdate = true }
  shape(0, 0, 0)
  const net = add(g, new THREE.MeshStandardMaterial({ map: nt, transparent: true, side: THREE.DoubleSide, roughness: .9, depthWrite: false })); net.renderOrder = 2
  const bg = new THREE.BufferGeometry(), bp = [], bi = []
  for (let i = 0; i <= 64; i++) { const x = -6.4 + i * .2, h = netHeight(x); bp.push(x, h, -.012, x, h - .065, -.014, x, h, .012, x, h - .065, .014); if (i < 64) { const b = i * 4; bi.push(b, b + 1, b + 4, b + 1, b + 5, b + 4, b + 2, b + 6, b + 3, b + 3, b + 6, b + 7, b, b + 4, b + 2, b + 2, b + 4, b + 6) } }
  bg.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); bg.setIndex(bi); bg.computeVertexNormals()
  add(bg, std('#f6f6f2', .8, { side: THREE.DoubleSide }), { cast: true })
  const strap = add(new THREE.BoxGeometry(.05, .914, .02), std('#f6f6f2', .8)); strap.position.y = .457
  for (const e of [-1, 1]) { const k = add(new THREE.CylinderGeometry(.045, .045, 1.09, 14), std(s.id === 'wim' ? '#5a3a1e' : '#1d3b2c', .4, { metalness: .3 }), { cast: true }); k.position.set(e * 6.42, .545, 0) }
  let hit = -9, hx = 0; out.netHit = (x, t) => { hit = t; hx = x }; out.updNet = t => { const a = t - hit; if (a < 1.4) shape(.09 * Math.exp(-a * 3.4), a, hx) }
  // umpire's chair
  const ch = new THREE.Group(), cm = std(s.id === 'wim' ? '#12402a' : s.id === 'rg' ? '#1a4a35' : s.id === 'ao' ? '#1f5f94' : s.wall, .5), bx = (w, h, d, x, y, z, m = cm) => { const k = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); k.position.set(x, y, z); k.castShadow = k.receiveShadow = true; ch.add(k); return k }
  for (const x of [-.4, .4]) for (const z of [-.36, .36]) bx(.06, 1.9, .06, x, .95, z).rotation.z = x * .16
  for (let i = 1; i < 6; i++) bx(.04, .04, .7, -.46, i * .33, 0); bx(.9, .07, .8, 0, 1.92, 0); bx(.08, .75, .66, .36, 2.3, 0); bx(.5, .06, .06, -.02, 2.2, .36); bx(.5, .06, .06, -.02, 2.2, -.36); bx(.32, .25, .5, -.3, .0, 0)
  ch.position.set(7.7, 0, 0); root.add(ch)
  const mk = (l, x, y, z, ry, f) => { const h = new Human({ top: 'none', racquet: '#000', ...l }); h.racquet.visible = false; h.group.position.set(x, y, z); h.group.rotation.y = ry; f(h.pose, h); h.apply(); root.add(h.group); out.props.push(h); return h }
  const V = (x, y, z) => new THREE.Vector3(x, y, z)
  const sit = hh => p => { p.hipY = hh; p.pitch = .05; p.footR = V(.17, hh - .45, -.42); p.footL = V(-.17, hh - .45, -.42); p.handR = V(.16, hh + .14, -.34); p.handL = V(-.16, hh + .14, -.34); p.rac = V(-.7, .1, -.7).normalize(); p.leftAxis = V(.7, .1, -.7).normalize() }
  const suit = s.id === 'wim' ? { shirt: '#1d2a4d', shorts: '#e9e4d6' } : s.id === 'rg' ? { shirt: '#c9b48c', shorts: '#23303c' } : { shirt: '#20304a', shorts: '#20283a' }
  out.umpire = mk({ ...suit, suit: suit.shorts, hair: 'short', hairColor: '#3d332b', skin: '#e0b18d', top: 'none', cuff: false }, 7.75, 1.95, 0, PI / 2, sit(.12)); // sits on the platform
  { const p = out.umpire.pose; p.handR.set(.17, .3, -.3); p.handL.set(-.17, .3, -.3) } out.umpire.pose.footR.y = out.umpire.pose.footL.y = -.33; out.umpire.apply()
  // ball kids: two kneeling at the net, four standing behind the baselines
  const kid = { shirt: s.kit, shorts: s.id === 'wim' ? '#25364f' : '#1b2b4a', build: .84 }, sk = ['#e6b68f', '#8f5b3b', '#d79f77', '#c08357', '#f0c9a8', '#6e432c'], hr = ['short', 'ponytail', 'curly', 'short', 'ponytail', 'short']
  const kneel = p => { p.hipY = .5; p.pitch = .3; p.footR = V(.14, 0, -.2); p.footL = V(-.14, .02, .42); p.handR = V(.2, .62, -.32); p.handL = V(-.12, .45, -.3); p.kneeL = V(-.15, 0, -.05); p.rac = V(-.6, .1, -.8).normalize(); p.leftAxis = V(.5, -.2, -.8).normalize() }
  const stand = p => { p.hipY = .925; p.pitch = .02; p.footR = V(.17, 0, 0); p.footL = V(-.17, 0, 0); p.handR = V(.06, 1.02, .24); p.handL = V(-.06, 1.0, .24); p.rac = V(-.5, .7, .3).normalize(); p.leftAxis = V(.5, .7, .3).normalize() }
  ;[[-6.9, 0, .45, -PI / 2, kneel], [6.75, 0, -1.0, PI / 2, kneel], [-6.4, 0, -s.hz + .7, PI, stand], [6.4, 0, -s.hz + .7, PI, stand], [-7.2, 0, s.hz - .7, 0, stand], [7.2, 0, s.hz - .7, 0, stand]].forEach(([x, y, z, r, f], i) => { const h = mk({ ...kid, skin: sk[i], hair: hr[i], top: i % 2 ? 'cap' : 'none', topColor: s.kit }, x, y, z, r, f); if (f === stand) (out.kids ??= []).push(new Kid(h)) })
  // benches, bags, coolers, parasols
  for (const z of [-3.1, 3.1]) {
    const b = new THREE.Group(), w = std(s.id === 'wim' ? '#5d3d22' : '#e8e8e4', .5), q = (W, H, D, x, y, zz, m = w) => { const k = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), m); k.position.set(x, y, zz); k.castShadow = k.receiveShadow = true; b.add(k) }
    q(.45, .06, 1.7, 0, .45, 0); q(.05, .5, 1.7, .24, .75, 0); for (const e of [-.75, .75]) q(.4, .42, .06, 0, .22, e)
    q(.5, .6, .45, .05, .3, 1.35, std('#e9eef2', .35)); q(.34, .36, .85, -.55, .18, -.35, std(z < 0 ? '#20242c' : '#b8232f', .7))
    if (s.sky.night) { b.position.set(8.9, 0, z); root.add(b); continue }
    const u = new THREE.Mesh(new THREE.ConeGeometry(1.25, .42, 10, 1, true), std(s.accent, .8, { side: THREE.DoubleSide })); u.position.set(.2, 2.45, 0); u.castShadow = true; b.add(u); const pl = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, 2.5, 8), w); pl.position.set(.35, 1.25, 0); b.add(pl)
    b.position.set(8.9, 0, z); root.add(b)
  }
}
