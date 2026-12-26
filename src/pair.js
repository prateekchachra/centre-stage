// Two people, one camera. Each has a tracker and a thread of their own, looking at their own side of the picture, so nobody waits for the other and nobody is mistaken for the other.
import { Tracker, LINKS } from './tracker.js'
import { Steady } from './follow.js'
const WIDE = .62, COLORS = ['#d8f24a', '#5ec8ff']
export class Pair {
  /** p[0] stands on the left of the mirrored picture, as they see themselves; the camera sees them on its right. */
  constructor(canvas) {
    this.canvas = canvas; this.p = [new Tracker(null), new Tracker(null)]; const [l, r] = this.p
    l.crop = [1 - WIDE, WIDE]; l.own = [.5, 1]; r.crop = [0, WIDE]; r.own = [0, .5]; this.lines = [new Steady(), new Steady()]
  }
  async start(stream) { const [l, r] = this.p; await l.start(stream); if (l.stream) await r.start(l.stream.clone()) }
  stop() { this.p.forEach(t => t.stop()) }
  get ready() { return this.p.every(t => t.live) }
  draw() {
    const c = this.canvas, g = c.getContext('2d'), W = c.width, H = c.height, v = this.p[0].video; if (v.readyState < 2) return
    g.save(); g.translate(W, 0); g.scale(-1, 1); g.drawImage(v, 0, 0, W, H); g.restore(); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(W / 2 - 1, 0, 2, H)
    this.p.forEach((t, i) => { const lm = t.lm; if (!lm) return this.lines[i] = new Steady(); const at = this.lines[i].feed(performance.now() / 1000, lm.map(p => ({ ...p, x: p.x * 2, y: p.y * 2, z: 0 }))); g.lineWidth = W / 160; g.lineCap = 'round'; g.strokeStyle = COLORS[i]
      for (const [a, b] of LINKS) if (lm[a].visibility > .4 && lm[b].visibility > .4) { g.beginPath(); g.moveTo((1 - at[a].x / 2) * W, at[a].y / 2 * H); g.lineTo((1 - at[b].x / 2) * W, at[b].y / 2 * H); g.stroke() } })
  }
}
