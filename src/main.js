import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { follow } from './sun.js'
import { Glow } from './glow.js'
import { wind } from './cloth.js'
import { surf, surfacesReady } from './surface.js'
import { FRAMES } from './racquet.js'
import { SLAMS, atSession } from './slams.js'
import { buildStadium, crowdU } from './stadium.js'
import { crowdStep, seatCrowd, orderPrints } from './crowd.js'
import { Actor } from './actor.js'
import { DEFAULT_LOOK } from './human.js'
import { loadPeople, loadWomen } from './people.js'
import { Game } from './game.js'
import { ROUNDS, ME, enter, mend, bracket, rival as rivalOf, form, played, champion, sessionOf } from './draw.js'
import { makeTrophy, Confetti } from './trophy.js'
import { Framing } from './framing.js'
import { makeBall } from './ball.js'
import { Habits } from './habits.js'
import { grade as gradeOf, Practice } from './practice.js'
import { Duel, Rally } from './duel.js'
import { Room, round } from './room.js'
import { distant } from './coarse.js'
import { Half, SHOTS } from './halves.js'
import { Pair } from './pair.js'
import { Link, pack, unpack, guest, mine } from './link.js'
import { Tracker, captureFace, faceMesh } from './tracker.js'
import { Sound } from './audio.js'
import { Ceremony } from './ceremony.js'
import { Commentary } from './commentary.js'
import { COURT, R } from './physics.js'
import { Marks } from './marks.js'
import { Recorder, Highlight } from './highlight.js'

const $ = s => document.querySelector(s), body = document.body
const params = new URLSearchParams(location.search)
// ---- saved choices ---------------------------------------------------------------------------
const store = { slam: 'rg', session: 'evening', look: { ...DEFAULT_LOOK, person: 0, backhand: 'two', name: 'Player', title: '', shirt: '#f1efe9', shorts: '#27354a' }, opp: { name: 'Lindqvist', title: 'Mr' }, level: 'easy', mode: 'short', support: 80, voice: true, box: true, winners: true, ring: true, meter: true, umpire: 'm', tour: 'm', kept: {}, duo: 'match', talk: true, drill: 'rally', rallied: false, realUmp: false, pace: 'auto', bias: 0, place: 'room', mate: { name: '', lefty: false, level: 'easy' } }
try { const s = JSON.parse(localStorage.getItem('centre-stage')); if (s) Object.assign(store, s, { look: { ...store.look, ...s.look }, mate: { ...store.mate, ...s.mate } }); if (s && !s.renamed) for (const o of [store.opp, store.kept?.m?.them, store.kept?.f?.them]) if (o) o.name = { Nadal: 'Lindqvist', Swiatek: 'Moreau' }[o.name] || o.name; store.renamed = true } catch {} // once: the first opponents had other names
if (!store.realUmp) { store.realUmp = true; store.umpire = 'm' } // the recorded umpire is a man: heard first, the choice stays yours
if (!store.rallied) { store.rallied = true; store.drill = 'rally' } // Training opens on the rally the first time it is there
const save = () => { try { localStorage.setItem('centre-stage', JSON.stringify(store, (k, v) => k === 'mesh' ? undefined : v)) } catch {} }

// ---- renderer --------------------------------------------------------------------------------
let gl; try { gl = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: false, powerPreference: 'high-performance' }) } catch (e) { window.stuck('gl'); throw e }
gl.debug.checkShaderErrors = import.meta.env?.DEV ?? false // asking after every program makes the browser build them one by one
// Light: for a computer without a strong graphics card. Chosen by timing the first pictures, or because the last visit never got as far as the menu
const note = k => { try { return localStorage.getItem(k) } catch {} }, jot = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k) } catch {} }
let light = params.has('light') || !!note('cs-light') || !!note('cs-opening') || gl.capabilities.maxTextureSize < 8192, slow = false
if (!params.has('auto')) jot('cs-opening', '1')
$('#gl').addEventListener('webglcontextlost', () => { dbg.freeze = true; jot('cs-opening', '1'); body.dataset.screen = 'load'; window.stuck('card') }) // the card ran out of memory or time: the next try starts light
gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap; gl.toneMapping = THREE.AgXToneMapping
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(48, 1, .1, 900)
const comp = new EffectComposer(gl, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }))
const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .2, .5, 1)
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, tint: { value: new THREE.Vector3(1, 1, 1) }, punch: { value: .85 }, split: { value: 0 }, t: { value: 0 }, px: { value: new THREE.Vector2(1, 1) }, crisp: { value: .22 } },
  vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }',
  fragmentShader: `varying vec2 v; uniform sampler2D tDiffuse; uniform vec3 tint; uniform float t,punch,split,crisp; uniform vec2 px;
float lu(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
// Bright edges come out of the scene in steps. Look at the four corners, find which way the edge runs, and blend along it.
vec3 soft(vec2 p,out float edge){ vec3 m=texture2D(tDiffuse,p).rgb; float a=lu(texture2D(tDiffuse,p+vec2(-1.,-1.)*px).rgb), b=lu(texture2D(tDiffuse,p+vec2(1.,-1.)*px).rgb), e=lu(texture2D(tDiffuse,p+vec2(-1.,1.)*px).rgb), f=lu(texture2D(tDiffuse,p+px).rgb), o=lu(m), lo=min(o,min(min(a,b),min(e,f))), hi=max(o,max(max(a,b),max(e,f)));
 edge=smoothstep(.05,.14,(hi-lo)/max(.25,hi)); if(edge<=0.) return m; vec2 d=vec2(-((a+b)-(e+f)),(a+e)-(b+f)); d=clamp(d/(min(abs(d.x),abs(d.y))+max((a+b+e+f)*.03125,.0078)),-8.,8.)*px;
 vec3 x=.5*(texture2D(tDiffuse,p+d*(-1./6.)).rgb+texture2D(tDiffuse,p+d*(1./6.)).rgb), y=x*.5+.25*(texture2D(tDiffuse,p-d*.5).rgb+texture2D(tDiffuse,p+d*.5).rgb); float l=lu(y); return mix(m,l<lo||l>hi?x:y,edge); }
void main(){ vec2 c=v-.5; float r=dot(c,c), edge; vec3 k=soft(v,edge); k.r+=(texture2D(tDiffuse,v-c*r*.006).r-texture2D(tDiffuse,v).r)*(1.-edge); k.b+=(texture2D(tDiffuse,v+c*r*.006).b-texture2D(tDiffuse,v).b)*(1.-edge);
 { vec3 a=texture2D(tDiffuse,v+vec2(px.x,0.)).rgb, b=texture2D(tDiffuse,v-vec2(px.x,0.)).rgb, e=texture2D(tDiffuse,v+vec2(0.,px.y)).rgb, f=texture2D(tDiffuse,v-vec2(0.,px.y)).rgb; vec3 lo=min(k,min(min(a,b),min(e,f))), hi=max(k,max(max(a,b),max(e,f))); k=clamp(k+(k-(a+b+e+f)*.25)*crisp*(1.-edge),lo,hi); } // as sharp as the neighbours allow, so no halo
 k*=tint; k=mix(k,k*k*(3.-2.*k),punch); float g=dot(k,vec3(.2126,.7152,.0722)); k=max(mix(vec3(g),k,1.+.3*(1.-smoothstep(.15,.6,max(k.r,max(k.g,k.b))-min(k.r,min(k.g,k.b))))),0.); float lum=dot(k,vec3(.2126,.7152,.0722)); k=mix(k,vec3(lum),split*.22*(1.-smoothstep(.02,.35,lum))); k*=mix(vec3(1.),mix(vec3(.88,.97,1.13),vec3(1.04,1.,.95),smoothstep(.03,.5,lum)),split); k*=1.-r*(.2+.35*split); // cool shade, warm light; film contrast, and a little more life in quiet colours than in loud ones
 float n=fract(sin(dot(gl_FragCoord.xy+t,vec2(12.9898,78.233)))*43758.5453); k+=(n-.5)*.014; gl_FragColor=vec4(k,1.); }`,
})
const plain = () => { light = true; const t = comp.renderTarget2; if (t.samples) { t.samples = 0; t.dispose() } }; if (light) plain() // the last pass still smooths edges
comp.renderTarget1.samples = 0 // only the scene needs smooth edges, not the finishing passes
{ const f = bloom.setSize.bind(bloom); bloom.setSize = (w, h) => f(w / 2, h / 2) } // glow is soft anyway
comp.renderTarget2.depthTexture = new THREE.DepthTexture(4, 4, THREE.FloatType); const glow = new Glow(); { const r = comp.render.bind(comp); comp.render = d => { comp.readBuffer = comp.renderTarget2; comp.writeBuffer = comp.renderTarget1; if (glow.enabled = !!venue) venue.sun ? glow.aim(pass.camera, venue.sun[0], venue.sky.material.uniforms.sun.value, T, 1 - venue.sky.material.uniforms.veil.value * .85) : glow.aim(pass.camera); r(d) } } // the scene, with its depth, always lands in the second buffer
const pass = new RenderPass(scene, cam); comp.addPass(pass); comp.addPass(glow); comp.addPass(bloom); comp.addPass(new OutputPass()); comp.addPass(grade)
let dpr = Math.min(devicePixelRatio, 2), tuned = false
let split = false, lone = 0 // two people on one screen: two pictures, side by side
const size = () => { const w = innerWidth, h = innerHeight, one = split ? w / 2 : w; dpr = Math.min(dpr, Math.sqrt(3.4e6 / (w * h))) // never more pixels than a good laptop can draw sixty times a second, however large the television. The words on top stay as sharp as the screen
  gl.setPixelRatio(dpr); gl.setSize(w, h, false); comp.setPixelRatio(dpr); comp.setSize(one, h); for (const c of split ? halves.map(o => o.cam) : [cam]) { c.aspect = one / h; c.updateProjectionMatrix() } }
let area = innerWidth * innerHeight; addEventListener('resize', () => { const a = innerWidth * innerHeight; dpr = Math.min(devicePixelRatio, 2, dpr * Math.sqrt(area / a)); area = a; size() }) // another window size, the same amount of work
/** Behind the loading screen: time a few pictures at two sizes and keep the sharpest one this machine can draw sixty times a second. */
/** Hand every program to the graphics card at once and wait without freezing. Windows translates each into its own language first, which can take seconds apiece, so they are built side by side and the bar counts them. */
async function first() { // the first picture, and how long the next one takes
  const g = gl.getContext(), px = new Uint8Array(4), draw = () => { const a = performance.now(); comp.render(); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); return performance.now() - a }, air = () => new Promise(r => setTimeout(r, 20))
  if (tuned) return comp.render(); const was = dpr; dpr = Math.min(dpr, 1); size(); draw(); await air(); let ms = draw(); for (let i = 0; i < 3 && ms > 70 && ms < 400; i++) { await air(); ms = Math.min(ms, draw()) } if (ms > 70) { slow = true; plain(); await air() } dpr = was; if (!slow) size()
}
async function prepare(progress) {
  const was = gl.getRenderTarget(); gl.setRenderTarget(comp.renderTarget2); gl.compile(scene, cam); gl.setRenderTarget(was); gl.getContext().flush()
  for (let least = 0; ;) { const all = gl.info.programs, done = all.filter(p => p.isReady()).length; least = Math.max(least, done / all.length); progress(least); if (done === all.length) return; await new Promise(r => setTimeout(r, 40)) }
}
function tune() {
  if (tuned) return; tuned = true; if (light) { if (slow) { dpr = Math.max(.6, Math.min(dpr, 1) * .8); size() } else { dpr = Math.min(dpr, 1.25); size() } return } const g = gl.getContext(), px = new Uint8Array(4), top = dpr, done = () => g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px)
  const time = d => { dpr = d; size(); comp.render(); comp.render(); done(); let best = 1e9; for (let r = 0; r < 3; r++) { const a = performance.now(); for (let i = 0; i < 4; i++) comp.render(); done(); best = Math.min(best, (performance.now() - a) / 4) } return best }
  const low = Math.max(1, top * .6); { dpr = low; size(); comp.render(); done(); const a = performance.now(); comp.render(); done(); if (performance.now() - a > 45) return } // a slow card: stay small, and do not make it prove it
  dpr = top; size(); if (top <= 1.05) return; const a = time(low), b = time(top), k = (b - a) / (top * top - low * low), want = 11.5
  dpr = b <= want || k <= 0 ? top : Math.min(top, Math.max(1, Math.sqrt(Math.max(1, low * low + (want - a) / k)))); size()
}

