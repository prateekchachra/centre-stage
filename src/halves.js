// What each of two people reads on their own half of one screen, big enough for the far side of the living room.
import { grade } from './practice.js'
const SAY = {
  serve: ['Raise your free arm to toss', 'Push that hand down first to bounce the ball'], 'swing-serve': ['Reach up and swing!'],
  chip: ['First serve', 'Split step, then a short chip'], attack: ['Second serve', 'Step in and attack'],
}
export const SHOTS = { drop: 'Drop shot', slice: 'Slice', topspin: 'Topspin', heavy: 'Heavy topspin', chip: 'Chip', smash: 'Smash', lob: 'Lob', volley: 'Volley', drive: 'Flat', basic: 'No preparation' }
export class Half {
  constructor(el) {
    this.el = el; el.innerHTML = '<div class="h-call" role="status"></div><div class="h-tm"><p><b></b><span></span></p><div class="d-bar"></div><p class="d-ends"><span>Early</span><span>On time</span><span>Late</span></p></div><p class="h-shot"></p><div class="h-ask"></div>'
    for (const k of ['call', 'tm', 'shot', 'ask']) this[k + 'El'] = el.querySelector('.h-' + k); this.clear()
  }
  clear() { this.taps = []; this.tmT = this.shotT = 0; for (const e of [this.callEl, this.tmEl, this.shotEl, this.askEl]) e.classList.remove('on'); this.tmEl.querySelector('.d-bar').replaceChildren() }
  ask(k) { const t = SAY[k]; this.askEl.classList.toggle('on', !!t); if (t) { this.askEl.textContent = t[0]; if (t[1]) { const s = document.createElement('small'); s.textContent = t[1]; this.askEl.append(s) } } }
  call(t, c = '') { const e = this.callEl; e.textContent = t; e.className = 'h-call ' + c; void e.offsetWidth; e.classList.add('on') }
  shot(kmh, name) { this.shotEl.textContent = `${name ? name + ', ' : ''}${kmh} km/h`; this.shotEl.classList.add('on'); this.shotT = 2.4 }
  timed(ms) {
    if (!isFinite(ms)) return; ms = Math.round(ms); const L = this.taps, e = this.tmEl; L.push(ms); if (L.length > 5) L.shift(); this.tmT = 3.2
    e.querySelector('b').textContent = grade(ms); e.querySelector('span').textContent = Math.abs(ms) <= 40 ? 'right on it' : `${Math.abs(ms)} ms ${ms > 0 ? 'early' : 'late'}`; e.dataset.good = Math.abs(ms) <= 85; e.classList.add('on')
    e.querySelector('.d-bar').replaceChildren(...L.map((v, i) => { const o = document.createElement('i'); o.style.left = 50 - Math.max(-240, Math.min(240, v)) / 5 + '%'; o.style.opacity = .2 + .8 * ((i + 1) / L.length) ** 2; if (i === L.length - 1) o.className = 'now'; return o }))
  }
  step(dt) { if ((this.tmT -= dt) < 0) this.tmEl.classList.remove('on'); if ((this.shotT -= dt) < 0) this.shotEl.classList.remove('on') }
}
