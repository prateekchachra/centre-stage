// Body tracking on its own thread, so a slow camera frame never holds up the picture.
import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision'
let pose, clock = 0, was = null, make = null, sick = 0
/** The model breaks for good if time ever runs backwards, and a camera that is started again brings a clock of its own. So the model gets one that only counts up. */
const tick = t => { clock += was === null ? 1 : Math.min(200, Math.max(1, t - was)); was = t; return clock }
// The model thinks on the processor, yet it sends every picture to the graphics chip and reads it straight back, and that read queues behind the whole stadium. We already hold the pixels, so hand them over instead.
let held = null, cpu = false
if (self.WebGL2RenderingContext) { const P = WebGL2RenderingContext.prototype, read = P.readPixels; P.readPixels = function (x, y, w, h, f, t, to, at = 0) { if (held && !x && !y && w === held.width && h === held.height && f === 6408 && t === 5121 && to?.BYTES_PER_ELEMENT === 1) { to.set(held.data, at); return } return read.apply(this, arguments) }
  const put = P.texImage2D; P.texImage2D = function (...a) { return cpu && held && a[5] === held ? put.call(this, a[0], a[1], a[2], held.width, held.height, 0, a[3], a[4], null) : put.apply(this, a) } } // nothing will look at it there: only its size matters
let raw
/** Brightness and colour difference to red, green and blue. */
async function colour(f, x, w, H) {
  const r = f.visibleRect, rect = { x: r.x + x, y: r.y, width: w, height: H }, n = f.allocationSize({ rect }); if (raw?.length !== n) raw = new Uint8Array(n)
  const at = await f.copyTo(raw, { rect }), nv = f.format === 'NV12', [Y, U, V] = at, step = nv ? 2 : 1, full = f.colorSpace?.fullRange, k = full ? 256 : 298, o = full ? 0 : 16, hd = f.colorSpace?.matrix === 'bt709', [rv, gu, gv, bu] = (hd ? [403, 48, 120, 475] : [359, 88, 183, 454]).map(v => full ? v : v * 1.138 | 0)
  const im = new ImageData(w, H), d = im.data
  for (let y = 0, i = 0; y < H; y++) {
    let p = Y.offset + y * Y.stride, u = U.offset + (y >> 1) * U.stride, v = nv ? u + 1 : V.offset + (y >> 1) * V.stride
    for (let c = 0; c < w; c += 2, u += step, v += step) { const cu = raw[u] - 128, cv = raw[v] - 128, R = rv * cv + 128, G = 128 - gu * cu - gv * cv, B = bu * cu + 128; for (let j = 0; j < 2; j++, i += 4) { const l = (raw[p++] - o) * k; d[i] = l + R >> 8; d[i + 1] = l + G >> 8; d[i + 2] = l + B >> 8; d[i + 3] = 255 } }
  }
  return im
}
let board, plain = false
/** The part of the picture this player is in, as pixels. `own`: the neighbour's side is painted over. */
async function pixels({ frame: f, part, own }) {
  const W = f.displayWidth || f.width, H = f.displayHeight || f.height, x = part ? Math.round(part[0] * W / 2) * 2 : 0, w = part ? Math.min(W - x, Math.round(part[1] * W / 2) * 2) : W; let im
  if (f.copyTo && !plain) try {
    if (f.format === 'NV12' || f.format === 'I420') im = await colour(f, x, w, H) // a camera's own format: asking the browser to convert it would queue behind the stadium again
    else { const d = new Uint8ClampedArray(w * H * 4); await f.copyTo(d, { format: 'RGBA', rect: { x, y: 0, width: w, height: H }, layout: [{ offset: 0, stride: w * 4 }] }); if (d[3]) im = new ImageData(d, w, H); else plain = true }
  } catch { plain = true } // not every browser can
  if (!im) { board ??= new OffscreenCanvas(w, H).getContext('2d', { willReadFrequently: true }); const c = board.canvas; if (c.width !== w || c.height !== H) { c.width = w; c.height = H } board.drawImage(f, x, 0, w, H, 0, 0, w, H); im = board.getImageData(0, 0, w, H) }
  if (own) { const a = Math.max(0, Math.round(own[0] * W - x)), b = Math.min(w, Math.round(own[1] * W - x)), d = new Uint32Array(im.data.buffer); for (let y = 0; y < H; y++) { d.fill(0xff777777, y * w, y * w + a); d.fill(0xff777777, y * w + b, (y + 1) * w) } }
  return im
}
onmessage = async ({ data: d }) => {
  if (d.model) {
    try {
      const files = await FilesetResolver.forVisionTasks(d.wasm, true); make = delegate => PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: d.model, delegate }, runningMode: 'VIDEO', numPoses: 1 })
      // on the processor, not the graphics chip: there it has to queue behind the stadium, and a swing is over before it is read
      const first = d.on || 'CPU'; cpu = first === 'CPU'; pose = await make(first).catch(() => { cpu = !cpu; return make(first === 'GPU' ? 'CPU' : 'GPU') }); postMessage({ ready: true })
    } catch (e) { postMessage({ error: String(e?.message || e) }) }
    return
  }
  const a = performance.now(); let lm, wl
  try { held = await pixels(d); const r = pose.detectForVideo(held, tick(d.t)); lm = r.landmarks[0]; wl = r.worldLandmarks[0]; sick = 0 } catch (e) { postMessage({ t: d.t, turn: d.turn, ms: 0, error: String(e?.message || e) }); d.frame.close(); if (++sick === 3) { const old = pose; clock = 0; was = null; pose = await make('CPU').then(p => { cpu = true; return p }).catch(() => old) } return } // a model that keeps failing is replaced
  d.frame.close(); postMessage({ t: d.t, turn: d.turn, ms: performance.now() - a, lm, wl })
}