// ---- world -----------------------------------------------------------------------------------
let venue = null, slam = null, game = null, useCam = false, link = null, friend = null // friend: whoever is across the net in a game for two
let rival = null // in a Grand Slam, whoever the draw has put there
const foe = () => friend || rival || store.opp
const THEM = { m: { skin: '#b98258', person: 2, hair: 'long', hairColor: '#1a110c' }, f: { skin: '#e0ac8a', person: 5, hair: 'ponytail', hairColor: '#8a5a2c' } } // who is across the net on each tour
const sound = new Sound(), me = new Actor(store.look, false), opp = new Actor({ ...THEM.m, shirt: '#f6f6f2', shorts: '#26303c', top: 'band', topColor: '#ffffff', racquet: '#f0e02a', frame: 'viento' }, true)
const mini = $('#mini'), tracker = new Tracker($('#cam'))
scene.add(me.group, opp.group)
// ball with felt and seam
const ball = makeBall(); scene.add(ball); const spare = ball.clone(); spare.visible = false; scene.add(spare) // the one a ball kid throws
const blob = new THREE.Mesh(new THREE.CircleGeometry(.09, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: .4, depthWrite: false })); scene.add(blob)
// motion blur behind a fast ball: one soft streak, brightest at the ball
const trU = { a: { value: new THREE.Vector3() }, b: { value: new THREE.Vector3() }, c: { value: new THREE.Vector3() } }, trail = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 24, 1), new THREE.ShaderMaterial({
  uniforms: trU, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  vertexShader: `uniform vec3 a,b,c; varying vec2 v; void main(){ v=uv; float t=uv.x; vec3 p=t<.5?mix(a,b,t*2.):mix(b,c,t*2.-1.), d=normalize((t<.5?a-b:b-c)+vec3(1e-5)), s=normalize(cross(d,cameraPosition-p)); p+=s*(uv.y-.5)*${(R * 1.9).toFixed(4)}*(1.-.55*t); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
  fragmentShader: 'varying vec2 v; void main(){ float e=1.-pow(abs(v.y*2.-1.),2.); gl_FragColor=vec4(.82,.9,.38,e*pow(1.-v.x,1.6)*.34); }' })); trail.frustumCulled = false; scene.add(trail)
const habits = new Habits([me, opp], () => spare, { bounce: (at, v) => slam && sound.bounce(slam.kind, at.z < 0, at.x / 7, v), catch: at => sound.cloth?.(.5) })
const nowhere = () => Array.from({ length: 3 }, () => new THREE.Vector3(0, -5, 0)), past = nowhere()
// one screen for two: what belongs to each half
let room = null, pair = null, couch = false
const halves = [0, 1].map(i => ({ i, cam: new THREE.PerspectiveCamera(58, 1, .1, 900), P: new THREE.Vector3(), L: new THREE.Vector3(), framing: new Framing(), past: nowhere(), way: undefined }))
// what the match leaves on the ground
const marks = new Marks(scene), lastSq = [0, 0]
;[me, opp].forEach((a, i) => a.onFoot = (kind, e) => {
  if (!slam || screen === 'player') return; const k = slam.kind, pan = room ? i ? .45 : -.45 : Math.max(-1, Math.min(1, e.x / 7)), far = room ? 0 : i, g = Math.min(1, .3 + e.speed * .12 + e.fall * .12)
  if (kind === 'land') { marks.print(e.x, e.z, e.yaw, e.right, g); if (screen === 'play') { sound.step(k, g, pan, far); if (!far && g > .62) sound.cloth(g) } if (k === 1 && g > .6) puff(e.x, e.z, 4, .5) }
  else { marks.slide(e.ax, e.az, e.x, e.z, e.v); if (k === 1) puff(e.x, e.z, 3, .8, a.vx, a.vz) }
  const sq = kind === 'land' ? e.turn > 19 && e.speed > 2.2 : e.long // rubber cries out on a hard stop or a sharp turn, and a shoe is heard sliding only when it really slides
  if (sq && T - lastSq[i] > (kind === 'land' ? 1.6 : .7) && screen === 'play') { lastSq[i] = T; k === 0 ? (kind === 'slide' && sound.skid(Math.min(1, .35 + e.v * .16), pan, far), sound.squeak(Math.min(1, .4 + e.turn * .025), pan, far)) : kind === 'slide' && sound.slide(k, Math.min(1, .35 + e.v * .16), pan, far, .25 + Math.min(.35, e.v * .07)) }
})
const ring = new THREE.Mesh(new THREE.RingGeometry(.91, 1, 64), new THREE.MeshBasicMaterial({ color: '#d8f24a', transparent: true, depthTest: false, side: THREE.DoubleSide })); ring.renderOrder = 9; ring.visible = false; scene.add(ring)
// the three places a serve can go: wide, at the body, down the T. The one your arm picked stays lit for a moment.
const spots = [-1, 0, 1].map(d => { const m = new THREE.Mesh(new THREE.RingGeometry(.26, .46, 48), new THREE.MeshBasicMaterial({ color: '#d8f24a', transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.visible = false; m.userData.d = d; scene.add(m); return m }), spotS = {}
function showWay() { // left, center or right: lit once the arm has shown it
  const g = game; if (!g || g.last !== 0) { if (document.body.dataset.way && g?.phase === 'await') delete document.body.dataset.way } else if (!g.turning && g.went !== undefined) document.body.dataset.way = g.went
}
function showSpots(dt, g = game, h = null) {
  const wait = g && !g.dead && useCam && store.ring && screen === 'play' && g.server === 0 && !cer && !hl, before = wait && ['await', 'toss'].includes(g.phase), sent = wait && g.phase === 'rally' && g.last === 0 && g.serveLive
  let spotT = (h || spotS).spot = before || sent ? 1 : Math.max(0, ((h || spotS).spot || 0) - dt * 1.4); const s = h?.i ? -1 : 1
  for (const m of spots) { const on = sent || !before && spotT > 0 ? g?.went === m.userData.d : before; m.visible = spotT > 0 && !!g && screen === 'play' && on; if (!m.visible) continue; m.position.set(s * g.box * (2.1 + m.userData.d * g.box * 1.45), .012, -5.2 * s); m.material.opacity = (before ? .7 : 1) * spotT }
}
const hawk = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#1b1f10', transparent: true, opacity: .9, polygonOffset: true, polygonOffsetFactor: -4 })); hawk.visible = false; scene.add(hawk)

function free(o) { o.traverse(k => { if (k.userData.part !== undefined) return k.material.dispose(); if (k.geometry && !k.isSkinnedMesh && k.name !== 'keep') k.geometry.dispose?.(); if (k.material) { k.material.map?.dispose(); k.material.dispose?.() } k.shadow?.map?.dispose() }) }
const kit = () => slam.white ? { shirt: '#f7f7f4', shorts: '#f3f3ef' } : { shirt: { ao: '#f0463a', rg: '#1fa39a', uso: '#e9ff4d' }[slam.id], shorts: '#1c2530' }
const T0 = performance.now()
async function loadSlam(id, session = store.session) {
  if (slam?.id === id && slam.session === session) return
  body.classList.add('busy'); $('#loadmsg').textContent = `Walking into ${SLAMS.find(s => s.id === id).arena}…`
  await new Promise(r => setTimeout(r, 60))
  if (venue) { scene.remove(venue.root); free(venue.root); venue.env.dispose() }
  slam = atSession(SLAMS.find(s => s.id === id), session); store.session = session; if (sound.ctx) sound.court(slam.kind); else sound.kind = slam.kind; await seatCrowd(gl, p => { if (screen === 'load') window.loaded(.76 + .08 * p) }, light); venue = buildStadium(slam, gl); scene.add(venue.root); await surfacesReady(); for (const n of ['hard', 'clay', 'grass'].slice(slam.kind, slam.kind + 1).flatMap(k => [k + '_n', k + '_c']).concat('knit_n', 'weave_n', 'terry_n', 'skin_n', 'concrete_n', 'concrete_c', 'felt_n')) gl.initTexture(surf(n).value)
  scene.environment = venue.env; scene.environmentIntensity = slam.env; scene.fog = new THREE.FogExp2(slam.sky.horizon, slam.haze); gl.toneMappingExposure = slam.exposure
  bloom.strength = slam.sky.night ? .3 : .2; bloom.threshold = slam.sky.night ? 2.4 : 3.4; // only a true glint glows, never a sunlit shirt
  grade.uniforms.tint.value.set(...slam.grade); grade.uniforms.split.value = slam.split || 0; glow.u.air.value = slam.air || 0; glow.u.glare.value = slam.glare || 0; venue.lamps.forEach((l, i) => glow.u.lamps.value[i].copy(l))
  document.documentElement.style.setProperty('--a', slam.accent)
  me.slides = opp.slides = slam.kind === 1; me.setLook(soil(store.look))
  opp.setLook({ ...soil(opp.h.look), ...kit() })
  ball.court(slam.kind); ball.castShadow = !venue.sun; suns(); await prepare(p => { if (screen !== 'load') return; window.loaded(.85 + .13 * p); if (performance.now() - T0 > 9000) $('#loadmsg').textContent = `Lighting the court, ${Math.round(p * 100)}%. The first visit is the slowest.` }); if (screen === 'load') $('#loadmsg').textContent = 'Nearly there…'; if (venue.sun) { // the stadium's shadow never changes: draw it once, then leave the shadow maps to the players
    const dyn = [me.group, opp.group, ball], was = dyn.map(o => o.visible), L = venue.sun[0].shadow; dyn.forEach(o => o.visible = false); L.autoUpdate = false; L.needsUpdate = true; gl.shadowMap.needsUpdate = true; if (light && L.mapSize.x > 2048) L.mapSize.set(2048, 2048); suns(); await first(); if (!slow) scene.environment = venue.mirror(scene); dyn.forEach((o, i) => o.visible = was[i]); casters = []; day = drawn = 0; venue.root.traverse(o => { if (o.isMesh && o.castShadow) { casters.push(o); o.castShadow = false } })
  } else await first()
  wind.base = { ao: 2.6, rg: 2.2, wim: 1.7, uso: 3.1 }[id]; wind.dir = { ao: .5, rg: 2.4, wim: 4.1, uso: 5.3 }[id]
  if (['menu', 'player', 'match', 'train', 'friend', 'draw'].includes(screen)) { const f = me.showT; show(screen); me.showT = f; snap = true }
  cam.position.set(0, 2.4, 17); cam.lookAt(0, .4, -3); cam.updateMatrixWorld(); suns(); tune()
  if (friend || rival) dress(foe().look); marks.reset(slam.kind); board(); store.slam = id; save(); menuState()
  body.classList.remove('busy')
}
const suns = () => { if (venue?.sun) [me, opp].forEach((a, i) => { const p = a.group.position; follow(venue.sun[i + 1], p.x, p.y + 1.12, p.z) }); const F = venue?.court?.userData.feet; if (F) [me, opp].forEach((a, i) => { const f = a.gait.f, s = a.s, m = s * a.m, up = a.group.position.y; F[i * 3].set(f.R.x * m, f.R.y + up, f.R.z * s, 1); F[i * 3 + 1].set(f.L.x * m, f.L.y + up, f.L.z * s, 1); F[i * 3 + 2].set(a.x, 1, a.z, 2) }) }
function board() {
  venue?.screen.redraw((c, w, h) => {
    c.fillStyle = '#060d1a'; c.fillRect(0, 0, w, h); c.fillStyle = slam.accent; c.fillRect(0, 0, w, 92); c.fillStyle = '#fff'; c.textBaseline = 'middle'; c.font = '700 56px "Avenir Next Condensed",Arial'; c.fillText(slam.name + (rival ? ` · ${ROUNDS[store.run.log.length - (cer || screen === 'result' ? 1 : 0)] ?? 'Final'}` : ''), 36, 48, w - 60)
    const s = game?.score, n = [store.look.name, foe().name]
    ;[0, 1].forEach(i => { const y = 190 + i * 160; c.font = '700 96px "Avenir Next Condensed",Arial'; c.fillStyle = '#fff'; c.textAlign = 'left'; c.fillText(n[i], 70, y, 560); if (s) { if (s.server === i && s.winner === null) { c.fillStyle = '#d8f24a'; c.beginPath(); c.arc(38, y, 13, 0, 7); c.fill() } c.textAlign = 'center'; c.fillStyle = '#fff'; c.fillText(s.games[i], 740, y); c.fillStyle = '#d8f24a'; c.fillText(s.winner === null ? s.label(i) : '', 900, y) } c.textAlign = 'left' })
  })
}

// ---- menus -----------------------------------------------------------------------------------
let screen = 'load'
const home = () => slam?.session === 'evening' ? (screen === 'player' ? 8.6 : 11.3) : screen === 'player' ? -7 : -12.6 // where your player waits in the menus: in the evening the light only reaches the near half, and comes from behind
const clear = () => slam?.session === 'evening' && screen !== 'player' && cam.aspect > 1 ? .55 : 0 // a step to the side of the low sun: inside its beam the arms fade into the light
function show(s) { screen = s; me.showT = 0; body.dataset.screen = s; const e = s === 'play' || s === 'result' ? 1 : -1; me.s = e; opp.s = -e; if (s === 'player') { me.place(0, 7 * e); opp.place(0, -12.6 * e); spin = 0 } if (s === 'menu' || s === 'match' || s === 'train' || s === 'friend' || s === 'draw') { me.place(0, 12.6 * e); opp.place(0, -12.6 * e) } if (s === 'play' || s === 'result') { me.place(0, 12.6); opp.place(0, -12.6) } else if (slam?.session === 'evening') { me.s = s === 'player' ? -1 : 1; me.place(clear(), home()); opp.s = -1; opp.place(0, -12.6) } } // away from play, stand at the end where the sun is on your face
SLAMS.forEach(s => { const b = document.createElement('button'); b.dataset.id = s.id; b.innerHTML = `<svg aria-hidden="true"><use href="#e-${s.id}"/></svg>${s.name}<span>${s.city}, ${s.surface.toLowerCase()}</span>`; b.onclick = () => loadSlam(s.id); $('#slams').append(b) })
const menuState = () => { document.querySelectorAll('#slams button').forEach(b => b.setAttribute('aria-current', b.dataset.id === slam.id)); $('#venue').textContent = `${slam.arena}, ${slam.city}, ${slam.session} session. ${venue.people.toLocaleString('en')} in their seats.` }
$('#toPlayer').onclick = () => { sound.init(); show('player') }
document.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { if (!$('#p-name').value.trim()) $('#p-name').value = store.look.name = 'Player'; show(b.dataset.go) })
const DIRT = [['#3a4450', .12], ['#b2562f', 1], ['#5d7038', .45]], soil = o => slam ? { ...o, dirt: DIRT[slam.kind][0], dirtK: DIRT[slam.kind][1] } : o
const relook = () => { me.setLook(soil(store.look)); save(); board() }
for (const k of ['name', 'title', 'person', 'eyes', 'shoes', 'hair', 'top', 'skin', 'hairColor', 'shirt', 'shorts', 'topColor', 'racquet']) { const e = $('#p-' + k); e.value = store.look[k]; e.addEventListener('input', () => { store.look[k] = e.value; relook() }) }
const FACES = { m: [0, 1, 2, 3, 4], f: [5, 6, 7, 8] }, FRESH = { m: { me: { person: 0, hair: 'short', title: '' }, them: { name: 'Lindqvist', title: 'Mr', lefty: true } }, f: { me: { person: 5, hair: 'ponytail', title: '' }, them: { name: 'Moreau', title: 'Ms', lefty: false } } }
const tourUi = () => { const f = store.tour === 'f'; $('#p-person').innerHTML = FACES[store.tour].map((n, i) => `<option value="${n}">${['One', 'Two', 'Three', 'Four', 'Five'][i]}</option>`).join(''); for (const k of ['person', 'hair', 'title', 'skin', 'hairColor']) $('#p-' + k).value = store.look[k]; for (const k of ['name', 'title']) $('#o-' + k).value = store.opp[k]; $('#legsNote').textContent = f ? 'Skirt' : 'Shorts' }
/** Men's or women's tour, for both players. Each keeps its own choices, so going back finds yours as you left them. */
async function setTour(t) {
  if (t === store.tour) return; const note = $('#tourNote')
  if (t === 'f') { note.textContent = 'Tour: getting the players ready…'; try { await loadWomen() } catch { return note.textContent = 'Tour: the players could not be loaded. Try again.' } note.textContent = 'Tour' }
  const pick = (o, k) => Object.fromEntries(k.map(n => [n, o[n]])), was = { me: pick(store.look, ['person', 'hair', 'title', 'skin', 'hairColor']), them: { ...pick(store.opp, ['name', 'title']), lefty: store.opp.lefty ?? store.tour === 'm' } }
  store.kept = { ...store.kept, [store.tour]: was }; const now = store.kept[t] || FRESH[t]; store.tour = t; Object.assign(store.look, now.me); Object.assign(store.opp, now.them); tourUi(); them(); relook(); tones(); sup()
  document.querySelectorAll('#o-hand button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === String(+(store.opp.lefty ?? true))))
}
const them = () => opp.setLook({ ...opp.h.look, ...THEM[store.tour], lefty: store.opp.lefty ?? true })
const seg = (id, get, set) => { const u = () => document.querySelectorAll(id + ' button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === String(get()))); document.querySelectorAll(id + ' button').forEach(b => b.onclick = () => { set(b.dataset.v); u(); save() }); u() }
const frameNote = () => $('#frameNote').textContent = 'Racquet: ' + FRAMES[store.look.frame || 'apex'].note.toLowerCase(); frameNote()
seg('#p-frame', () => store.look.frame || 'apex', v => { store.look.frame = v; store.look.racquet = $('#p-racquet').value = FRAMES[v].color; frameNote(); relook(); if (screen === 'player') me.showT = 3.2 }) // each frame comes in its own paint, which you can then change
seg('#p-tour', () => store.tour, async v => { await setTour(v); document.querySelectorAll('#p-tour button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === store.tour)); save() }); seg('#p-hand', () => +store.look.lefty, v => { store.look.lefty = v === '1'; relook(); if (screen === 'player') me.swing('fh', .75, null) }); seg('#o-hand', () => +(store.opp.lefty ?? true), v => { store.opp.lefty = v === '1'; oppHand() }); seg('#p-bh', () => store.look.backhand, v => { store.look.backhand = v; relook(); if (screen === 'player') me.swing('bh', .75, null) }); seg('#o-session', () => store.session, v => { store.session = v; loadSlam(slam.id, v) }); seg('#o-ump', () => store.umpire, v => { store.umpire = sound.umpire = v }); sound.umpire = store.umpire; seg('#o-level', () => store.level, v => store.level = v); seg('#o-mode', () => store.mode, v => store.mode = v)
const oppHand = () => { const lefty = store.opp.lefty ?? true; if (!!opp.h.look.lefty !== lefty) opp.setLook({ ...opp.h.look, lefty }) }; oppHand()
sound.ready(); addEventListener('click', e => { if (e.target.closest?.('button,select,summary,a,label.check')) sound.click() }, true) // every press is a clean hit
const tones = () => { sound.voices = [1, .95]; sound.sex = [store.look, foe()].map(o => store.tour === 'f' || o.title === 'Ms' ? 'f' : 'm') }; tones()
for (const k of ['name', 'title']) { const e = $('#o-' + k); e.value = store.opp[k]; e.oninput = () => { store.opp[k] = e.value; save(); board(); sup() } }
const sup = () => { const v = store.support; sound.support = v / 100; $('#sup-o').textContent = store.opp.name || 'Opponent'; $('#sup-t').textContent = v > 88 ? 'All yours' : v > 60 ? 'Mostly you' : v > 40 ? 'Split' : v > 12 ? 'Mostly them' : 'All theirs' }
$('#o-support').value = store.support; $('#o-support').oninput = e => { store.support = +e.target.value; sup(); save() }; sup()
// Volume, with the sound itself lighting up the line
const vol = $('#vol'), lit = $('#vol i'), loud = v => { store.loud = v; sound.loud(v); $('#loud').value = Math.round(v * 100); vol.style.setProperty('--v', v); vol.classList.toggle('mute', !v); $('#mute').setAttribute('aria-pressed', !v) }
loud(store.loud ?? 1); $('#loud').oninput = e => loud(e.target.value / 100); $('#loud').onchange = e => { if (store.loud) store.was = store.loud; save(); e.target.blur() }
$('#mute').onclick = e => { if (store.loud) { store.was = store.loud; loud(0) } else loud(store.was || 1); save(); e.currentTarget.blur() }; vol.addEventListener('pointerdown', e => e.stopPropagation())
$('#o-voice').checked = store.voice; sound.voice = store.voice; $('#o-voice').onchange = e => { store.voice = sound.voice = e.target.checked; save() }; $('#o-win').checked = store.winners; $('#o-win').onchange = e => { store.winners = e.target.checked; save() }; $('#o-box').checked = sound.box = store.box; $('#o-box').onchange = e => { store.box = sound.box = e.target.checked; save() }
$('#hear').onclick = () => { sound.init(); cheerTo(sound.point(0, .9)) }
// drag to turn the player round
let spin = 0, drag = null
$('#gl').addEventListener('pointerdown', e => { drag = e.clientX; if (screen === 'play' && !useCam) press(e.button === 2 ? 'bh' : 'fh') }); addEventListener('contextmenu', e => { if (screen === 'play') e.preventDefault() })
addEventListener('pointermove', e => { mouseX = e.clientX / innerWidth * 2 - 1; if (drag !== null && screen === 'player') { spin += (e.clientX - drag) * .01; drag = e.clientX } }); addEventListener('pointerup', () => drag = null)
// on the home screen, drag anywhere to walk the camera round your player and up over the court; let go and it finds its own way back
const look = { x: 0, y: 0, on: null, t: 9 }
$('#menu').addEventListener('pointerdown', e => { if (e.button || !e.isPrimary || e.target.closest('button,a')) return; look.on = e.pointerId; look.px = e.clientX; look.py = e.clientY })
addEventListener('pointermove', e => { if (e.pointerId !== look.on) return; if (screen !== 'menu') return look.on = null; look.x -= (e.clientX - look.px) / Math.min(innerWidth, 1100) * 4.2; look.y = Math.max(-.12, Math.min(1, look.y + (e.clientY - look.py) / innerHeight * 1.8)); look.px = e.clientX; look.py = e.clientY; look.t = 0; body.classList.add('looked') })
for (const k of ['pointerup', 'pointercancel']) addEventListener(k, e => { if (e.pointerId === look.on) look.on = null })
function lookBack(dt) { // three quiet seconds, then home by the shorter way round
  if (look.on !== null) return look.t = 0; if ((look.t += dt) < 3 && screen === 'menu') return
  const f = Math.exp(-dt * Math.min(1.1, (look.t - 2.9) * .8 + .05)), turn = Math.PI * 2; look.x -= Math.round(look.x / turn) * turn; look.x *= f; look.y *= f
}

// ---- face ------------------------------------------------------------------------------------
let faceRaf = 0
const faceUi = () => { const f = !!store.look.face; $('#faceBtn').textContent = f ? 'Retake my face' : 'Use my face'; $('#faceDel').hidden = !f }
export async function wearFace(f) { if (f) { f.mesh = await faceMesh(f); store.look.face = f; store.look.skin = f.skin; $('#p-skin').value = f.skin } else store.look.face = null; relook(); faceUi() }
const camError = e => e.name === 'NotAllowedError' ? 'Camera access is blocked. Allow it from the camera icon in your address bar, then try again.' : e.name === 'NotFoundError' ? 'No camera was found. Connect one and try again.' : e.name === 'NotReadableError' ? 'Another app is using your camera. Close it and try again.' : `The camera could not start: ${e.message}`
$('#faceBtn').onclick = async () => {
  $('#faceDlg').showModal(); $('#faceSnap').disabled = true; $('#faceMsg').textContent = 'Allow camera access when your browser asks.'
  try { await tracker.camera() } catch (e) { return $('#faceMsg').textContent = camError(e) }
  $('#faceMsg').textContent = 'Fill the oval, look straight ahead in even light, and keep hair off your forehead.'; $('#faceSnap').disabled = false
  const c = $('#faceCam').getContext('2d'), draw = () => { c.save(); c.translate(640, 0); c.scale(-1, 1); c.drawImage(tracker.video, 0, 0, 640, 480); c.restore(); faceRaf = requestAnimationFrame(draw) }; draw()
}
const closeFace = () => { cancelAnimationFrame(faceRaf); tracker.stop(); $('#faceDlg').close() }
$('#faceCancel').onclick = closeFace; $('#faceDlg').addEventListener('cancel', () => { cancelAnimationFrame(faceRaf); tracker.stop() }); $('#faceDel').onclick = () => wearFace(null)
$('#faceSnap').onclick = async () => {
  $('#faceSnap').disabled = true; $('#faceMsg').textContent = 'Building your face…'
  try { const v = tracker.video, f = await captureFace(v, v.videoWidth, v.videoHeight); if (!f) { $('#faceMsg').textContent = 'No face found. Move closer, face the light, and try again.'; return $('#faceSnap').disabled = false } await wearFace(f); closeFace() }
  catch (e) { $('#faceMsg').textContent = `The face model could not load. Check your internet connection and try again. (${e.message})`; $('#faceSnap').disabled = false }
}

// ---- camera check ----------------------------------------------------------------------------
let training = params.has('train')
$('#useCam').onclick = () => { training = false; goHome(); if (link) leave(false); sound.init(); startCam() }
$('#useMouse').onclick = () => { training = false; goHome(); if (link) leave(false); sound.init(); begin(false) }
$('#setupBack').onclick = () => { offAir(); body.classList.remove('two'); show(duo() || couch ? 'friend' : training ? 'train' : rival ? 'draw' : 'match') }
$('#trainCam').onclick = () => { training = true; goHome(); sound.init(); startCam() }; $('#trainMouse').onclick = () => { training = true; goHome(); sound.init(); begin(false) }
// free practice: which ball, how fast, and what the camera has learned about you
const learnedUi = () => { const ms = Math.round(store.bias * 1000); $('#t-learned').hidden = Math.abs(ms) < 5; $('#t-ms').textContent = `The game has learned that you swing about ${Math.abs(ms)} ms ${ms > 0 ? 'early' : 'late'} on camera, and allows for it in matches too.` }
const drillUi = () => { $('#drill').dataset.drill = store.drill; for (const [k, v] of [['drill', store.drill], ['pace', String(store.pace)]]) document.querySelectorAll(`[data-set=${k}] button`).forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v)); learnedUi() }
document.querySelectorAll('[data-set]').forEach(f => f.querySelectorAll('button').forEach(b => b.onclick = () => { const k = f.dataset.set, v = k === 'pace' && b.dataset.v !== 'auto' ? +b.dataset.v : b.dataset.v; store[k] = v; save(); drillUi(); if (game?.training) game.set(k, v); b.blur() }))
$('#t-reset').onclick = () => { store.bias = 0; save(); learnedUi() }; drillUi()
const WORDS = { none: 'No swing', missed: 'Missed it', net: 'In the net', out: 'Out', fault: 'Fault', double: 'Fault' }
function meter(e) {
  const g = game, put = (id, t) => $(id).textContent = t; if (!g) return
  if (e.kind === 'soon') return put('#d-word', 'Too soon, wait for it')
  if (e.kind === 'gear') { $('#banner').textContent = e.up ? 'Faster balls' : 'Slowing down'; $('#banner').classList.add('on'); banT = 2; return }
  if (e.kind === 'end' && g.drill === 'rally') put('#d-tip', e.n > 1 ? `That rally: ${e.n} shots.${e.n >= g.count.best && e.n > 2 ? ' Your best yet.' : ''}` : 'Short one. Here comes another.')
  if (e.kind === 'end' && g.shared) { put('#d-tip', e.n > 1 ? `That one lasted ${e.n} shots.` : 'Short one. Here comes another.'); return }
  $('#drill').dataset.drill = g.drill; const c = g.count, ms = e.ms ?? e.v?.ms, good = ms !== undefined && Math.abs(ms) <= 85
  if (e.kind === 'swing') { put('#d-word', e.g); put('#d-ms', Math.abs(ms) <= 5 ? 'right on it' : `${Math.abs(ms)} ms ${ms > 0 ? 'early' : 'late'}`); $('#drill').dataset.good = good; $('#d-dots').replaceChildren(...g.log.map((v, i, a) => { const o = document.createElement('i'); o.style.left = 50 - Math.max(-200, Math.min(200, v)) / 4 + '%'; o.style.opacity = .2 + .8 * ((i + 1) / a.length) ** 2; if (i === a.length - 1) o.className = 'now'; return o })) }
  else if (e.why === 'none') { put('#d-word', 'No swing seen'); put('#d-ms', useCam ? 'Swing right through the ball' : 'Click as the ring closes'); $('#drill').dataset.good = false }
  else if (e.kind === 'end' && e.why !== 'in') put('#d-ms', `${$('#d-ms').textContent.split(' · ')[0]} · ${WORDS[e.why] || 'Missed it'}`)
  put('#d-timed', `${c.timed} of ${c.balls}`); put('#d-in', g.shared ? c.in : `${c.in} of ${c.balls}`); put('#d-run', c.streak); put('#d-best', c.best); put('#d-pace', g.drill === 'serve' || g.drill === 'smash' ? '' : `${Math.round(g.speed * 3.6)} km/h balls`)
  if (e.kind === 'end' && g.drill !== 'rally' && g.log.length >= 4) { const m = g.log.reduce((a, b) => a + b, 0) / g.log.length, wild = Math.max(...g.log) - Math.min(...g.log) > 260; put('#d-tip', m > 60 ? 'You are swinging early. Let the ring close all the way.' : m < -60 ? 'You are swinging late. Start your take-back as they hit it.' : wild ? 'Good on average, but it varies. Same take-back every time.' : g.drill === 'serve' || g.pace === 'auto' || g.pace > 3 ? 'Your timing is grooved. Keep it going.' : 'Your timing is grooved. Try a faster ball.') }
}
/** Keep the match's idea of the camera's delay honest: what is measured, and the screen's own. */
const syncLag = () => { if (game && useCam && tracker.lag) game.lag = tracker.lag + .045 }
let hold = 0
const offAir = () => { tracker.stop(); pair?.stop() }
async function startCam(stream) {
  if (couch) return startRoom(stream)
  show('setup'); hold = 0; tracker.canvas = $('#cam'); tracker.configure({ lefty: store.look.lefty, home: null, scale: 0 }); $('#moves').hidden = true
  const say = (a, b, wait) => { $('#setupTitle').textContent = a; $('#setupText').textContent = b; $('#setup').classList.toggle('wait', !!wait) }; $('#cam').getContext('2d').clearRect(0, 0, 640, 480); $('#setup').scrollTop = 0
  say('Starting your camera', 'Allow camera access when your browser asks. Video is read on this computer and is never uploaded.', true)
  try { await tracker.camera(stream) } catch (e) { return say('No camera yet', camError(e)) }
  say('Learning to see you', 'Loading body tracking. The first time takes a few seconds.', true)
  try { await tracker.start(stream) } catch (e) { return say('Tracking could not load', `Check your internet connection, then go back and try again. (${e.message})`) }
  $('#moves').hidden = false
}
function setupTick(dt) {
  if (couch) return roomTick(dt)
  if (!tracker.on || screen !== 'setup') return
  if (tracker.seen) $('#setup').classList.remove('wait'); else return // still waiting for the first picture
  const l = tracker.live
  if (!l) { $('#setupTitle').textContent = 'Step into view'; $('#setupText').textContent = 'Stand about two metres back so your head, arms and hips are visible. Clear some space to swing.'; hold = 0; return }
  hold = l.bothUp ? hold + dt : 0; $('#setupTitle').textContent = l.bothUp ? 'Hold it there' : 'I can see you'; $('#setupText').textContent = 'Raise both hands above your head to walk on court.'
  if (hold > .7) duo() ? arrive(true) : begin(true)
}

// ---- match -----------------------------------------------------------------------------------
const flash = (el, cls = '') => { el.className = cls; void el.offsetWidth; el.classList.add('on') }
let cer = null, comT = 0, cheer = 0, clap = 0, umpT = 0, banT = 0, spdT = 0
const cheerTo = v => { cheer = Math.max(cheer, v); clap = Math.max(clap, Math.min(1, .25 + v)) }
const PROMPT = {
  chip: () => `First serve<small>${useCam ? 'Split step, then a short chip' : 'Hold S and click: chip it'}</small>`, attack: () => 'Second serve<small>Step in and attack</small>',
  serve: () => useCam ? 'Raise your free arm to toss<small>Push that hand down first to bounce the ball</small>' : 'Click to toss the ball<small>Press F to bounce it</small>', 'swing-serve': () => useCam ? 'Reach up and swing!' : 'Click at the top of the swing',
  challenge: () => `Close call. ${useCam ? 'Raise both hands' : 'Press C'} to challenge<small>${game.challenges[0]} left</small>`,
}
// ---- how early or late, in a match ----
const taps = []; let tapT = 0
function timed(ms) {
  if (!store.meter || training || game?.shared || !isFinite(ms)) return; ms = Math.round(ms); taps.push(ms); if (taps.length > 6) taps.shift(); tapT = 3.2
  const g = gradeOf(ms); $('#tm b').textContent = g; $('#tm span').textContent = Math.abs(ms) <= 40 ? 'right on it' : `${Math.abs(ms)} ms ${ms > 0 ? 'early' : 'late'}`; $('#tm').dataset.good = Math.abs(ms) <= 85; $('#tm').classList.add('on')
  $('#tm div').replaceChildren(...taps.map((v, i, a) => { const o = document.createElement('i'); o.style.left = 50 - Math.max(-240, Math.min(240, v)) / 5 + '%'; o.style.opacity = .2 + .8 * ((i + 1) / a.length) ** 2; if (i === a.length - 1) o.className = 'now'; return o }))
}
const helpUi = () => document.querySelectorAll('[data-help]').forEach(c => { c.checked = store[c.dataset.help]; c.onchange = () => { store[c.dataset.help] = c.checked; save(); helpUi() }; aidUi() })
const aidUi = () => { const on = store.ring || store.meter; $('#aid').textContent = 'Timing help ' + (on ? 'on' : 'off'); $('#aid').setAttribute('aria-pressed', on); if (!store.meter) $('#tm').classList.remove('on'); document.body.classList.toggle('unaided', !store.meter) }
const aid = () => { store.ring = store.meter = !(store.ring || store.meter); save(); helpUi() } // both together: the ring and the meter
$('#aid').onclick = e => { aid(); e.currentTarget.blur() }; helpUi()
const box = new Commentary(), remark = e => { const t = store.box && box.point(e); if (!t) return 0; $('#com').textContent = `“${t}”`; $('#com').classList.add('on'); comT = 1.8 + t.length * .05; return sound.comment(t) }
const endCeremony = () => { if (cer) { cer.stop(); sound.settle(2.5); cer = null; crowdU.waveOn.value = 0; body.classList.remove('cer') } }
const results = () => { endCeremony(); if (rival) advance(); show('result'); body.classList.remove('cam') }
const hooks = {
  habit: (w, size, server) => habits.point(w, size, server),
  point: e => { if (!duo() && !room && store.winners && e.w === 0 && (e.why === 'winner' || e.why === 'ace')) hlNext = { in: .75, hit: game.hitT, serve: e.why === 'ace', kmh: e.kmh, shot: e.why === 'ace' ? 'Ace' : WON[e.shot] || 'Winner' }; return e.match ? 0 : remark({ ...e, title: (e.why === 'winner' || e.why === 'ace' ? [store.look, foe()][e.w] : {}).title || (store.tour === 'f' ? 'Ms' : '') }) },
  umpire: t => { $('#ump p').textContent = t; $('#ump').classList.add('on'); umpT = 1.6 + t.length * .06 },
  score: () => { const s = game.score; board(); document.querySelectorAll('#bug .r').forEach((r, i) => { r.classList.toggle('sv', s.server === i && s.winner === null); r.querySelector('.n').textContent = [store.look.name, foe().name][i]; r.querySelector('.g').textContent = s.games[i]; r.querySelector('.p').textContent = s.winner === null ? s.label(i) : '' }); if (game.cheer) { cheerTo(game.cheer); game.cheer = 0 } },
  prompt: k => { const e = $('#prompt'); e.classList.toggle('on', !!k); if (k) e.innerHTML = PROMPT[k]() },
  call: (t, c) => { $('#call').textContent = t; flash($('#call'), c) },
  banner: t => { $('#banner').textContent = t; $('#banner').classList.add('on'); banT = 4 },
  speed: (w, v, serve, shot, line) => { if (serve || w === 0) { $('#speed b').textContent = v; $('#speed em').textContent = shot ? SHOTS[shot] + (shot === 'basic' || shot === 'smash' || !line ? '' : { mid: ', center', line: ', down the line', cross: ', cross court' }[line]) : serve && w === 0 ? { wide: 'Out wide', body: 'At the body', tee: 'Down the T' }[line] || '' : ''; $('#speed').classList.add('on'); spdT = 2.4 } },
  mark: (x, z) => { const b = game.ball, v = Math.hypot(b.vx, b.vz); marks.ball(x, z, Math.atan2(b.vx, b.vz) + Math.PI, 1, .75 + v * .02); puff(x, z, slam.kind === 1 ? 22 : 6, 1, b.vx * .12, b.vz * .12) },
  drill: e => meter(e), learned: b => { store.bias = Math.round(b * 1000) / 1000; save() },
  net: x => venue.netHit(x, T), swing: p => { const i = $('#power i'); i.style.transition = 'none'; i.style.width = p * 100 + '%'; setTimeout(() => { i.style.transition = ''; i.style.width = 0 }, 420) },
  incoming: () => {}, split: () => { $('#speed em').textContent = 'Split step'; $('#speed b').textContent = ''; $('#speed').classList.add('on'); spdT = .8 }, timed, timing: e => { if (!training && !game?.shared && Math.abs(e) > .62) { $('#call').textContent = e > 0 ? 'Early' : 'Late'; flash($('#call'), 'soft') } },
  replay: c => { hawk.visible = false; ball.scale.setScalar(1); $('#verdict').className = ''; if (c) { rep = c; hawk.position.set(c.x, .006, c.z) } else rep = null },
  verdict: c => { hawk.visible = true; hawk.scale.set(.032, 1, .055); const v = $('#verdict'); v.innerHTML = `${c.truth ? 'IN' : 'OUT'}<small>by ${Math.max(1, Math.round(Math.abs(c.m) * 1000))} mm, ${c.line}</small>`; v.className = 'on ' + (c.truth ? 'in' : 'out') },
  done: w => { const s = game.score; $('#resTitle').textContent = w === 0 ? `${store.look.name} wins` : `${foe().name} wins`; $('#resScore').textContent = s.mode === 'tiebreak' ? s.final.join(' to ') : s.games.join(' to '); const [a, b] = game.stats; $('#resStats').innerHTML = `<tr><td></td><th>${esc(store.look.name)}</th><th>${esc(foe().name)}</th></tr>` + [['Points won', 'pts'], ['Winners', 'win'], ['Aces', 'aces'], ['Double faults', 'df'], ['Fastest shot (km/h)', 'fast']].map(([l, k]) => `<tr><td>${l}</td><td>${a[k]}</td><td>${b[k]}</td></tr>`).join(''); offAir(); $('#quit').textContent = 'Skip'; body.classList.add('cer'); if (rival) finishRound(w, s.mode === 'tiebreak' ? s.final.join('-') : s.games.join('-')); const last = !!rival && champion(store.run); ['call', 'verdict', 'prompt', 'banner'].forEach(i => $('#' + i).className = ''); const love = w === 0 ? store.support / 100 : 1 - store.support / 100
    const liked = (w === 0 ? store.support : 100 - store.support) / 100, warm = .55 + .45 * liked
    cer = new Ceremony(me, opp, w, { joy: () => { sound.ovation(last ? 26 : 27, warm); cheerTo(.35 + .4 * liked) }, shake: () => remark({ match: true }), applaud: () => cheerTo(.45 + .4 * liked), cut: () => { wipe(); past.forEach(p => p.y = -5) }, lift: () => { sound.ovation(11, 1); cheerTo(1); crowdU.waveOn.value = 1 } }, last ? prize() : null, venue.umpire) },
}
const esc = s => s.replace(/[<>&"]/g, c => `&#${c.charCodeAt(0)};`)
let rep = null
// ---- a second look at your winners -----------------------------------------------------------
const WON = { drop: 'Drop shot winner', slice: 'Slice winner', topspin: 'Topspin winner', heavy: 'Heavy topspin winner', smash: 'Smash winner', volley: 'Volley winner', lob: 'Lob winner' }
let snap = false, film = null, hl = null, hlNext = null
function roll() {
  const n = hlNext; hlNext = null; if (!film || film.size < 60) return
  $('#hlWho').textContent = store.look.name.trim() || 'Player'; $('#hlWhat').textContent = n.shot; $('#hlKmh').textContent = n.kmh ? `${n.kmh} km/h` : ''
  hl = new Highlight(film, { hit: n.hit, serve: n.serve, hooks: { cut: wipe, strike: () => sound.hit?.(.8, 0) } }); past.forEach(p => p.y = -5); hold = 0; body.classList.add('hl'); wipe()
}
const wipe = () => { const e = $('#wipe'); e.classList.remove('on'); void e.offsetWidth; e.classList.add('on') }
function endHighlight() { hlNext = null; if (!hl) return; hl.stop(); hl = null; past.forEach(p => p.y = -5); me.h.cloth?.reset(); opp.h.cloth?.reset(); body.classList.remove('hl'); hold = 0; snap = true; wipe() }
$('#hlSkip').onclick = endHighlight
// clay dust / grass flecks at the bounce
const PN = 160, pp = Array.from({ length: PN }, () => ({ l: 0, p: new THREE.Vector3(), v: new THREE.Vector3() })), dustA = new THREE.InstancedBufferAttribute(new Float32Array(PN * 2), 2), dustG = new THREE.PlaneGeometry(2, 2).setAttribute('a', dustA), dust = new THREE.InstancedMesh(dustG, new THREE.ShaderMaterial({ // soft, wispy dust that thins as it spreads
  transparent: true, depthWrite: false, uniforms: { color: { value: new THREE.Color() }, lit: { value: 1 } },
  vertexShader: 'attribute vec2 a; varying vec2 v; varying vec2 vA; void main(){ v=uv*2.-1.; vA=a; vec4 c=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.); float s=length(instanceMatrix[0].xyz); float r=a.y*6.28; c.xy+=mat2(cos(r),sin(r),-sin(r),cos(r))*position.xy*s; gl_Position=projectionMatrix*c; }',
  fragmentShader: `varying vec2 v,vA; uniform vec3 color; uniform float lit; float h(vec2 p){ return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y); }
void main(){ float d=length(v); vec2 q=v*2.4+vA.y*40.; float k=n(q)*.6+n(q*2.3)*.4; float a=smoothstep(1.,.1,d+(k-.5)*.7)*(.35+.65*k); gl_FragColor=vec4(color*lit*(.8+.4*k),a*vA.x); }`,
}), PN); dust.frustumCulled = false; scene.add(dust); let pi = 0
const puff = (x, z, n = 8, s = 1, vx = 0, vz = 0) => { if (slam.kind === 0) return; for (let i = 0; i < n; i++) { const q = pp[pi++ % PN]; q.l = 1; q.s = s * (.5 + Math.random()); dustA.array[(pi - 1) % PN * 2 + 1] = Math.random(); q.p.set(x + (Math.random() - .5) * .05, .012, z + (Math.random() - .5) * .05); q.v.set((Math.random() - .5) * .9 * s + vx * .3, Math.random() * .75 * s, (Math.random() - .5) * .9 * s + vz * .3) } dust.material.uniforms.color.value.set(slam.kind === 1 ? '#cf8259' : '#a3a06c'); dust.material.uniforms.lit.value = slam.sky.night ? .75 : 1.05 }
function begin(c) {
  if (couch) return beginRoom()
  endHighlight(); film = new Recorder([me, opp]); endCeremony(); tones(); useCam = c; body.classList.toggle('cam', c); game?.end(); taps.length = 0; tapT = 0; marks.reset(slam.kind); past.forEach(p => p.y = -5)
  tracker.canvas = mini; tracker.want = null
  const nm = o => ({ say: o.name.trim() || 'Player', call: `${o.title ? (slam.lang === 'fr' ? { Mr: 'Monsieur', Ms: 'Madame' }[o.title] : o.title) + ' ' : ''}${o.name.trim() || 'Player'}` })
  ;['call', 'verdict', 'prompt', 'banner'].forEach(i => $('#' + i).className = '')
  const panel = training || duo() && deal.kind === 'rally'; body.classList.toggle('drill', panel); body.classList.toggle('duo', duo()); body.classList.toggle('shared', panel && duo()); talkUi(); $('#quit').textContent = panel ? 'Finish practice' : 'Leave match'; $('#d-dots').replaceChildren(); for (const [k, v] of [['word', c ? 'Swing as the ring closes' : 'Click as the ring closes'], ['ms', ''], ['tip', ''], ['timed', '0'], ['in', '0'], ['run', '0'], ['best', '0'], ['pace', '']]) $('#d-' + k).textContent = v; $('#drill').dataset.good = false
  show('play'); game = new (duo() ? (deal.kind === 'rally' ? Rally : Duel) : training ? Practice : Game)({ first: duo() ? deal.first : undefined, send: m => link?.send(m), slam, me, opp, names: [nm(store.look), nm(foe())], level: rival ? store.run.level : store.level, form: rival && !training && !duo() ? form(store.run) : undefined, mode: duo() ? deal.mode : rival ? store.run.mode : store.mode, sound, hooks, camera: c, drill: store.drill, pace: store.pace }); game.bias = c ? store.bias : 0; syncLag(); if (panel) { hooks.score(); return } hooks.score(); if (rival) hooks.banner(ROUNDS[store.run.round]); cheerTo(.5); if (sound.ctx) sound.play(sound.S.clap?.[1] || sound.dense, .6, { dur: 5 })
}
$('#quit').onclick = () => { endHighlight(); if (cer) return results(); (room || game)?.end(); game = room = null; offAir(); body.classList.remove('cam'); sound.hush(false); hooks.replay(null); if (duo() || friend) return leave(); board(); body.classList.remove('drill'); learnedUi(); if (rival) drawUi(); show(training ? 'train' : rival ? 'draw' : 'menu') }
$('#again').onclick = () => { if (couch) { game = room = null; board(); return startRoom() } if (duo()) { link.send({ k: 'again' }); game = null; board(); lobby('met'); return show('friend') } if (rival) { game = null; board(); return openDraw() } useCam ? startCam() : begin(false) }; $('#resMenu').onclick = () => { game = room = null; if (duo() || friend) return leave(); goHome(); board(); show('menu') }
// ---- a game for two --------------------------------------------------------------------------
// deal: what you are playing. here: who is ready to walk on, you and them.
const deal = { kind: 'match', mode: 'short', first: 0, host: false }; let here = [false, false], step = 'new', walk = null, walkT = 0, sentT = 0, sentPose = null, before = null
const duo = () => !!link?.open && !!friend
function theirs() { return walk && performance.now() - walkT < 600 ? walk : null }
function report(tr) { // your feet twenty times a second, your body when the camera has something new
  if (!game?.where || T - sentT < .033) return; const fresh = tr && tr !== sentPose; if (!fresh && T - sentT < .05) return
  sentT = T; sentPose = tr; game.rtt = Math.max(.02, Math.min(.5, link.rtt)); link.sendBody({ p: game.where, t: fresh ? pack(tr) : undefined })
}
function dress(look) { const l = { ...opp.h.look, ...look }; if (slam.white) Object.assign(l, { shirt: '#f7f7f4', shorts: '#f3f3ef' }); else { const a = new THREE.Color(l.shirt), b = new THREE.Color(store.look.shirt); if (Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b) < .35) l.shirt = ['#2f7fe0', '#f2c230', '#f4f4f1'].find(c => { const q = new THREE.Color(c); return Math.hypot(q.r - b.r, q.g - b.g, q.b - b.b) > .5 }) } /* two players in the same colour: the far one changes */ opp.setLook(soil(l)) }
const about = () => `${deal.kind === 'rally' ? 'Practice together' : { tiebreak: 'A tie-break', short: 'A match, first to 3 games', full: 'A full set' }[deal.mode]} at ${slam?.name}`
function lobby(s, note) {
  step = s; $('#friend').dataset.step = s; const n = friend?.name || 'your friend', t = (id, v) => $(id).textContent = v
  t('#f-title', { new: 'Two players', wait: 'Send this link', invite: 'You are invited', joining: 'Joining', met: `${n} is here`, here: 'Nearly there', lost: 'Not connected' }[s])
  t('#f-note', note ?? { new: store.place === 'room' ? 'Side by side in front of one camera, on one screen. Each of you gets half of it, from your own end of the court.' : 'You each play from your own computer, and see each other move. You will get a link to send.', wait: 'Waiting for your friend to open it. Keep this page open.', invite: 'Say who you are, then join.', joining: 'Finding your friend…', met: `${about()}. How do you want to play?`, here: here[0] ? `Waiting for ${n} to be ready.` : '', lost: '' }[s])
  $('#f-name').value = $('#f-one').value = store.look.name === 'Player' ? '' : store.look.name; $('#f-two').value = store.mate.name; talkUi()
}
const talkUi = () => { const on = !!link?.talking; $('#mic').textContent = on ? 'Mute my mic' : 'Turn on my mic'; $('#mic').setAttribute('aria-pressed', on) }
async function talk(on) { try { await link?.talk(on) } catch (e) { $('#f-note').textContent = 'Your microphone is blocked, so your friend cannot hear you. You can still play. Allow it from the icon by the address bar to talk.' } talkUi() }
$('#mic').onclick = e => { e.currentTarget.blur(); talk(!link?.talking) }
const hello = () => ({ k: 'hello', v: 1, ...mine(store), ...(deal.host ? { kind: deal.kind, mode: deal.mode, slam: slam.id, session: slam.session } : {}) })
const signals = {
  open: () => link.send(hello()),
  lost: (why, was) => { const n = friend?.name || 'Your friend', msg = why === 'left' ? `${n} has left.` : why === 'dropped' ? `The connection to ${n.toLowerCase() === 'your friend' ? 'your friend' : n} was lost.` : why; endHighlight(); game?.end(); if (game && screen !== 'result') game = null; tracker.stop(); if (screen === 'result' && was) { $('#again').hidden = true; link = null; return } parted(); lobby('lost', msg); show('friend') },
  body: m => { if (m.p) game?.hear?.({ ...m.p, k: 'pos' }); if (m.t) { const u = unpack(m.t); if (u) { walk = u; walkT = performance.now() } } },
  message: async m => {
    if (m.k === 'hello') {
      if (m.v !== 1) return link.lose('One of you has an older version of the game. Both refresh the page, then try again.')
      goHome(); const f = guest(m); if (f.look.person >= 5) try { await loadWomen() } catch { f.look.person = 0 }
      if (!link) return; before ??= { ...opp.h.look }; friend = f
      if (!deal.host) { deal.kind = m.kind === 'rally' ? 'rally' : 'match'; deal.mode = ['tiebreak', 'short', 'full'].includes(m.mode) ? m.mode : 'short'; const id = SLAMS.some(s => s.id === m.slam) ? m.slam : 'rg', se = ['morning', 'evening', 'night'].includes(m.session) ? m.session : 'evening'; await loadSlam(id, se) }
      if (!link) return; dress(friend.look); tones(); board(); lobby('met'); if (store.talk) talk(true); return
    }
    if (!friend) return
    if (m.k === 'here') { here[1] = true; if (screen === 'friend' && !here[0]) $('#f-note').textContent = `${friend.name} is ready. How do you want to play?`; return together() }
    if (m.k === 'start' && !deal.host && here[0]) { deal.first = m.first ? 0 : 1; here = [false, false]; return begin(useCam) }
    if (m.k === 'again') { if (screen === 'result') $('#resScore').textContent += `. ${friend.name} wants to play again.`; return }
    game?.hear?.(m)
  },
}
/** You are ready to walk on court. */
function arrive(c) { useCam = c; here[0] = true; link.send({ k: 'here' }); lobby('here'); show('friend'); together() }
function together() { if (!deal.host || !here[0] || !here[1]) return; deal.first = Math.random() < .5 ? 0 : 1; link.send({ k: 'start', first: deal.first }); here = [false, false]; begin(useCam) }
function parted() { couch = false; room = null; opp.h.fine = false; sound.support = store.support / 100; mini.height = 240; body.classList.remove('two'); link = null; friend = null; walk = null; here = [false, false]; body.classList.remove('duo', 'shared', 'drill', 'cam'); $('#again').hidden = false; if (before) { opp.setLook(before); before = null } tones(); board() }
/** Walk away: hang up, and put the usual opponent back. */
function leave(go = true) { link?.close(); parted(); if (go) show('menu') }
const named = () => { const v = $('#f-name').value.trim(); if (v) { store.look.name = $('#p-name').value = v; relook() } store.talk = $('#f-talk').checked; save() }
async function connect(work) { sound.init(); training = false; link?.close(); const l = link = new Link(signals); try { await work(l) } catch (e) { if (link === l) { l.close(false); parted(); lobby('lost', e.message) } } }
// ---- two people, one camera, one screen ------------------------------------------------------
const cards = [...document.querySelectorAll('.half')].map(e => new Half(e)), ready = [false, false], up = [0, 0]
const mateName = () => store.mate.name.trim() || 'Player two'
async function startRoom(stream) {
  show('setup'); body.classList.add('two'); $('#moves').hidden = true; ready.fill(false); up.fill(0); const cv = $('#cam'); cv.width = 1280; cv.height = 720
  const say = (a, b, wait) => { $('#setupTitle').textContent = a; $('#setupText').textContent = b; $('#setup').classList.toggle('wait', !!wait) }; $('#setup').scrollTop = 0
  document.querySelectorAll('#sides li').forEach((e, i) => { e.className = ''; e.querySelector('b').textContent = i ? mateName() : store.look.name; e.querySelector('span').textContent = 'Not in view yet' })
  say('Starting your camera', 'Allow camera access when your browser asks. Video is read on this computer and is never uploaded.', true)
  pair ??= new Pair(cv); pair.canvas = cv; const [l, r] = pair.p; l.configure({ lefty: store.look.lefty, home: null, scale: 0 }); r.configure({ lefty: store.mate.lefty, home: null, scale: 0 }); l.want = r.want = null
  try { await l.camera(stream) } catch (e) { return say('No camera yet', camError(e)) }
  say('Learning to see you both', 'Loading body tracking. The first time takes a few seconds.', true)
  try { await pair.start(stream) } catch (e) { return say('Tracking could not load', `Check your internet connection, then go back and try again. (${e.message})`) }
}
function roomTick(dt) {
  if (!pair?.p.every(t => t.on) || screen !== 'setup') return
  pair.draw(); if (!pair.p.some(t => t.seen)) return; $('#setup').classList.remove('wait')
  $('#setupTitle').textContent = ready[0] && ready[1] ? 'Here we go' : 'Stand side by side'; $('#setupText').textContent = 'About three metres back, a big step apart, so your racquet arms never meet. Whoever stands on the left plays on the left half. Raise both hands when you are ready.'
  document.querySelectorAll('#sides li').forEach((e, i) => { const l = pair.p[i].live; up[i] = l?.bothUp ? up[i] + dt : 0; if (up[i] > .7) ready[i] = true; e.className = ready[i] ? 'set' : l ? 'seen' : ''; e.querySelector('span').textContent = ready[i] ? 'Ready' : l ? l.bothUp ? 'Hold it there' : 'Raise both hands' : 'Step into view' })
  hold = ready[0] && ready[1] && pair.ready ? hold + dt : 0; if (hold > .8) beginRoom()
}
/** What the hooks of each half do. The left one also drives everything there is only one of: umpire, crowd, marks, score. */
const halfHooks = i => { const c = cards[i], own = {
  prompt: k => c.ask(k), call: (t, k) => c.call(t, k), timed: ms => { if (store.meter) c.timed(ms) }, timing: () => {}, swing: () => {}, split: () => {}, incoming: () => {}, learned: () => {},
  speed: (w, v, serve, shot, line) => { if (w === 0) c.shot(v, shot ? SHOTS[shot] : serve ? { wide: 'Out wide', body: 'At the body', tee: 'Down the T' }[line] : '') },
  drill: e => { if (e.kind === 'swing' && store.meter) c.timed(e.ms); if (!i) tally() },
}; return i ? new Proxy(own, { get: (o, k) => o[k] ?? (() => 0) }) : { ...hooks, ...own, score: () => { hooks.score(); tally() } } }
const tally = () => { const c = room?.g[0].count; if (c) { $('#run b').textContent = c.streak; $('#run span').textContent = `in a row. Best ${c.best}` } }
function beginRoom(cams = true) {
  endHighlight(); endCeremony(); film = null; (room || game)?.end(); room = game = null; useCam = cams; hold = 0; marks.reset(slam.kind); halves.forEach(h => { h.past.forEach(p => p.y = -5); h.fresh = true; h.framing = new Framing(); h.spot = 0 }); cards.forEach(c => c.clear())
  for (const c of ['duo', 'shared', 'drill', 'cam']) body.classList.remove(c); body.classList.add('two'); body.classList.toggle('counting', deal.kind === 'rally'); ['call', 'verdict', 'prompt', 'banner'].forEach(i => $('#' + i).className = ''); $('#tm').classList.remove('on')
  tones(); opp.h.fine = true; sound.support = .5; sound.voices = [1, .95]; $('#quit').textContent = deal.kind === 'rally' ? 'Finish practice' : 'Leave match'; if (pair) { pair.canvas = mini; mini.height = 180 }
  const nm = n => ({ say: n, call: n }), H = [halfHooks(0), halfHooks(1)]; show('play')
  room = new Room({ kind: deal.kind, slam, me, opp, names: [nm(store.look.name.trim() || 'Player'), nm(mateName())], levels: [store.level, store.mate.level], mode: deal.mode, sound, hooks: H, camera: cams }); game = room.g[0]
  if (pair) pair.p.forEach((t, i) => t.onSwing = ev => room?.g[i].swing(ev)); hooks.score(); tally(); cheerTo(.5); if (sound.ctx) sound.play(sound.S.clap?.[1] || sound.dense, .6, { dur: 5 })
}
/** One player's body, as the camera sees it, moves one player on court. */
function obey(g, t, h, a) {
  if (!t) return; const l = t.live, R = t.reader; if (t.lag) g.lag = t.lag + .045
  if (l?.hop && l !== h.hop) { h.hop = l; g.hop() } R.chip = g.returning && !g.second; R.punch = !!g.plan?.[0]?.volley; R.loft = g.atNet(1); g.step = l?.step || 0; g.lean = l ? THREE.MathUtils.clamp(l.lean, -.5, .5) * a.m : 0; if (l) g.side = l.pos
  t.want = g.want(); R.over = g.overhead; if (l?.under) g.under(); if (l?.air > .28) g.hopT = -9; if (l?.push && l !== h.push) { h.push = l; g.dribble(l.push) } if (l?.raised) g.raise()
}
function showRoom(dt) { cards.forEach(c => c.step(dt)); if (pair?.p[0].on) pair.draw() }
const placeUi = () => $('#friend').dataset.place = store.place
seg('#f-place', () => store.place, v => { store.place = v; placeUi(); lobby('new') }); placeUi()
seg('#f-hand1', () => +store.look.lefty, v => { store.look.lefty = v === '1'; relook() }); seg('#f-hand2', () => +store.mate.lefty, v => store.mate.lefty = v === '1'); seg('#f-level1', () => store.level, v => store.level = v); seg('#f-level2', () => store.mate.level, v => store.mate.level = v)
$('#f-room').onclick = () => {
  const n = $('#f-one').value.trim(), m = $('#f-two').value.trim(); if (n) { store.look.name = $('#p-name').value = n; relook() } store.mate.name = m; save(); sound.init(); training = false; couch = true; deal.kind = store.duo; deal.mode = store.mode
  before ??= { ...opp.h.look }; friend = { name: mateName(), title: '', look: { lefty: store.mate.lefty, backhand: 'two' } }; dress(friend.look); board(); startRoom()
}
// ---- a whole Grand Slam ----------------------------------------------------------------------
store.run = mend(store.run); store.cups = Array.isArray(store.cups) ? store.cups.filter(c => SLAMS.some(s => s.id === c?.slam)).slice(-99) : []
/** Puts this round's opponent across the net, or the usual one back. */
function meet(r) { if (!rival) before ??= { ...opp.h.look }; rival = r; dress(r.look); tones(); board(); $('#again').hidden = false }
function goHome() { if (!rival) return; rival = null; if (before) { opp.setLook({ ...before, ...kit() }); before = null } $('#again').textContent = 'Play again'; tones(); board() }
async function openDraw() {
  const r = store.run; training = false; if (r && !champion(r) && !r.lost) {
    if (store.tour !== r.tour) { await setTour(r.tour); if (store.tour !== r.tour) return; document.querySelectorAll('#p-tour button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === store.tour)) }
    drawUi(); show('draw'); await loadSlam(r.slam, sessionOf(r)); if (screen === 'draw' && store.run === r) meet(rivalOf(r))
  } else { goHome(); drawUi(); show('draw') }
}
const nameOf = p => p.me ? store.look.name.trim() || 'Player' : p.name, where = id => SLAMS.find(s => s.id === id).name
function drawUi() {
  const r = store.run, on = r && !r.lost && !champion(r), put = (i, v) => $(i).textContent = v; $('#draw').dataset.state = !r ? 'new' : on ? 'on' : champion(r) ? 'won' : 'lost'
  put('#dr-title', !r ? where(slam.id) : where(r.slam)); $('#dr-cups').textContent = store.cups.length ? `Trophies: ${SLAMS.map(s => [s.name, store.cups.filter(c => c.slam === s.id).length]).filter(c => c[1]).map(([n, k]) => k > 1 ? `${n} (${k})` : n).join(', ')}` : ''
  put('#dr-note', !r ? `128 players, seven rounds. Win every match to lift the trophy in ${slam.city}. Your place is saved after each round, so you can play it over days.` : on ? '' : champion(r) ? 'Champion. Seven matches, seven wins.' : `Out in the ${ROUNDS[r.round].toLowerCase()}. ${rivalOf(r).name} won ${r.log.at(-1).split('-').reverse().join('-')}.`)
  put('#dr-enter', r ? `Enter ${where(slam.id)}` : 'Enter the draw'); if (!r) return
  if (on) { const o = rivalOf(r); put('#dr-round', ROUNDS[r.round]); put('#dr-foe', o.name); put('#dr-about', `${o.from}. ${o.note}.`) }
  $('#dr-path').replaceChildren(...ROUNDS.map((n, i) => { const li = document.createElement('li'), a = document.createElement('span'), b = document.createElement('b'), done = i < r.round, out = r.lost && i === r.round, now = on && i === r.round; li.className = done ? 'won' : out ? 'out' : now ? 'now' : ''; a.textContent = n; b.textContent = done || out ? `${rivalOf(r, i).name} ${out ? r.log[i].split('-').reverse().join('-') : r.log[i]}` : now ? 'Next' : ''; li.append(a, b); return li }))
}
function sheet() {
  const r = store.run, B = bracket(r), cell = (id, win, s) => { const d = document.createElement('div'), p = id == null ? null : B.P[id]; d.className = (win ? 'w' : '') + (id === ME ? ' me' : ''); d.textContent = p ? nameOf(p) : ''; if (p?.seed) { const i = document.createElement('i'); i.textContent = p.seed; d.append(i) } if (win && s) { const b = document.createElement('b'); b.textContent = s; d.append(b) } return d }
  $('#sheetTitle').textContent = `${where(r.slam)}, the draw`; $('#sheet').replaceChildren(...B.rounds.map((M, k) => { const c = document.createElement('section'), h = document.createElement('h3'); h.textContent = ROUNDS[k]; const l = document.createElement('ol'); l.append(...M.map(m => { const li = document.createElement('li'); if (m.a === ME || m.b === ME) li.className = 'mine'; const s = m.s && r.lost && k === r.round && li.className ? m.s.split('-').reverse().join('-') : m.s; li.append(cell(m.a, m.w !== null && m.w === m.a, s), cell(m.b, m.w !== null && m.w === m.b, s)); return li })); c.append(h, l); return c }))
  $('#sheetDlg').showModal(); const m = [...$('#sheet').querySelectorAll('.mine')].at(-1), box = $('#sheet'); if (m) { const a = m.getBoundingClientRect(), b = box.getBoundingClientRect(); box.scrollTop += a.top - b.top - box.clientHeight / 2; box.scrollLeft += a.left - b.left - box.clientWidth / 2 + a.width / 2 }
}
/** The match is decided: write it down at once, so closing the page during the handshake loses nothing. */
function finishRound(w, score) { store.run = played(store.run, w === 0, score); if (champion(store.run)) store.cups.push({ slam: store.run.slam, tour: store.run.tour, level: store.run.level }); save() }
function advance() {
  const r = store.run, n = r.round; $('#again').textContent = 'See the draw'; if (champion(r)) { $('#resTitle').textContent = `${nameOf({ me: true })}, champion`; $('#resScore').textContent += `. ${where(r.slam)} is yours.` } else if (!r.lost) $('#resScore').textContent += `. Into the ${ROUNDS[n].toLowerCase()}.`; else $('#resScore').textContent += `. Out in the ${ROUNDS[n].toLowerCase()}.`
}
function prize() { const trophy = makeTrophy(store.run.slam), paper = new Confetti(); trophy.visible = paper.mesh.visible = false; scene.add(trophy, paper.mesh); return { trophy, paper } }
$('#toDraw').onclick = () => { sound.init(); if (link) leave(false); openDraw() }
$('#dr-enter').onclick = () => { store.run = enter({ slam: slam.id, tour: store.tour, level: store.level, mode: store.mode }); save(); openDraw() }
$('#dr-cam').onclick = () => { sound.init(); if (rival) startCam() }; $('#dr-mouse').onclick = () => { sound.init(); if (rival) begin(false) }; $('#dr-sheet').onclick = sheet; $('#sheetClose').onclick = () => $('#sheetDlg').close()
$('#dr-back').onclick = () => { goHome(); show('menu') }; $('#dr-player').onclick = () => { goHome(); show('player') }
$('#dr-quit').onclick = () => $('#quitDlg').showModal(); $('#quitNo').onclick = () => $('#quitDlg').close(); $('#quitYes').onclick = () => { $('#quitDlg').close(); goHome(); store.run = null; save(); drawUi() }
seg('#dr-level', () => store.level, v => store.level = v); seg('#dr-mode', () => store.mode, v => store.mode = v)
$('#toFriend').onclick = () => { goHome(); sound.init(); if (!link) lobby('new'); show('friend') }
$('#f-make').onclick = () => { deal.host = true; named(); deal.kind = store.duo; deal.mode = store.mode; $('#f-make').disabled = true; connect(async l => { const code = await l.host(); if (!code) return; $('#f-link').value = `${window.top === window ? location.origin + location.pathname : 'https://centercourt.darzini.com/'}?join=${code}`; lobby('wait') }).finally(() => $('#f-make').disabled = false) }
$('#f-join').onclick = () => { deal.host = false; const code = params.get('join'); named(); lobby('joining'); connect(l => l.join(code)) }
$('#f-copy').onclick = async () => { const b = $('#f-copy'); try { await navigator.clipboard.writeText($('#f-link').value) } catch { $('#f-link').select(); document.execCommand('copy') } b.textContent = 'Copied'; setTimeout(() => b.textContent = 'Copy link', 1600) }
$('#f-share').hidden = !navigator.share; $('#f-share').onclick = () => navigator.share({ title: 'Centre Stage', text: 'Play tennis with me', url: $('#f-link').value }).catch(() => {})
$('#f-cam').onclick = () => { sound.init(); startCam() }; $('#f-mouse').onclick = () => { sound.init(); arrive(false) }
$('#f-back').onclick = () => { offAir(); if (location.search.includes('join=')) history.replaceState(null, '', location.pathname); leave() }
$('#f-talk').checked = store.talk; $('#f-talk').onchange = () => { store.talk = $('#f-talk').checked; save() }
seg('#f-kind', () => store.duo, v => { store.duo = v; $('#friend').dataset.kind = v }); $('#friend').dataset.kind = store.duo; seg('#f-mode', () => store.mode, v => store.mode = v); seg('#f-level', () => store.level, v => store.level = v)
addEventListener('pagehide', () => link?.send({ k: 'bye' }))
let mouseX = 0
function press(side = 'fh') { if (!game) return; if (hl) return endHighlight(); if (cer) { if (cer.t > 1) results(); return } if (game.phase === 'await') return game.raise(); const w = game.want(); if (game.overhead && game.ball.y > 1.9 && !keys.KeyE) { game.under(); return game.swing({ hands: 1, type: 'fh', power: keys.ShiftLeft || keys.ShiftRight ? .92 : .65, shot: 'smash' }) } if (w) game.swing({ hands: 0, type: w === 'serve' ? w : side, power: keys.ShiftLeft || keys.ShiftRight ? .92 : .55, shot: keys.KeyE ? 'drop' : keys.KeyS ? 'slice' : keys.KeyW ? (keys.ShiftLeft || keys.ShiftRight ? 'heavy' : 'topspin') : keys.KeyQ ? 'lob' : 'drive' }) }
const keys = {}; let hopL = null, pushL = null
addEventListener('keydown', e => { if (e.target.matches?.('input,select')) return; keys[e.code] = true; if (screen !== 'play' || e.repeat) return; if (e.code === 'Space') { e.preventDefault(); if (!useCam) press() } if (e.code === 'Space' && useCam && hl) endHighlight(); if (e.code === 'KeyB' && !useCam) press('bh'); if (e.code === 'KeyF' && !useCam && game?.server === 0) game.dribble(.4); if (e.code === 'KeyC') game?.both(); if (e.code === 'KeyM') aid(); if ((e.code === 'KeyJ' || e.code === 'ArrowUp') && !useCam && game && !cer && !hl) { e.preventDefault(); me.jumpUp() } if (e.code === 'Escape') $('#quit').click() }); addEventListener('keyup', e => keys[e.code] = false)
tracker.onSwing = ev => hl || game?.swing(ev)

// ---- frame -----------------------------------------------------------------------------------
let T = 0, last = performance.now(), fpsN = 0, fpsT = 0, warm = 0; const cp = new THREE.Vector3(0, 3, 18), cl = new THREE.Vector3(), wantP = new THREE.Vector3(), wantL = new THREE.Vector3(), M4 = new THREE.Matrix4(), Q0 = new THREE.Quaternion(), S3 = new THREE.Vector3(), V3 = new THREE.Vector3(), idle = { x: 0, y: 1.4, z: 0 }
const framing = new Framing()
let iris = 1
/** The camera behind a player in play, into wantP and wantL. */
function behind(dt, g, a, fr, aspect) {
  if (g.phase === 'await' && g.server === 0) { // step in behind the server's shoulder and follow the bouncing ball
    const m = a.m, y = g.ball.y; wantP.set(a.x - 1.25 * m, 1.72, a.z + 2.5); wantL.set(a.x - .05 * m, .72 + y * .3, a.z - 2.2); return { fov: aspect < 1 ? 58 : 45, k: 1 - Math.exp(-dt * 3.2) } }
  const f = fr.aim(dt, { me: a, ball: g.view, next: g.soon(.22), live: g.show && ['rally', 'toss'].includes(g.phase), aspect, back: slam.hz - .4 }); wantP.copy(f.P); wantL.copy(f.L); return { fov: f.fov, k: 1 - Math.exp(-dt * (5 + 7 * f.quick)), quick: f.quick }
}
function cameraRig(dt) {
  if (!cer) iris += (1 - iris) * (1 - Math.exp(-dt * 6)); if (slam) gl.toneMappingExposure = slam.exposure * iris
  let k = 1 - Math.exp(-dt * 5), fov = 46
  if (hl) { fov = hl.camera(wantP, wantL, cam.aspect < 1); k = hl.cut ? 1 : 1 - Math.exp(-dt * 9) }
  else if (cer) { k = cer.camera(wantP, wantL, cam.aspect < 1) || 1 - Math.exp(-dt * 3); fov = cam.aspect < 1 ? 48 : 34; const s = cer.subject, d = venue.sun?.[0].position; let up = 1; if (s && d) { const x = wantP.x - s.x, z = wantP.z - s.z, q = (x * d.x + z * d.z) / (Math.hypot(x, z) * Math.hypot(d.x, d.z) + 1e-6); up += 1.05 * THREE.MathUtils.smoothstep(-q, -.15, .8) } iris = k === 1 ? up : iris + (up - iris) * (1 - Math.exp(-dt * 2)) } // the iris opens for a face with the sun behind it
  else if (screen === 'player') { const o = cam.aspect > 1 ? .62 : 0; wantP.set(-o, 1.5, home() + 3.8); wantL.set(-o, 1.0, home()); fov = 36 }
  else if (screen === 'play' && rep && game.phase === 'replay') { const a = Math.min(1, game.rt / 3.2), s = Math.sign(rep.x) || 1; wantP.set(rep.x + s * (1.5 - a * .9), 1.5 - a * 1.0, rep.z + (rep.z > 0 ? -1 : 1) * -(1.7 - a * 1.15)); wantL.set(rep.x, .02, rep.z); fov = 36; k = game.rt < .1 ? 1 : 1 - Math.exp(-dt * 7) }
  else if (screen === 'play') { const f = behind(dt, game, me, framing, cam.aspect); fov = f.fov; k = f.k; if (f.quick !== undefined) $('#tm').classList.toggle('dim', f.quick > .5) }
  else if (screen === 'result') { const o = cam.aspect > 1 ? 1.25 : 0; wantP.set(o + .2, 1.5, 7.6); wantL.set(o, 1.05, 13); fov = 38 }
  else { lookBack(dt); const turned = screen === 'menu' ? look.x : 0, lift = screen === 'menu' ? look.y : 0 // your player waiting to receive, seen from inside the court, on the open side of the menu
    const low = slam?.session === 'evening', a = turned + (low ? Math.sin(T * .09) * .1 - .62 : Math.sin(T * .09) * .2 - .3), w = cam.aspect > 1 ? 1.05 : 0, d = (low ? (cam.aspect > 1 ? 4.7 : 6) : cam.aspect > 1 ? 5.6 : 7.4) + 4 * Math.max(0, lift); wantP.set(-Math.sin(a) * d, (low ? .82 : 1.35) + lift * 5.5 + Math.sin(T * .13) * (low ? .07 : .15), Math.cos(a) * d + home()); wantL.set(-w * Math.cos(a), cam.aspect > 1 ? (low ? 1.42 : 1.02) : low ? 1.2 : .7, home() - w * Math.sin(a)); fov = low ? 48 : 36; // in the evening the camera sits low over the player's shoulder, looking past them at the net, the opponent and the sun
      const edge = slam ? slam.hz - .4 : 18; wantP.z = Math.max(-edge, Math.min(edge, wantP.z)); wantP.x = Math.max(-8.5, Math.min(8.5, wantP.x)) // never through the wall
      k = warm < 3 ? 1 : 1 - Math.exp(-dt * (look.t < 1.5 && screen === 'menu' ? 7 : 2.2)) }
  if (snap && !hl) { snap = false; k = 1 }
  cp.lerp(wantP, k); cl.lerp(wantL, k); cam.position.copy(cp); cam.lookAt(cl); if (Math.abs(cam.fov - fov) > .05) { cam.fov += (fov - cam.fov) * k; cam.updateProjectionMatrix() }
}
/** One picture for each player, from behind their own baseline. */
function drawRoom(dt, on) {
  iris += (1 - iris) * (1 - Math.exp(-dt * 6)); gl.toneMappingExposure = slam.exposure * iris; const w = innerWidth / 2, H = innerHeight, auto = gl.shadowMap.autoUpdate
  gl.setScissorTest(true); for (const h of halves) {
    const g = room.g[h.i], c = h.cam, f = behind(dt, g, g.A[0], h.framing, c.aspect), k = h.fresh ? 1 : f.k, s = h.i ? -1 : 1; h.fresh = false; h.P.lerp(wantP, k); h.L.lerp(wantL, k); c.fov += (f.fov - c.fov) * k; c.updateProjectionMatrix()
    c.position.set(h.P.x * s, h.P.y, h.P.z * s); c.lookAt(h.L.x * s, h.L.y, h.L.z * s); c.updateMatrixWorld()
    draw3(room.view(h.i), g, on && g.show, h.past, c, h.framing, h.i ? 0 : dt, h); showSpots(dt, g, h)
    distant(me.h, !!h.i); distant(opp.h, !h.i); pass.camera = c; gl.setViewport(h.i * w, 0, w, H); gl.setScissor(h.i * w, 0, w, H); comp.render(); gl.shadowMap.autoUpdate = false // the shadows are the same from both ends
  }
  gl.shadowMap.autoUpdate = auto; distant(me.h, false); distant(opp.h, false)
}
// The day goes by four times faster than it should: the sun and its shadows creep round, and clouds pass in front of it.
const SPEED = 4; let day = 0, drawn = 0, casters = null, sunN = 0
const dot = new THREE.WebGLRenderTarget(1, 1), away = new THREE.PerspectiveCamera(1, 1, .1, 2); away.position.set(0, 900, 0); away.lookAt(0, 990, 1) // looks at nothing, so that only the shadow is drawn
const bumpy = x => Math.sin(x) * .5 + Math.sin(x * 2.3 + 1.7) * .3 + Math.sin(x * .41 + 4) * .4
export function daylight(dt, still) {
  if (!venue?.sun) return
  day = Math.min(day + dt * SPEED, slam.session === 'evening' ? 1500 : 5400) /* stop before the stands put the whole court in shade */; const u = venue.sky.material.uniforms, veil = THREE.MathUtils.smoothstep(bumpy(T * .11 + 28), .42, .85) * (slam.id === 'wim' ? 1 : .8); u.veil.value = veil
  if (day - drawn > 8 && still && ++sunN % 5 === 0) { // the big shadow is only redrawn between points, a hair at a time
    drawn = Math.min(day, drawn + 24); const s = atSession(SLAMS.find(q => q.id === slam.id), slam.session, drawn), a = s.sky.az * Math.PI / 180, e = s.sky.el * Math.PI / 180, L = venue.sun[0]
    if (s.sky.el > 6) {
      u.sun.value.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)); u.top.value.set(s.sky.top); u.hor.value.set(s.sky.horizon); u.sunC.value.set(s.sky.sun); L.color.set(s.sky.sun); slam.key = s.key; venue.sun.slice(1).forEach(l => l.userData.dir.copy(u.sun.value)); suns()
      L.position.copy(u.sun.value).multiplyScalar(110); L.updateMatrixWorld()
      const dyn = [me.group, opp.group, ball], was = dyn.map(o => o.visible); dyn.forEach(o => o.visible = false); casters.forEach(o => o.castShadow = true); L.shadow.needsUpdate = gl.shadowMap.needsUpdate = true; const rt = gl.getRenderTarget(); gl.setRenderTarget(dot); gl.render(scene, away); gl.setRenderTarget(rt); L.shadow.needsUpdate = false; casters.forEach(o => o.castShadow = false); dyn.forEach((o, i) => o.visible = was[i])
    }
  }
  venue.sun[0].intensity = slam.key * (1 - .38 * veil)
}
/** The ball, its shadow, its streak and the closing ring, as one camera sees them. h: which half of a shared screen. */
function draw3(bp, g, on, tail, c, fr, dt, h) {
  const s = h?.i ? -1 : 1
  if (on) {
    ball.position.set(bp.x, Math.max(R, bp.y), bp.z); { const px = R * 2 / Math.max(.2, c.position.distanceTo(ball.position)) / (2 * Math.tan(c.fov * Math.PI / 360)), w = hl ? 0 : 1; ball.turn(bp.wx * w, bp.wy * w, bp.wz * w, dt * (g?.scale ?? 1), px * innerHeight * dpr, rep || hl ? 1 : Math.min(2.7, Math.max(1, (.0135 + .006 * fr.high) / px))) }
    const sd = venue.sun?.[1].userData.dir, by = Math.max(R, bp.y); if (sd) { blob.position.set(bp.x - sd.x / sd.y * by, .006, bp.z - sd.z / sd.y * by); blob.rotation.y = Math.atan2(sd.x, sd.z); blob.scale.set(.4 + by * .02, 1, (.4 + by * .02) / sd.y); blob.material.opacity = .5 / (1 + by * 1.3) } else { blob.position.set(bp.x, .005, bp.z); blob.material.opacity = .42 * Math.exp(-bp.y * .8); blob.scale.setScalar(1 + bp.y * .5) }
    if (dt > 0 || h) { tail.pop(); tail.unshift(ball.position.clone()) }
    trU.a.value.copy(tail[0]); trU.b.value.copy(tail[1]); trU.c.value.copy(tail[2])
  }
  const p = on && !hl && g.cue, left = p ? p.t - g.t - g.lead : 9
  ring.visible = !!p && left < .95 && left > -.05 && store.ring
  if (ring.visible) { ring.position.set(p.x * s, p.y, p.z * s); ring.quaternion.copy(c.quaternion); ring.scale.setScalar(.13 + Math.max(0, left) * .85); ring.material.opacity = Math.min(1, (.95 - left) * 3); ring.material.color.set(left < .16 ? '#ffffff' : '#d8f24a') }
}
export function frame(dt) {
  T += dt; warm++; wind.step(T)
  if (screen === 'play' || screen === 'menu') lit.style.transform = `scaleX(${sound.level(dt).toFixed(3)})`
  if (screen === 'setup') setupTick(dt)
  let bp = idle
  if (hlNext && (hlNext.in -= dt) <= 0) roll()
  if (hl) { // the match holds still while the winner is shown again
    const l = useCam ? tracker.live : null; hold = l?.bothUp ? hold + dt : 0; hl.step(dt); if (hl.done || hold > .35) endHighlight(); else bp = hl.ball
  }
  if (!hl && game && screen === 'play') {
    syncLag()
    if (room) halves.forEach((h, i) => obey(room.g[i], pair?.p[i], h, [me, opp][i]))
    else if (useCam) { const l = tracker.live; if (l?.hop && l !== hopL) { hopL = l; game.hop() } tracker.reader.chip = game.returning && !game.second; tracker.reader.punch = !!game.plan?.[0]?.volley; tracker.reader.loft = game.atNet(1); game.step = l?.step || 0; game.lean = l ? THREE.MathUtils.clamp(l.lean, -.5, .5) * me.m : 0; if (l) game.side = l.pos; tracker.want = game.want(); tracker.reader.over = game.overhead; if (l?.under) game.under(); if (l?.air > .28) game.hopT = -9; if (l?.push && l !== pushL) { pushL = l; game.dribble(l.push) } if (l?.raised) game.raise(); hold = l?.bothUp ? hold + dt : 0; if (hold > .35) game.both() } else { game.aim = mouseX; game.step = keys.KeyF ? 1 : 0; game.side = ((keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0)) * .7 }
    if (params.has('auto')) auto()
    if (cer) { cer.step(dt); if (cer.t > .2) { clap = Math.max(clap, .75); cheer = Math.max(cheer, .22) } if (cer.done) results() } else if (room) { room.update(dt); showRoom(dt) } else game.update(dt)
    bp = game.view
  }
  const two = !!room && screen === 'play' && !cer, tr = two ? pair?.p[0].track || null : useCam && screen === 'play' ? tracker.track : null
  if (two !== split) { split = two; pass.camera = cam; comp.renderTarget2.samples = two ? 2 : 4; comp.renderTarget2.dispose(); if (two) lone = dpr; else dpr = Math.max(dpr, lone); size(); snap = true; if (two) for (const h of halves) h.fresh = true; else { gl.setScissorTest(false); gl.setViewport(0, 0, innerWidth, innerHeight) } }
  habits.update(dt, !!game && screen === 'play' && !cer && !hl && ['over', 'ready', 'await'].includes(game.phase), venue?.kids)
  if (venue) {
    me.spin = screen === 'player' ? spin : 0; me.rest = opp.rest = screen === 'result' || !!cer; me.calm = screen !== 'play' && screen !== 'result'; me.shadows = screen === 'menu'; if (me.shadows) me.shadow(dt, clear()); else if (me.calm) { me.serving = false; me.ready(dt, screen !== 'player', clear()) } else if (!(me.showT > 0)) me.h.pose.twirl = 0
    if (hl) { me.h.billow(dt * hl.rate()); opp.h.billow(dt * hl.rate()) } else { me.update(dt, screen === 'player' ? { x: 0, y: 1.5, z: 5 } : bp, tr); opp.update(dt, two ? room.view(1) : bp, two ? pair?.p[1].track || null : duo() && screen === 'play' ? theirs() : null); if (duo()) report(tr); if (film && game && screen === 'play' && !cer) film.take(game.t, bp) } suns()
    const on = game && screen === 'play' && game.show && !cer; ball.visible = !!on && !hawk.visible; blob.visible = !!on && !rep; trail.visible = !!on && game.phase !== "replay" && Math.hypot(bp.vx, bp.vz) > 5
    if (!two) { draw3(bp, game, on, past, cam, framing, dt); showWay(); showSpots(dt) }
    pp.forEach((q, i) => { if (q.l > 0) { q.l -= dt * 1.7; q.v.y -= 2.4 * dt; q.v.multiplyScalar(1 - 2.5 * dt); q.v.x += wind.x * 1.1 * dt; q.v.z += wind.z * 1.1 * dt; q.p.addScaledVector(q.v, dt) } dust.setMatrixAt(i, M4.compose(q.p, Q0.identity(), S3.setScalar(q.l > 0 ? (.025 + (1 - q.l) * .13) * q.s : 0))) }); pp.forEach((q, i) => dustA.array[i * 2] = Math.max(0, q.l) ** 1.6 * .3); dustA.needsUpdate = dust.instanceMatrix.needsUpdate = true
    cheer = Math.max(0, cheer - dt * .24); clap = Math.max(0, clap - dt * .2); crowdU.time.value = T; crowdU.cheer.value = cheer; crowdU.clap.value = game?.phase === 'replay' ? .9 : clap; crowdStep(dt); crowdU.ball.value.set(on ? bp.x : 0, 1, on ? bp.z : Math.sin(T * .2) * 9)
    venue.updNet(T); venue.sky.material.uniforms.t.value = T; { const g = cer?.visitor; if (g) venue.umpire.pose.look.copy(venue.umpire.root.worldToLocal(V3.set(g.x, 1.6, g.z))); else venue.umpire.pose.look.set(-(on ? bp.z : 0), 0, -7) } venue.umpire.apply()
    if ((tapT -= dt) < 0) $('#tm').classList.remove('on'); if ((umpT -= dt) < 0) $('#ump').classList.remove('on'); if ((comT -= dt) < 0) $('#com').classList.remove('on'); crowdU.wave.value = (T * 1.15) % (Math.PI * 2); if ((banT -= dt) < 0) $('#banner').classList.remove('on'); if ((spdT -= dt) < 0) $('#speed').classList.remove('on')
    if (!two) cameraRig(dt); daylight(dt, !game || screen !== 'play' || cer || ['over', 'ready', 'await', 'query'].includes(game.phase)); grade.uniforms.t.value = T % 10; grade.uniforms.px.value.set(1 / comp.renderTarget1.width, 1 / comp.renderTarget1.height); if (two) drawRoom(dt, on); else comp.render()
  }
}
// ?auto lets the game play itself for demos and checks
let autoE = 0, autoT = -1
function auto() { if (game.phase === 'await') game.raise(); if (game.hitT !== autoT) { autoT = game.hitT; autoE = (Math.random() - .5) * .18; game.aim = Math.random() * 1.6 - .8 } else if (!params.has('hold')) mouseX = game.aim; const w = game.want(); if (w === 'serve' ? game.tossT > .96 : w && game.plan[0].t - game.t < .06 + autoE) game.swing({ type: w, power: .3 + Math.random() * .6, shot: ['drive', 'topspin', 'slice', 'drop', 'drive'][Math.random() * 5 | 0] }) }
let oops
function loop(now) {
  if (useCam && (tracker.on || room) && now - last < 12.5) return requestAnimationFrame(loop) // on a fast screen, sixty pictures a second is plenty: the rest of the machine is busy reading your body
  const dt = Math.min(.05, (now - last) / 1000); last = now
  // hold close to 60 fps by trading resolution. Resizing wipes the canvas, so it has to come before the frame is drawn, never after
  if (venue && !dbg.freeze && document.visibilityState === 'visible' && !body.classList.contains('busy')) { fpsN++; fpsT += dt; if (fpsT > 1.5) { const f = fpsN / fpsT; dbg.fps = Math.round(f); fpsN = fpsT = 0; const least = slow ? .5 : Math.min(useCam ? .9 : 1, Math.sqrt((split ? 1.7e6 : 1.8e6) / (innerWidth * innerHeight))); if (f < (useCam ? 42 : 56) && f > (slow ? 0 : useCam ? 6 : 14) && dpr > least && warm > 200) { dpr = Math.max(least, dpr * .88); size() } } }
  requestAnimationFrame(loop) // asked for first, so that one bad picture can never stop the match
  if (!dbg.freeze) try { frame(dt) } catch (e) { if (oops !== (oops = e.message)) console.error(e) }
}
export const dbg = window.centreStage = { habits, get venue() { return venue }, glow, grade, setTour, loadWomen, comp, bloom, setDpr: v => { dpr = v; size() }, fps: 0, freeze: false, get game() { return game }, get room() { return room }, get pair() { return pair }, halves, beginRoom, get cer() { return cer }, get dpr() { return dpr }, me, opp, tracker, sound, store, startCam, begin, show, get link() { return link }, get friend() { return friend }, get step() { return step }, arrive, leave, openDraw, get rival() { return rival }, get slam() { return slam }, loadSlam, wearFace, captureFace, cam, scene, gl, frame, daylight, draw: () => { suns(); comp.render() }, get screen() { return screen } }
;(async () => { try {
  // the opening screen hands over once the tracker has a ball and a number to show, and the court has finished drawing
  const rest = ms => new Promise(r => setTimeout(r, ms)), ball = Promise.race([$('#load img').decode().catch(() => {}), rest(4000)]), drawn = rest(params.has('auto') ? 0 : Math.max(0, 1700 - performance.now()))
  const lifted = Promise.all([ball, drawn]).then(() => $('#intro').classList.add('gone'))
  size(); orderPrints(); await loadPeople(p => { $('#loadmsg').textContent = 'Getting the players ready…'; window.loaded(.12 + .63 * p) }, [store.look, store.opp].map(l => 'hair_' + (l.hair || 'short')).concat('hair_short')); if (params.has('wta')) store.tour = 'f'; if (store.tour === 'f') try { await loadWomen(); if (params.has('wta') && store.look.person < 5) { store.tour = 'm'; await setTour('f') } } catch { store.tour = 'm'; Object.assign(store.look, (store.kept.m || FRESH.m).me); Object.assign(store.opp, (store.kept.m || FRESH.m).them) } tourUi(); them(); document.querySelectorAll('#p-tour button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === store.tour)); if (store.look.face) try { await wearFace(store.look.face) } catch { store.look.face = null } relook(); faceUi(); window.loaded(.76); await loadSlam(SLAMS.some(s => s.id === params.get('slam')) ? params.get('slam') : store.slam); window.loaded(1, .25); await Promise.all([lifted, rest(260)]); jot('cs-opening'); jot('cs-light', slow && '1'); if (params.has('join')) { lobby('invite'); show('friend') } else show('menu'); requestAnimationFrame(loop); if (params.has('auto')) { sound.voice = false; begin(false) }
} catch (e) { console.error(e); if (body.dataset.screen === 'load') window.stuck(e?.net ? 'net' : 'other') } })()
