// Body tracking on its own thread, so a slow camera frame never holds up the picture.
import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision'
let pose, clock = 0, was = null, make = null, sick = 0
/** The model breaks for good if time ever runs backwards, and a camera that is started again brings a clock of its own. So the model gets one that only counts up. */
const tick = t => { clock += was === null ? 1 : Math.min(200, Math.max(1, t - was)); was = t; return clock }
onmessage = async ({ data: d }) => {
  if (d.model) {
    try {
      const files = await FilesetResolver.forVisionTasks(d.wasm, true); make = delegate => PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: d.model, delegate }, runningMode: 'VIDEO', numPoses: 1 })
      // on the processor, not the graphics chip: there it has to queue behind the stadium, and a swing is over before it is read
      pose = await make(d.on || 'CPU').catch(() => make(d.on === 'GPU' ? 'CPU' : 'GPU')); postMessage({ ready: true })
    } catch (e) { postMessage({ error: String(e?.message || e) }) }
    return
  }
  const a = performance.now(); let lm, wl
  try { const r = pose.detectForVideo(d.frame, tick(d.t)); lm = r.landmarks[0]; wl = r.worldLandmarks[0]; sick = 0 } catch (e) { postMessage({ t: d.t, turn: d.turn, ms: 0, error: String(e?.message || e) }); d.frame.close(); if (++sick === 3) { const old = pose; clock = 0; was = null; pose = await make('CPU').catch(() => old) } return } // a model that keeps failing is replaced
  d.frame.close(); postMessage({ t: d.t, turn: d.turn, ms: performance.now() - a, lm, wl })
}
