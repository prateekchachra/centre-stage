// Body tracking on its own thread, so a slow camera frame never holds up the picture.
import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision'
let pose
onmessage = async ({ data: d }) => {
  if (d.model) {
    try {
      const files = await FilesetResolver.forVisionTasks(d.wasm, true), make = delegate => PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: d.model, delegate }, runningMode: 'VIDEO', numPoses: 1 })
      // on the processor, not the graphics chip: there it has to queue behind the stadium, and a swing is over before it is read
      pose = await make(d.on || 'CPU').catch(() => make(d.on === 'GPU' ? 'CPU' : 'GPU')); postMessage({ ready: true })
    } catch (e) { postMessage({ error: String(e?.message || e) }) }
    return
  }
  const a = performance.now(); let lm, wl
  try { const r = pose.detectForVideo(d.frame, d.t); lm = r.landmarks[0]; wl = r.worldLandmarks[0] } catch (e) { postMessage({ t: d.t, ms: 0, error: String(e?.message || e) }); d.frame.close(); return }
  d.frame.close(); postMessage({ t: d.t, ms: performance.now() - a, lm, wl })
}
