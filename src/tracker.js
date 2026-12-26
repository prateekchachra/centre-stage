// Webcam -> body pose and face. Frames are read in this page and never sent anywhere.
import { FilesetResolver, PoseLandmarker, FaceLandmarker } from '@mediapipe/tasks-vision'
import * as THREE from 'three'
import { SwingReader } from './swing.js'
import { Steady, retarget } from './follow.js'
export { retarget }
const POSE = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task'
const LITE = POSE.replaceAll('_full', '_lite') // for computers that cannot keep up with the full one
const FACE = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'
const V = (x, y, z) => new THREE.Vector3(x, y, z)
const WASM = new URL('wasm', document.baseURI).href // beside the page, wherever that is hosted
let files
const fileset = () => files ??= FilesetResolver.forVisionTasks(WASM)
const worker = (model = POSE, on = 'CPU') => new Promise((ok, no) => {
  const w = new Worker(new URL('./pose-worker.js', import.meta.url), { type: 'module' }), fail = e => { w.terminate(); no(e) }
  w.onerror = fail; w.onmessage = ({ data: d }) => d.ready ? ok(w) : fail(d.error); w.postMessage({ model, on, wasm: WASM })
})
export const LINKS = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]]

export const MODELS = { POSE, LITE }
export class Tracker {
  constructor(canvas) { this.canvas = canvas; this.video = document.createElement('video'); this.video.muted = true; this.video.playsInline = true; this.reader = new SwingReader(); this.track = null; this.want = null; this.steady = new Steady(); this.onSwing = null; this.ms = 0; this.lag = 0; this.rate = 0; this.crop = null; this.own = null; this.mask = this.astray = 0 }
  async camera(stream) {
    if (this.stream && !this.stream.getVideoTracks().some(k => k.readyState === 'live')) this.release() // it was unplugged, or another program took it
    if (this.stream && !stream) { if (this.video.paused) await this.video.play().catch(() => {}); return }
    if (this.opening && !stream) return this.opening // pressed twice: the same camera, once
    const run = this.run = (this.run || 0) + 1, open = async () => {
      const s = stream || await navigator.mediaDevices.getUserMedia({ audio: false, video: { width: { ideal: this.crop ? 1280 : 640 }, height: { ideal: this.crop ? 720 : 480 }, frameRate: { ideal: 60 }, facingMode: 'user' } })
      if (run !== this.run) { if (s !== this.stream) s.getTracks().forEach(k => k.stop()); return } // you left while the browser was still asking
      if (this.stream && this.stream !== s) this.release(); this.stream = s; this.video.srcObject = s; await this.video.play().catch(e => { if (run === this.run) throw e })
      const k = s.getVideoTracks()[0]; if (k) k.onended = () => { if (this.stream === s) this.revive() }
    }
    return this.opening = open().finally(() => { if (run === this.run) this.opening = null })
  }
  /** The camera went away by itself: open it again and carry on where we were. */
  async revive() { this.release(); this.track = this.live = null; if (this.on) try { await this.camera(); if (this.on) this.watch?.() } catch {} }
  release() { this.stream?.getTracks().forEach(k => { k.onended = null; k.stop() }); this.stream = null; this.video.srcObject = null }
  async start(stream) {
    this.seen = false
    await this.camera(stream); if (!this.stream) return
    if (this.on) return this.watch?.()
    if (!this.work && !this.pose) {
      this.work = await worker().catch(() => null)
      if (!this.work) { const make = async delegate => PoseLandmarker.createFromOptions(await fileset(), { baseOptions: { modelAssetPath: POSE, delegate }, runningMode: 'VIDEO', numPoses: 1 }); this.pose = await make('GPU').catch(() => make('CPU')) }
    }
    if (this.on || !this.stream) return
    const turn = this.turn = (this.turn || 0) + 1, mine = () => this.on && this.turn === turn // pictures still on their way from an earlier start are not for us
    this.on = true; this.steady = new Steady(); this.drawn = null; this.track = this.live = null; this.warm = 0; let last = -1, busy = 0, shot = 0, sent = 0, seen = 0, slow = 0; const v = this.video, exact = !!v.requestVideoFrameCallback
    const done = (t, ms, lm, wl) => {
      if (!mine()) return; [lm, wl] = this.mine(lm, wl)
      if (this.warm++ < 6) { seen = 0; if (this.on) this.take(t / 1000, lm, wl); return } // the first few are slow while the model settles in: not a fair measure
      this.ms = this.ms ? this.ms * .9 + ms * .1 : ms; const now = performance.now(), lag = Math.min(.6, (now - t) / 1000); this.lag = this.lag ? this.lag + (lag - this.lag) * .06 : lag // from the picture being taken to the game knowing about it
      if (seen) this.rate = this.rate ? this.rate + (1000 / Math.max(5, now - seen) - this.rate) * .05 : 30; seen = now
      if (this.work && !this.light && ms > 42) { if (++slow > 45) this.lighten() } else slow = Math.max(0, slow - 2)
      if (this.on) this.take(t / 1000, lm, wl)
    }
    const send = () => { // always the newest picture, the moment there is room for it
      const now = performance.now(); if (!mine() || v.readyState < 2 || v.currentTime === last || busy && now - busy < 1500) return
      last = v.currentTime; const t = sent = Math.max(sent + 1, exact && shot && now - shot < 400 ? shot : now)
      if (this.work) { busy = now; this.picture({ t, turn }).then(m => this.work.postMessage(...m)).catch(() => busy = 0) }
      else { const r = this.pose.detectForVideo(v, this.count = Math.max((this.count || 0) + 1, t)); done(t, performance.now() - now, r.landmarks[0], r.worldLandmarks[0]) }
    }
    this.hear = () => { if (this.work) this.work.onmessage = ({ data: d }) => { busy = 0; if (d.turn !== undefined && d.turn !== turn) return send(); if (d.error) return // the next picture will tell
      if (d.ms !== undefined) done(d.t, d.ms, d.lm, d.wl); send() } }; this.hear()
    let beat = 0; const tick = (now, meta) => { if (!mine()) return; beat = performance.now(); if (meta) { const c = meta.captureTime ?? meta.receiveTime ?? 0; shot = c > 0 && c <= performance.now() ? c : performance.now() } send(); exact ? v.requestVideoFrameCallback(tick) : requestAnimationFrame(tick) }
    exact ? v.requestVideoFrameCallback(tick) : tick()
    // the browser may pause a video it thinks nobody watches, and a camera may simply stop sending
    this.watch = () => { if (mine() && this.stream) { last = -1; if (v.paused) v.play().catch(() => {}) } }
    clearInterval(this.guard); this.guard = setInterval(() => { if (!mine()) return clearInterval(this.guard); if (document.hidden) return beat = performance.now(); if (v.paused) this.watch(); if (beat && performance.now() - beat > 4000 && !this.opening) { beat = performance.now(); this.revive() } }, 1000)
  }
  /** What the model is shown: the whole picture or, with two people in front of one camera, this player's part of it. While `mask` runs, the neighbour is painted over until the model lets go of them. */
  async picture(more) {
    let frame; try { frame = new VideoFrame(this.video) } catch { frame = await createImageBitmap(this.video) }
    return [{ frame, part: this.crop, own: this.mask ? this.own : null, ...more }, [frame]]
  }
  /** Back from this player's part to the whole picture, and nobody at all if the model has taken hold of the neighbour. */
  mine(lm, wl) {
    if (!this.crop || !lm) return [lm, wl]
    const [x, w] = this.crop, out = lm.map(p => ({ ...p, x: x + p.x * w, z: p.z * w })), mid = (out[11].x + out[12].x) / 2
    if (mid < this.own[0] - .03 || mid > this.own[1] + .03) { this.astray++; this.mask = 12; return [] }
    if (this.mask) this.mask--; return [out, wl]
  }
  /** Swap to the smaller body model without stopping: half the work, a little less exact. */
  async lighten(model = LITE, on = 'CPU') {
    if (this.light && model === LITE && on === 'CPU') return; this.light = true
    try { const w = await worker(model, on), old = this.work; await new Promise(ok => { w.onmessage = ok; this.picture({ t: 1 }).then(m => w.postMessage(...m)).catch(ok) }); this.warm = 0; this.work = w; this.hear?.(); old.terminate(); this.ms = 0 } catch {}
  }
  stop() { this.on = false; this.run = (this.run || 0) + 1; this.opening = null; clearInterval(this.guard); this.release(); this.track = this.live = null; this.seen = false }
  configure(o) { Object.assign(this.reader, o) }
  take(t, lm, wl) {
    this.seen = true
    const ctx = this.canvas?.getContext('2d'), W = this.canvas?.width, H = this.canvas?.height
    if (ctx) { ctx.save(); ctx.translate(W, 0); ctx.scale(-1, 1); ctx.drawImage(this.video, 0, 0, W, H); ctx.restore() }
    this.lm = lm; if (!lm) { this.track = null; this.live = null; return }
    const ev = this.reader.feed(t, lm, (this.video.videoWidth || 4) / (this.video.videoHeight || 3), this.want)
    this.live = this.reader.live
    if (ctx) {
      ctx.lineWidth = 3; ctx.lineCap = 'round'
      const at = (this.drawn ??= new Steady()).feed(t, lm.map(p => ({ ...p, x: p.x * 2, y: p.y * 2, z: 0 }))), q = i => [(1 - at[i].x / 2) * W, at[i].y / 2 * H] // the lines over your picture are steadied too
      for (const [a, b] of LINKS) if (lm[a].visibility > .4 && lm[b].visibility > .4) { const hot = (this.reader.lefty ? [13, 15] : [14, 16]).includes(b); ctx.strokeStyle = hot ? '#d8f24a' : 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.moveTo(...q(a)); ctx.lineTo(...q(b)); ctx.stroke() }
    }
    this.track = this.live ? retarget(this.steady.feed(t, wl), this.reader.lefty) : null; if (this.track) { this.track.air = this.live.air; this.track.sway = this.live.lean; this.track.dip = this.live.dip; this.track.landed = this.live.landed; this.track.t = t }
    if (ev) this.onSwing?.(ev)
  }
}
// ---- face capture ---------------------------------------------------------------------------
let faceLm
export async function captureFace(src, sw, sh) {
  if (!faceLm) {
    const make = async delegate => FaceLandmarker.createFromOptions(await fileset(), { baseOptions: { modelAssetPath: FACE, delegate }, runningMode: 'IMAGE', numFaces: 1 })
    faceLm = await make('GPU').catch(() => make('CPU'))
  }
  const full = document.createElement('canvas'); full.width = sw; full.height = sh; full.getContext('2d').drawImage(src, 0, 0, sw, sh)
  const lm = faceLm.detect(full).faceLandmarks[0]
  if (!lm) return null
  const P = lm.slice(0, 468).map(l => V(l.x * sw, -l.y * sh, -l.z * sw)) // y up, +z toward camera
  // undo head turn using the cheekbones and the forehead-chin axis
  const X = P[454].clone().sub(P[234]).normalize(), Y0 = P[10].clone().sub(P[152]), Z = X.clone().cross(Y0).normalize(), Y = Z.clone().cross(X)
  const inv = new THREE.Matrix4().makeBasis(X, Y, Z).transpose(), c = P[168].clone(), k = .15 / P[234].distanceTo(P[454])
  const pos = [], edge = (P[234].clone().add(P[454]).multiplyScalar(.5)).sub(c).applyMatrix4(inv).z * k
  for (const q of P) { q.sub(c).applyMatrix4(inv).multiplyScalar(k); pos.push(-q.x, q.y + 1.735, -(q.z - edge) + .002) } // photo-left is the person's right
  // crop, and soften baked-in room light so stadium light can take over
  const xs = lm.map(l => l.x * sw), ys = lm.map(l => l.y * sh), x0 = Math.min(...xs) - 12, y0 = Math.min(...ys) - 12, cw = Math.max(...xs) - x0 + 12, chh = Math.max(...ys) - y0 + 12
  const N = 512, cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(full, x0, y0, cw, chh, 0, 0, N, N)
  const sm = document.createElement('canvas'); sm.width = sm.height = 8; const sg = sm.getContext('2d'); sg.imageSmoothingQuality = 'high'; sg.drawImage(cv, 0, 0, 8, 8)
  const bl = document.createElement('canvas'); bl.width = bl.height = N; const bg = bl.getContext('2d'); bg.imageSmoothingQuality = 'high'; bg.drawImage(sm, 0, 0, N, N)
  const im = g.getImageData(0, 0, N, N), lo = bg.getImageData(0, 0, N, N).data, d = im.data, lum = (a, i) => a[i] * .3 + a[i + 1] * .59 + a[i + 2] * .11
  const uvAt = i => [(lm[i].x * sw - x0) / cw, (lm[i].y * sh - y0) / chh]
  let mid = 0; for (const i of [50, 280, 151, 5]) { const [u, v] = uvAt(i); mid += lum(lo, ((v * N | 0) * N + (u * N | 0)) * 4) / 4 }
  for (let i = 0; i < d.length; i += 4) { const f = Math.min(1.7, Math.max(.6, (mid / Math.max(20, lum(lo, i))) ** .6)); d[i] *= f; d[i + 1] *= f; d[i + 2] *= f }
  g.putImageData(im, 0, 0)
  const sk = [0, 0, 0]; let n = 0
  for (const i of [50, 280, 101, 330, 151, 205, 425]) { const [u, v] = uvAt(i); for (let a = -5; a < 6; a++) for (let b = -5; b < 6; b++) { const o = ((((v * N) | 0) + a) * N + ((u * N) | 0) + b) * 4; for (let c = 0; c < 3; c++) sk[c] += d[o + c]; n++ } }
  const ed = FaceLandmarker.FACE_LANDMARKS_TESSELATION, idx = []
  for (let i = 0; i + 2 < ed.length; i += 3) idx.push(ed[i].start, ed[i + 1].start, ed[i + 2].start)
  const uv = []; for (let i = 0; i < 468; i++) uv.push(...uvAt(i).map((v, k) => k ? 1 - v : v))
  const rim = [...new Set(FaceLandmarker.FACE_LANDMARKS_FACE_OVAL.map(e => e.start))]
  return { pos: pos.map(v => +v.toFixed(5)), uv: uv.map(v => +v.toFixed(4)), idx, rim, img: cv.toDataURL('image/jpeg', .9), skin: '#' + sk.map(v => Math.round(v / n).toString(16).padStart(2, '0')).join('') }
}
export async function faceMesh(f) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(f.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(f.uv, 2))
  // wind every triangle to face out (-z half)
  const ix = [], P = i => V(f.pos[i * 3], f.pos[i * 3 + 1], f.pos[i * 3 + 2])
  for (let i = 0; i < f.idx.length; i += 3) { const [a, b, c] = f.idx.slice(i, i + 3), n = P(b).sub(P(a)).cross(P(c).sub(P(a))), o = P(a).sub(V(0, 1.7, .03)); n.dot(o) > 0 ? ix.push(a, b, c) : ix.push(a, c, b) }
  g.setIndex(ix); g.computeVertexNormals()
  const c = new Float32Array(468 * 4).fill(1); for (const i of f.rim) c[i * 4 + 3] = 0; g.setAttribute('color', new THREE.BufferAttribute(c, 4))
  const img = new Image(); img.src = f.img; await img.decode()
  const t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true
  return { geometry: g, material: new THREE.MeshPhysicalMaterial({ map: t, vertexColors: true, transparent: true, roughness: .55, clearcoat: .1, clearcoatRoughness: .5, polygonOffset: true, polygonOffsetFactor: -2 }) }
}
