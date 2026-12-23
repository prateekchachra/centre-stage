// Everything the match leaves on the ground: shoe prints, slides, scuffs and ball marks.
// Each mark multiplies the lit court beneath it (0.5 = untouched), so sun, shade and floodlights fall across it correctly.
import * as THREE from 'three'
const rnd = Math.random
function tex(w, h, f) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = 'rgb(128,128,128)'; g.fillRect(0, 0, w, h); f(g, w, h)
  const t = new THREE.CanvasTexture(c); t.anisotropy = 16; return t
}
const grain = (g, w, h, a) => { const d = g.getImageData(0, 0, w, h); for (let i = 0; i < d.data.length; i += 4) { const k = Math.abs(d.data[i] - 128) / 128, n = (rnd() - .5) * a * Math.min(1, k * 4); d.data[i] = d.data[i + 1] = d.data[i + 2] = d.data[i] + n } g.putImageData(d, 0, 0) }
function sole(g) { // outline of a right shoe, toe up, with a full herringbone clay-court tread
  const p = new Path2D(); p.moveTo(64, 8); p.bezierCurveTo(100, 8, 116, 52, 110, 100); p.bezierCurveTo(106, 136, 94, 152, 96, 184); p.bezierCurveTo(100, 226, 88, 248, 64, 248); p.bezierCurveTo(38, 248, 28, 226, 32, 184); p.bezierCurveTo(34, 150, 20, 134, 18, 92); p.bezierCurveTo(16, 44, 36, 8, 64, 8)
  g.save(); g.filter = 'blur(1.4px)'; g.strokeStyle = 'rgb(168,168,168)'; g.lineWidth = 7; g.stroke(p); g.fillStyle = 'rgb(108,108,108)'; g.fill(p); g.restore()
  g.save(); g.clip(p); g.lineWidth = 3.4
  for (let y = -20; y < 280; y += 10) for (const [o, c] of [[0, 'rgb(84,84,84)'], [4, 'rgb(142,142,142)']]) { g.strokeStyle = c; g.beginPath(); for (let x = 0; x <= 128; x += 16) g.lineTo(x, y + o + (x / 16 % 2 ? 9 : 0)); g.stroke() }
  g.fillStyle = 'rgba(128,128,128,.8)'; g.fillRect(0, 142, 128, 24); g.restore(); grain(g, 128, 256, 46)
}
function skid(g, w, h) { // a slide: long fine scratches with soft ridges thrown to the sides
  for (let i = 0; i < 190; i++) { const x = w * (.14 + rnd() * .72), v = 128 + (rnd() < .62 ? -1 : 1) * (8 + rnd() * 34); g.strokeStyle = `rgba(${v},${v},${v},${.25 + rnd() * .5})`; g.lineWidth = .7 + rnd() * 2.6; const a = rnd() * h * .3 - 10, b = h - rnd() * h * .3 + 10; g.beginPath(); g.moveTo(x, a); g.lineTo(x + (rnd() - .5) * 3, b); g.stroke() }
  for (const x of [w * .09, w * .91]) { const l = g.createLinearGradient(x - 9, 0, x + 9, 0); l.addColorStop(0, 'rgba(178,178,178,0)'); l.addColorStop(.5, 'rgba(178,178,178,.75)'); l.addColorStop(1, 'rgba(178,178,178,0)'); g.fillStyle = l; g.fillRect(x - 9, 0, 18, h) }
  grain(g, w, h, 60)
}
function ballMark(g, w, h) { // the ball comes in from the bottom: sharp entry, flattened middle, clay thrown forward off the front
  g.filter = 'blur(2px)'; g.fillStyle = 'rgb(176,176,176)'; g.beginPath(); g.ellipse(64, 108, 42, 78, 0, 0, 7); g.fill()
  g.filter = 'blur(1.2px)'; g.fillStyle = 'rgb(82,82,82)'; g.beginPath(); g.ellipse(64, 116, 35, 68, 0, 0, 7); g.fill(); g.fillStyle = 'rgb(102,102,102)'; g.beginPath(); g.ellipse(64, 122, 25, 52, 0, 0, 7); g.fill(); g.filter = 'none'
  for (let i = 0; i < 260; i++) { const a = -Math.PI / 2 + (rnd() - .5) * 1.5, r = 60 + rnd() ** 2 * 46, v = 140 + rnd() * 50; g.fillStyle = `rgba(${v},${v},${v},.7)`; g.beginPath(); g.arc(64 + Math.cos(a) * r * .55, 108 + Math.sin(a) * r, .8 + rnd() * 1.7, 0, 7); g.fill() }
  for (let i = 0; i < 26; i++) { const x = 40 + rnd() * 48; g.strokeStyle = `rgba(140,140,140,.35)`; g.lineWidth = 1; g.beginPath(); g.moveTo(x, 160); g.lineTo(x + (rnd() - .5) * 4, 62); g.stroke() }
  grain(g, w, h, 50)
}
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3()
class Layer {
  constructor(scene, n, map, order) {
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); this.k = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); this.k.setUsage(THREE.DynamicDrawUsage); g.setAttribute('k', this.k)
    this.m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
      uniforms: { map: { value: map } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: 'attribute float k; varying float vK; varying vec2 v; void main(){ v=uv; vK=k; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }',
      fragmentShader: 'uniform sampler2D map; varying float vK; varying vec2 v; void main(){ vec2 e=min(v,1.-v); float s=texture2D(map,v).r-.5019; gl_FragColor=vec4(vec3(.5+s*vK*smoothstep(0.,.03,min(e.x,e.y))),1.); }',
    }), n)
    this.m.frustumCulled = false; this.m.renderOrder = order; this.n = n; scene.add(this.m); this.clear()
  }
  clear() { this.i = 0; M4.makeScale(0, 0, 0); for (let i = 0; i < this.n; i++) this.m.setMatrixAt(i, M4); this.m.instanceMatrix.needsUpdate = true }
  put(x, z, yaw, w, l, k, flip = 1) { const i = this.i++ % this.n; this.m.setMatrixAt(i, M4.compose(P.set(x, .0025, z), Q.setFromAxisAngle(UP, yaw), S.set(w * flip, 1, l))); this.k.array[i] = k; this.m.instanceMatrix.needsUpdate = this.k.needsUpdate = true; this.m.material.side = THREE.DoubleSide }
}
export class Marks {
  constructor(scene) {
    this.skids = new Layer(scene, 700, tex(128, 128, skid), 1); this.prints = new Layer(scene, 900, tex(128, 256, sole), 2); this.balls = new Layer(scene, 80, tex(128, 256, ballMark), 3)
  }
  /** Fresh court; on clay, a few marks from the warm-up. */
  reset(kind) {
    this.kind = kind; for (const l of [this.skids, this.prints, this.balls]) l.clear(); if (kind !== 1) return
    for (const s of [-1, 1]) {
      for (let i = 0; i < 90; i++) this.prints.put((rnd() + rnd() - 1) * 4.4, s * (12.1 + (rnd() + rnd()) * .95), rnd() * 6.3, .112, .3, .25 + rnd() * .35, rnd() < .5 ? 1 : -1)
      for (let i = 0; i < 12; i++) { const x = (rnd() - .5) * 7, z = s * (12.1 + rnd() * 1.1), a = 1.57 + (rnd() - .5) * .8, n = 4 + rnd() * 7 | 0; for (let j = 0; j < n; j++) this.skids.put(x + Math.sin(a) * j * .085, z + Math.cos(a) * j * .085, a, .105, .1, .5) }
      for (let i = 0; i < 9; i++) this.ball((rnd() - .5) * 7.6, s * (4 + rnd() * 7.4), (rnd() - .5) * .5 + (s > 0 ? 0 : Math.PI), .6)
    }
  }
  print(x, z, yaw, right, hard = .5) { const k = [0, .75, .16][this.kind]; if (k) this.prints.put(x, z, yaw + Math.PI, .112, .3, k * (.55 + hard * .6), right ? -1 : 1) }
  /** One short piece of a slide from a to b. */
  slide(ax, az, bx, bz, v) { const k = [.16, 1.05, .3][this.kind], l = Math.hypot(bx - ax, bz - az); if (l < .01) return; this.skids.put((ax + bx) / 2, (az + bz) / 2, Math.atan2(bx - ax, bz - az), this.kind === 1 ? .13 : .07, l * 1.25, k * Math.min(1, v / 2.2)) }
  ball(x, z, yaw, k = 1, long = 1) { const s = [.1, 1.25, .3][this.kind] * k; this.balls.put(x, z, yaw, this.kind === 1 ? .082 : .062, (this.kind === 1 ? .15 : .09) * long, s) }
}
