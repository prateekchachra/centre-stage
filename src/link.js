// Two browsers, joined directly. A public PeerJS server introduces them by a one-off code; after that the game, and the talking
// if it is switched on, go straight from one to the other. The camera's picture is never part of it.
import * as THREE from 'three'
const PRE = 'centre-stage-', ABC = 'abcdefghjkmnpqrstuvwxyz23456789'
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), v => ABC[v % ABC.length]).join('')
export const isCode = c => typeof c === 'string' && /^[a-z0-9]{12}$/.test(c)
const WHY = { 'peer-unavailable': 'That invite is no longer open. Ask your friend for a new link.', network: 'The connection service cannot be reached. Check your internet and try again.', 'server-error': 'The connection service is not answering. Try again in a minute.', 'browser-incompatible': 'This browser cannot connect two players. Try a recent Chrome, Edge or Safari.' }
export class Link {
  constructor(on) { this.on = on; this.rtt = .08; this.open = false; this.heard = 0; this.seq = 0; this.seen = -1; this.audio = null; this.mic = null }
  async start(id) {
    const { Peer } = await import('peerjs'); if (this.closed) return
    return this.peer = await new Promise((ok, no) => {
      const p = id ? new Peer(id, { debug: 0 }) : new Peer({ debug: 0 }), late = setTimeout(() => { p.destroy(); no(new Error(WHY.network)) }, 15000)
      p.on('open', () => { clearTimeout(late); ok(p) }); p.on('error', e => { clearTimeout(late); const t = WHY[e.type] || 'The connection failed. Try again.'; this.open ? 0 : (no(new Error(t)), this.on.lost?.(t)) })
      p.on('disconnected', () => { if (!this.closed && !this.open) setTimeout(() => !this.closed && !p.destroyed && p.disconnected && p.reconnect(), 1500) })
      p.on('call', c => { if (c.peer !== this.them) return c.close(); c.answer(); c.on('stream', s => { const a = this.audio ??= new Audio(); a.srcObject = s; a.play().catch(() => {}) }) }) // listen only: your own microphone is its own call
    })
  }
  /** Open the door and wait for one person. */
  async host() { const code = newCode(); await this.start(PRE + code); if (this.closed) return; this.peer.on('connection', c => { if (this.them && c.peer !== this.them) return c.on('open', () => c.close()); this.them = c.peer; this.wire(c) }); return code }
  async join(code) {
    if (!isCode(code)) throw new Error(WHY['peer-unavailable'])
    await this.start(); if (this.closed) return; this.them = PRE + code
    this.wire(this.peer.connect(this.them, { label: 'game', reliable: true, serialization: 'json' })); this.wire(this.peer.connect(this.them, { label: 'body', reliable: false, serialization: 'json' }))
    this.late = setTimeout(() => { if (!this.open) this.lose('Could not reach your friend. One of your networks may be blocking direct connections: try another network or a phone hotspot.') }, 25000)
  }
  wire(c) {
    if (c.label !== 'game' && c.label !== 'body') return c.close()
    c.on('open', () => { this[c.label] = c; if (c.label === 'game') { clearTimeout(this.late); this.open = true; this.heard = performance.now(); this.beat = setInterval(() => this.pulse(), 1000); this.pulse(); if (this.mic) this.ring(); this.on.open?.() } })
    c.on('data', m => {
      if (!m || typeof m !== 'object' || Array.isArray(m)) return; this.heard = performance.now()
      if (m.k === 'ping') return this.send({ k: 'pong', t: m.t }); if (m.k === 'pong') { const r = (performance.now() - m.t) / 1000; if (r >= 0 && r < 3) this.rtt += (Math.min(.6, r) - this.rtt) * .3; return }
      if (m.k === 'bye') return this.lose('left'); if (m.k === 'body') { if (!(m.q > this.seen)) return; this.seen = m.q; return this.on.body?.(m) }
      this.on.message?.(m)
    })
    c.on('close', () => { if (c.label === 'game') this.lose('left') }); c.on('error', () => {})
  }
  pulse() { this.send({ k: 'ping', t: performance.now() }); if (performance.now() - this.heard > 9000) this.lose('dropped') }
  send(m) { if (this.game?.open) this.game.send(m) }
  sendBody(m) { const c = this.body?.open ? this.body : this.game; if (c?.open && (c.dataChannel?.bufferedAmount || 0) < 20000) c.send({ ...m, k: 'body', q: this.seq++ }) }
  lose(why) { if (this.closed) return; const was = this.open; this.close(false); this.on.lost?.(why, was) }
  ring() { this.call = this.peer.call(this.them, this.mic) }
  /** Switch your microphone on (the browser asks first) or off. */
  async talk(yes) {
    if (yes && !this.mic) { const s = await navigator.mediaDevices.getUserMedia({ video: false, audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); if (this.closed) return s.getTracks().forEach(t => t.stop()); this.mic = s; if (this.open) this.ring() }
    this.mic?.getAudioTracks().forEach(t => t.enabled = yes); this.talking = yes
  }
  close(say = true) { if (this.closed) return; if (say) this.send({ k: 'bye' }); this.closed = true; this.open = false; clearInterval(this.beat); clearTimeout(this.late); this.mic?.getTracks().forEach(t => t.stop()); if (this.audio) { this.audio.pause(); this.audio.srcObject = null } const p = this.peer; setTimeout(() => p?.destroy(), say ? 250 : 0) }
}
// ---- a body, small enough to send thirty times a second ----------------------------------------
const DIRS = ['uaR', 'faR', 'uaL', 'faL', 'thR', 'snR', 'thL', 'snL'], r2 = v => Math.round(v * 100) / 100
export const pack = t => t && { d: DIRS.flatMap(k => [r2(t[k].x), r2(t[k].y), r2(t[k].z)]), a: [t.yaw, t.hipYaw, t.pitch, t.roll, t.hands, t.air || 0].map(r2), g: t.grip ? [r2(t.grip.x), r2(t.grip.y), r2(t.grip.z)] : 0, l: t.legs ? 1 : 0, o: t.landed ? 1 : 0 }
export function unpack(p) {
  if (!p || !Array.isArray(p.d) || p.d.length !== 24 || !Array.isArray(p.a) || p.a.length !== 6 || ![...p.d, ...p.a].every(Number.isFinite)) return null
  const vec = a => { const v = new THREE.Vector3(...a); return v.lengthSq() > .01 && v.lengthSq() < 9 ? v.normalize() : new THREE.Vector3(0, -1, 0) }, c = (v, m) => Math.max(-m, Math.min(m, v)), o = {}
  DIRS.forEach((k, i) => o[k] = vec(p.d.slice(i * 3, i * 3 + 3))); const [yaw, hipYaw, pitch, roll, hands, air] = p.a
  return Object.assign(o, { yaw: c(yaw, 1.5), hipYaw: c(hipYaw, 1.2), pitch: c(pitch, .5), roll: c(roll, .5), hands: Math.max(0, Math.min(2, hands)), air: Math.max(0, Math.min(.6, air)), legs: !!p.l, landed: !!p.o, grip: Array.isArray(p.g) && p.g.length === 3 && p.g.every(Number.isFinite) ? vec(p.g) : null })
}
const hex = (v, d) => /^#[0-9a-f]{6}$/i.test(v) ? v : d, from = (v, a) => a.includes(v) ? v : a[0], str = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f<>&"]/g, '').slice(0, n).trim() : ''
/** What the other side says about itself, with anything unexpected left out. A face photo is neither sent nor accepted. */
export function guest(m) {
  const l = m.look || {}, p = Math.round(l.person)
  return { name: str(m.name, 16) || 'Friend', title: from(m.title, ['', 'Mr', 'Ms']), look: { person: p >= 0 && p <= 9 ? p : 0, lefty: !!l.lefty, backhand: from(l.backhand, ['two', 'one']), hair: from(l.hair, ['short', 'crop', 'curly', 'bob', 'long', 'ponytail', 'braid', 'none']), top: from(l.top, ['band', 'cap', 'none']), eyes: from(l.eyes, ['brown', 'blue', 'green']), frame: from(l.frame, ['apex', 'viento', 'forge']), face: null, skin: hex(l.skin, '#c68c66'), hairColor: hex(l.hairColor, '#1d1410'), shirt: hex(l.shirt, '#2a6fdb'), shorts: hex(l.shorts, '#1c2430'), shoes: hex(l.shoes, '#ffffff'), topColor: hex(l.topColor, '#ffffff'), racquet: hex(l.racquet, '#c8102e') } }
}
export const mine = s => { const { face, mesh, build, name, title, ...look } = s.look; return { name: s.look.name, title: s.look.title, look } }
