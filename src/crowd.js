// The crowd. Twelve dressed people are photographed at load from the 7 angles the court can see, in 10 poses, into an atlas of
// surface normals and material masks; every seat then draws one, relit live by the stadium's own lights.
import * as THREE from 'three'
import { Human } from './human.js'
import { people } from './people.js'
import { picture } from './fetch.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
const CW = 156, CH = 256, YAWS = 7, POSES = 10, VARS = 12, WIDE = 4, COLS = YAWS * WIDE, ROWS = POSES * 3, W = COLS * CW, H = ROWS * CH
// world size of the picture and height of its lower edge above the floor, per pose
const SIT = [.92, 1.5, 0], STAND = [1.36, 2.04, .38]
const V = (x, y, z) => new THREE.Vector3(x, y, z)
// g: garment. 0 tee, 1 polo, 2 shirt with buttons and pocket, 3 knitted stripes, 4 checks, 5 floral, 6 zipped jacket, 7 V-neck with trim
const VARIANTS = [
  { person: 0, hair: 'short', top: 'none', w: 1.04, g: 1 }, { person: 3, hair: 'long', top: 'none', w: .9, long: 0, b: .93, shades: 1, g: 5 }, { person: 4, hair: 'crop', top: 'panama', w: 1.14, long: 1, shades: 1, g: 2 }, { person: 3, hair: 'ponytail', top: 'cap', w: .88, b: .92, g: 0 },
  { person: 1, hair: 'curly', top: 'none', w: 1, long: 0, g: 3 }, { person: 3, hair: 'bob', top: 'panama', w: .92, b: .94, shades: 1, g: 7 }, { person: 4, hair: 'none', top: 'none', w: 1.2, long: 1, g: 4 }, { person: 2, hair: 'short', top: 'cap', w: 1.08, shades: 1, g: 1, bare: 1 },
  { person: 3, hair: 'bob', top: 'none', w: .96, b: .95, long: 1, g: 6 }, { person: 0, hair: 'crop', top: 'none', w: 1.15, b: 1.02, shades: 1, g: 4 }, { person: 2, hair: 'long', top: 'none', w: .9, b: .92, long: 1, g: 3 }, { person: 1, hair: 'crop', top: 'cap', w: 1.05, g: 6, long: 1 },
]
// hands resting in different ways so neighbours do not match
const REST = [[[.1, .72, -.36], [-.1, .7, -.37]], [[.2, .68, -.42], [-.2, .68, -.42]], [[.03, .86, -.27], [-.05, .82, -.25]], [[.12, .8, -.34], [-.02, .77, -.36]], [[.22, .66, -.3], [-.12, .7, -.4]], [[.02, .74, -.42], [-.03, .73, -.43]]]
const seated = k => k < 4 || k === 6 || k === 7
function pose(h, k, v) {
  const p = h.pose, sit = seated(k), r = REST[(v * 5) % 6]; p.kneeR = p.kneeL = null
  if (sit) {
    const sp = .1 + (v % 4) * .03; p.hipY = .5; p.hipZ = 0; p.pitch = [.02, .2, -.08, .1, .32, .05][v % 6]; p.roll = ((v * 7) % 5 - 2) * .025; p.yaw = ((v * 3) % 5 - 2) * .06
    p.footR = V(sp + .04, 0, -.44 + (v % 3) * .06); p.footL = V(-sp - .04, 0, -.42 - (v % 2) * .07); p.kneeR = V(sp, .56, -.6); p.kneeL = V(-sp, .56, -.6)
    p.handR = V(...r[0]); p.handL = V(...r[1])
  } else { p.hipY = .93; p.pitch = -.03; p.roll = 0; p.yaw = 0; p.footR = V(.15, 0, 0); p.footL = V(-.15, 0, 0) }
  p.look = V(0, sit ? .7 : 1.2, -9)
  if (k === 0) p.look = V(-6.5, .4, -7); if (k === 1) p.look = V(6.5, .4, -7)
  if (k === 2) { p.handR = V(.13, 1.02, -.36); p.handL = V(-.13, 1.03, -.35) }
  if (k === 3) { p.handR = V(.035, 1.03, -.38); p.handL = V(-.035, 1.04, -.37) }
  if (k === 6) { p.handR = V(.055, 1.2, -.36); p.handL = V(-.055, 1.2, -.36); p.look = V(0, 1.1, -9) } // filming
  if (k === 7) { p.handR = V(.06, 1.15, -.23); p.pitch = -.06; p.look = V(0, 1.5, -9) } // a drink
  if (k === 4) { const up = v % 3; p.handR = up === 2 ? V(.05, 1.62, -.32) : V(.34, 2.0, -.12); p.handL = up === 0 ? V(-.33, 1.98, -.14) : up === 1 ? V(-.12, 1.25, -.33) : V(-.05, 1.6, -.33) }
  if (k === 5) { p.handR = v % 3 === 2 ? V(.15, 1.6, -.32) : V(.27, 2.02, -.2); p.handL = v % 3 === 0 ? V(-.26, 2.02, -.2) : V(-.16, 1.42, -.34) }
  if (k === 8) { p.handR = V(.12, 1.28 + (v % 3) * .05, -.38); p.handL = V(-.12, 1.29 + (v % 3) * .05, -.37) } // on their feet and clapping: hands apart, hands together
  if (k === 9) { p.handR = V(.035, 1.29 + (v % 3) * .05, -.4); p.handL = V(-.035, 1.3 + (v % 3) * .05, -.39) }
  p.rac = V(-.15, .95, -.25).normalize(); p.leftAxis = V(.15, .95, -.25).normalize(); p.leftOn = 0
}
const vert = `#include <common>
#include <skinning_pars_vertex>
varying vec3 vN,vP; varying vec2 vU;
void main(){ vP=position; vU=uv; vec3 objectNormal=normal; vec3 transformed=position;
#ifdef LONGS
 if(position.y<.97&&abs(position.x)<.3) transformed+=normal*LEGW*smoothstep(.07,.14,position.y); if(SLEEVE>.5&&position.y>1.&&abs(position.x)>.2) transformed+=normal*.016;
#endif
#ifdef TAPER
 transformed-=normal*.016*smoothstep(.86,.72,position.y); // shorts narrowing into trouser legs
#endif
#ifdef SOFT
 { float t=smoothstep(.2,.14,abs(position.x))*step(position.z,.02); objectNormal=normalize(mix(normal,normalize(vec3(position.x*1.1,.02,position.z-.02)),t*.75)); if(abs(position.x)>.2) transformed+=normal*.006; } // a loose shirt hangs over the chest, it does not follow it
#endif
#ifdef USE_SKINNING
#include <skinbase_vertex>
#include <skinnormal_vertex>
#include <skinning_vertex>
#endif
vN=normalize((modelViewMatrix*vec4(objectNormal,0.)).xyz); gl_Position=projectionMatrix*modelViewMatrix*vec4(transformed,1.); }`
const frag = `varying vec3 vN,vP; varying vec2 vU; uniform int pass; uniform float part,lng,garment,bare,mean,hasMap; uniform vec2 seedv; uniform sampler2D map;
float h3(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n3(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
float ln(float d,float w){ return smoothstep(w,w*.45,abs(d)); }
void main(){ float pt=part, d=1., alt=0.; vec3 n=normalize(vN), q=vP+seedv.xyx; vec4 tx=hasMap>.5?texture2D(map,vU):vec4(1.); float lum=dot(tx.rgb,vec3(.3,.59,.11));
 if(part==3.&&hasMap>.5&&tx.a<.4) discard;
 if(part==4.&&tx.a<.6) discard;
 if(part==2.&&bare<.5&&vP.y<.7) discard;
 bool sleeve=part==1.&&abs(vP.x)>.2&&abs(vP.x)<.5&&vP.y>1.&&lng>.5, leg=part==1.&&vP.y<.97&&abs(vP.x)<.3&&bare<.5; if(sleeve) pt=0.; if(leg) pt=2.;
 if(pt==0.){ // garments, drawn in the body's own space so stripes bend round it
  float along=abs(vP.x)>.2&&vP.y>1.05?abs(vP.x)*.72-vP.y*.7:vP.y, arc=atan(vP.x,-vP.z)*.13; bool front=vP.z<0.&&abs(vP.x)<.19&&part==0.; float weave=.94+.12*n3(q*vec3(420.,300.,420.)); d=weave;
  float f=abs(n3(q*vec3(15.,9.,15.)+n3(q*7.)*3.)-.5)*2.; d*=.86+.2*f; n=normalize(n+vec3(n3(q*14.+3.)-.5,n3(q*11.+9.)-.5,0.)*(sleeve?.45:.3));
  float rib=part==0.?vU.x:0., collar=smoothstep(.4,.6,rib)*smoothstep(1.6,1.4,rib), hem=smoothstep(2.4,2.8,rib)*.6, cuff=smoothstep(1.4,1.6,rib)*smoothstep(2.6,2.4,rib);
  if(garment==1.){ alt=max(collar,cuff); if(front&&vP.y>1.33){ d*=1.-.4*ln(abs(vP.x)-.016,.0035); d*=1.-.6*step(length(vec2(vP.x,mod(vP.y,.045)-.02)),.006); } }
  if(garment==2.){ if(front){ d*=1.-.35*ln(abs(vP.x)-.018,.0035); alt=step(length(vec2(vP.x,mod(vP.y,.075)-.03)),.0065); vec2 pk=abs(vec2(vP.x+.085,vP.y-1.335))-vec2(.042,.05); float b=max(pk.x,pk.y); d*=1.-.35*ln(b,.004); } d*=1.+.12*collar;  }
  if(garment==3.){ alt=smoothstep(.42,.5,abs(fract(along*15.)-.5)*2.*.5+.25); d*=.93+.14*step(.5,fract(along*300.)); }
  if(garment==4.){ float a=step(.5,fract(along*17.)), b=step(.5,fract(arc*17.+(sleeve?vP.y*12.:0.))); alt=(a+b)*.42; d*=1.-.25*ln(fract(along*17.)-.25,.05)-.25*ln(fract(arc*17.)-.25,.05); }
  if(garment==5.){ vec3 c=q*26.; vec3 i=floor(c); vec3 o=fract(c)-.5-(vec3(h3(i),h3(i+7.),h3(i+3.))-.5)*.5; float a=atan(o.y,o.x+o.z), rr=length(o); alt=smoothstep(.42,.34,rr/(.72+.28*cos(a*5.)))*step(.35,h3(i+11.)); d*=1.-.45*smoothstep(.12,.07,rr)*alt; }
  if(garment==6.){ if(front) alt=ln(vP.x,.007); d*=1.-.35*ln(abs(vP.x)-.165+(vP.y-1.3)*.1,.004)*step(1.1,vP.y); d*=.9+.1*step(.5,fract(along*22.)); alt=max(alt,collar*.8); }
  if(garment==7.){ alt=max(collar,cuff); if(front) alt=max(alt,ln((1.5-vP.y)*.55-abs(vP.x),.008)*step(1.36,vP.y)); }
  if(garment==0.){ if(part==0.){ alt=step(abs(vP.y-1.3),.034)*step(.007,abs(vP.y-1.3)); } d*=1.-.12*collar; }
  d*=(1.-.25*hem)*(1.-.14*collar); }
 if(pt==2.){ float f=abs(n3(q*vec3(15.,7.,15.)+n3(q*7.)*3.)-.5)*2.; d=(.74+.34*f)*(.93+.14*n3(q*vec3(500.,120.,500.))); d*=1.-.25*ln(abs(vP.x)-.2,.006); n=normalize(n+vec3(n3(q*14.+3.)-.5,n3(q*11.+9.)-.5,0.)*.75); }
 if(pt==1.) d=clamp(pow(lum/max(mean,.05),1.15),.1,1.35);
 if(part==3.) d=hasMap>.5?.35+1.5*lum:.8;
 if(part==7.){ if(tx.a<.35) discard; d=.45; }
 if(part==4.) d=.25+lum; if(part==8.) d=.05; if(part==6.){ pt=0.; alt=1.; d=.35+.75*tx.r/.56*.8; } if(part==5.){ pt=0.; alt=1.; d=.9+.12*n3(q*260.); }
 if(pass==0){ vec3 w=pt==0.?vec3(1,0,0):pt==1.?vec3(0,1,0):pt==2.?vec3(0,0,1):vec3(0); gl_FragColor=vec4(w,1.); }
 else { d*=.52+.48*smoothstep(-.75,.45,n.y); gl_FragColor=vec4(n.xy*.5+.5,clamp(d*.62,0.,1.),clamp(alt,0.,1.)); } }`
let atlas = null
// Every visitor used to take these 1,680 photographs again, which a weak graphics card needs minutes for. They are the same each time, so they were taken once (blender/crowd.py) and are only stuck into the album here.
// One picture per person, eight grey panels: four of what is skin, cloth or hair and where, four of which way it faces, its shade and its pattern.
let prints = null
export const orderPrints = () => prints ??= Array.from({ length: VARS }, (_, v) => picture(`crowd/${v}.webp`).then(img => img, () => null))
/** Fills the album one person at a time, so the page stays awake and a slow card is never handed one huge job. A picture that does not arrive is taken here instead, the old way. */
export async function seatCrowd(gl, progress, small = false) {
  if (atlas) return; orderPrints(); const pics = []; for (const p of prints) { pics.push(await p); progress?.(pics.length / VARS * .7) }
  const breathe = () => new Promise(r => setTimeout(r)); if (pics.some(p => !p)) { const shoot = photographs(gl); for (let v = 1; ; v++) { const { done, value } = shoot.next(); if (done) { atlas = value; return } progress?.(.7 + .3 * v / VARS); await breathe() } }
  const out = album(small ? .5 : 1), t = new THREE.Texture(), mat = new THREE.ShaderMaterial({ uniforms: { t: { value: t }, row: { value: 0 } }, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'varying vec2 v; uniform sampler2D t; uniform float row; float g(float c){ return texture2D(t,vec2((v.x+c)*.25,(v.y+row)*.5)).r; } void main(){ gl_FragColor=vec4(g(0.),g(1.),g(2.),g(3.)); }' }), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), scene = new THREE.Scene(), cam = new THREE.Camera(); quad.frustumCulled = false; scene.add(quad)
  t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = small ? THREE.LinearFilter : THREE.NearestFilter; t.colorSpace = THREE.NoColorSpace
  for (let v = 0; v < VARS; v++) {
    const keep = gl.getRenderTarget(), ac = gl.autoClear; gl.autoClear = false; t.image = pics[v]; t.needsUpdate = true
    for (let p = 0; p < 2; p++) { mat.uniforms.row.value = p; place(out[p], v, small ? .5 : 1); gl.setRenderTarget(out[p]); gl.render(scene, cam) }
    gl.autoClear = ac; gl.setRenderTarget(keep); progress?.(.7 + .3 * (v + 1) / VARS); await breathe()
  }
  t.dispose(); mat.dispose(); quad.geometry.dispose(); prints = null; atlas = out.map(o => o.texture)
}
const album = (k = 1) => [0, 1].map(() => new THREE.WebGLRenderTarget(W * k, H * k, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 4 }))
const place = (t, v, k = 1) => { t.viewport.set((v % WIDE) * YAWS * CW * k, Math.floor(v / WIDE) * POSES * CH * k, YAWS * CW * k, POSES * CH * k); if (v === VARS - 1) t.texture.generateMipmaps = true }
export function crowdAtlas(gl) { if (!atlas) { const shoot = photographs(gl); let r; while (!(r = shoot.next()).done); atlas = r.value } return atlas }
/** The same pictures, one spectator at a time, as blender/crowd.py wants them. */
export const crowdNegatives = (gl, keep) => { for (const _ of photographs(gl, keep)); }
function* photographs(gl, keepsake) {
  const out = album(), tile = new THREE.WebGLRenderTarget(YAWS * CW, POSES * CH, { samples: 4 })
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 20), keep = { ac: gl.autoClear, rt: gl.getRenderTarget(), c: gl.getClearColor(new THREE.Color()), a: gl.getClearAlpha(), sh: gl.shadowMap.enabled }
  const spent = [], begin = () => { gl.shadowMap.enabled = false; gl.autoClear = false; gl.setClearColor(0, 0) }, end = () => { gl.autoClear = keep.ac; gl.shadowMap.enabled = keep.sh; gl.setClearColor(keep.c, keep.a); gl.setRenderTarget(keep.rt) }
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { t: { value: tile.texture } }, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'varying vec2 v; uniform sampler2D t; void main(){ gl_FragColor=texture2D(t,v); }' })), qs = new THREE.Scene(), qc = new THREE.Camera(); qs.add(quad); quad.frustumCulled = false
  const lens = x => new THREE.SphereGeometry(1, 14, 8).scale(.0235, .0185, .009).translate(x, 0, 0), bar = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z), shade = mergeGeometries([lens(-.031), lens(.031), bar(.022, .004, .005, 0, .006, -.002), bar(.004, .006, .1, -.069, .006, .05), bar(.004, .006, .1, .069, .006, .05), bar(.018, .005, .006, -.06, .006, .002), bar(.018, .005, .006, .06, .006, .002)])
  for (let v = 0; v < VARS; v++) {
    begin(); const o = VARIANTS[v], h = new Human({ hair: o.hair, top: o.top, build: o.b || 1, person: o.person, cuff: false }); h.racquet.visible = false; const bx = o.w * (o.person === 3 ? .8 : .84), bz = o.w * .9; h.root.scale.x *= bx; h.root.scale.z *= bz; h.head.scale.set(.97 / bx, 1, .97 / bz) // ordinary builds, not athletes: narrower everywhere but the head
    scene.add(h.group)
    if (o.shades) { const e = people.eyeAt(o.person), nk = h.skel.boneInverses[11].elements; const g = new THREE.Mesh(shade, new THREE.MeshBasicMaterial()); g.position.set(0, e.y + nk[13], e.z + nk[14] - .014); g.userData.part = 8; h.head.add(g) }
    const phone = new THREE.Mesh(new THREE.BoxGeometry(.15, .078, .01), new THREE.MeshBasicMaterial()), cup = new THREE.Mesh(new THREE.CylinderGeometry(.036, .029, .12, 12), new THREE.MeshBasicMaterial()); phone.userData.part = 8; phone.position.set(0, 1.25, -.4); cup.userData.part = 5; cup.position.set(.035, 1.2, -.27); h.group.add(phone, cup)
    const mats = []
    h.group.traverse(m => {
      if (!m.isMesh) return; const part = m.userData.part ?? 1, map = m.material.map || null, me = map?.userData.mean, lash = part === 3 && !m.material.alphaTest; m.material.dispose()
      m.material = new THREE.ShaderMaterial({ defines: part === 0 ? { SOFT: 1 } : part === 2 && !o.bare ? { TAPER: 1 } : part === 1 ? { LONGS: 1, LEGW: o.bare ? '0.' : '.024', SLEEVE: o.long ? '1.' : '0.' } : {}, side: part === 3 ? THREE.DoubleSide : THREE.FrontSide, vertexShader: vert, fragmentShader: frag, uniforms: { pass: { value: 0 }, part: { value: lash ? 7 : part }, lng: { value: o.long || 0 }, garment: { value: o.g }, bare: { value: o.bare || 0 }, map: { value: map }, hasMap: { value: map ? 1 : 0 }, mean: { value: me ? me.r * .3 + me.g * .59 + me.b * .11 : .4 }, seedv: { value: new THREE.Vector2(v * 1.7, v * .9) } } }); mats.push(m.material)
    })
    for (let pass = 0; pass < 2; pass++) {
      mats.forEach(m => m.uniforms.pass.value = pass); gl.setRenderTarget(tile); tile.scissorTest = false; tile.viewport.set(0, 0, tile.width, tile.height); gl.setRenderTarget(tile); gl.clear()
      for (let k = 0; k < POSES; k++) {
        pose(h, k, v); h.apply(); phone.visible = k === 6; cup.visible = k === 7; const [w, hh, y0] = seated(k) ? SIT : STAND; cam.left = -w / 2; cam.right = w / 2; cam.bottom = y0; cam.top = y0 + hh; cam.updateProjectionMatrix()
        for (let i = 0; i < YAWS; i++) { const a = (i - 3) * Math.PI / 6; cam.position.set(-Math.sin(a) * 6, .5, -Math.cos(a) * 6); cam.lookAt(0, .5, 0); cam.position.y = 0; tile.viewport.set(i * CW, k * CH, CW, CH); gl.setRenderTarget(tile); gl.render(scene, cam) }
      }
      if (keepsake) { const px = new Uint8Array(tile.width * tile.height * 4); gl.setRenderTarget(null); gl.readRenderTargetPixels(tile, 0, 0, tile.width, tile.height, px); keepsake(v, pass, px, tile.width, tile.height) }
      const t = out[pass]; place(t, v)
      gl.setRenderTarget(t); gl.render(qs, qc)
    }
    scene.remove(h.group); spent.push(...mats); end(); yield // the materials are kept to the end: throwing them away after each person made the graphics card build the same programs twelve times over
  }
  spent.forEach(m => m.dispose()); tile.dispose()
  return out.map(t => t.texture)
}
// How far each kind of spectator has got: up on their feet, arms in the air, clapping. They react in their own time and take as long as a body takes, whatever the noise does.
const KINDS = 256, life = new Float32Array(KINDS * 4), wait = new Float32Array(KINDS * 3), fr = x => x - Math.floor(x)
let lifeT = null
export function crowdStep(dt) {
  const U = crowdU, cheer = U.cheer.value, clap = U.clap.value; U.soft.value += (cheer - U.soft.value) * (1 - Math.exp(-dt * 2.2)); U.stir.value += dt * U.soft.value
  for (let i = 0; i < KINDS; i++) {
    const sd = (i + .5) / KINDS, want = [cheer > sd * .88 + .05 + .06, cheer > .48 + .55 * fr(sd * 41), clap > fr(sd * 3.7) * .9 + .05], late = [.1 + .7 * fr(sd * 97), .15 + .6 * fr(sd * 53), .05 + .5 * fr(sd * 71)], up = [1 / .8, 1 / .7, 1 / .45], down = [1 / 1.25, 1 / .9, 1 / .7]
    if (want[0]) want[2] = true // nobody stands there with their hands in their lap
    for (let k = 0; k < 3; k++) { const j = i * 4 + k, w = i * 3 + k, on = want[k] ? 1 : 0, away = life[j] < .5 ? 0 : 1; if (life[j] === 0 || life[j] === 1) { wait[w] = on === away ? 0 : wait[w] + dt; if (wait[w] < late[k] * (on ? 1 : 1.8)) continue; if (on === away) continue } life[j] = Math.min(1, Math.max(0, life[j] + dt * (on ? up[k] : -down[k]))); if (life[j] === 0 || life[j] === 1) wait[w] = 0 }
    if (life[i * 4 + 1] > life[i * 4]) life[i * 4 + 1] = life[i * 4]
  }
  if (U.life.value) U.life.value.needsUpdate = true
}
export const crowdU = { life: { value: null }, soft: { value: 0 }, stir: { value: 0 }, time: { value: 0 }, cheer: { value: 0 }, ball: { value: V(0, 0, 0) }, clap: { value: 0 }, wave: { value: 0 }, waveOn: { value: 0 } }
export function crowdMaterial(gl, night) {
  if (!lifeT) { lifeT = new THREE.DataTexture(life, KINDS, 1, THREE.RGBAFormat, THREE.FloatType); lifeT.magFilter = lifeT.minFilter = THREE.NearestFilter; lifeT.needsUpdate = true; crowdU.life.value = lifeT }
  const [mask, norm] = crowdAtlas(gl), m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, alphaToCoverage: true })
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uT: crowdU.time, uCheer: crowdU.cheer, uBall: crowdU.ball, uClap: crowdU.clap, uWave: crowdU.wave, uWaveOn: crowdU.waveOn, uLife: crowdU.life, tM: { value: mask }, tN: { value: norm }, uDim: { value: night ? .3 : 1 } })
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute vec3 cShirt,cSkin,cPants,cHair,cAlt; attribute vec4 info; uniform float uT,uCheer,uClap,uWave,uWaveOn; uniform sampler2D uLife; uniform vec3 uBall; varying float vFl;
varying vec2 vQ; varying vec4 vCell; varying float vMix,vPat,vH,vYaw; varying vec4 vBoth,vSat; varying vec3 vRt,vFw; varying vec3 cS,cK,cP,cH,cA;`)
      .replace('#include <beginnormal_vertex>', `
vec3 wp=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz; vec3 toC=cameraPosition-wp; toC.y=0.; toC=normalize(toC); vec3 rt=vec3(toC.z,0.,-toC.x);
float sd=info.y, flip=info.w; vec3 objectNormal=toC;`)
      .replace('#include <begin_vertex>', `
// Every spectator is always between two pictures of themselves, so nothing ever snaps.
vec4 me9=texture2D(uLife,vec2(sd,.5)); float ph=uT+sd*37., wave=pow(max(0.,cos(atan(wp.z,wp.x)-uWave)),26.)*uWaveOn*step(.12,fract(sd*23.)), rise=max(me9.x*me9.x*(3.-2.*me9.x),smoothstep(.12,.75,wave)); float clapIn=max(me9.z,step(.001,rise)*me9.z);
// heads follow the ball from side to side, each with their own reaction time
vec3 rgt=vec3(cos(info.x),0.,-sin(info.x)); float side=dot(uBall-wp,rgt)*flip; float look=smoothstep(-1.5,1.5,side-sin(sd*50.)*1.6);
// now and then somebody films, drinks, or turns to a neighbour for a word
vec2 base9=vec2(mod(info.z,${WIDE}.)*${YAWS}.,floor(info.z/${WIDE}.)*${POSES}.);
float per=7.+fract(sd*61.)*9., tm=uT/per+sd*17., slot=fract(sin(floor(tm)*12.98+sd*78.2)*4375.5), fr=fract(tm), busy=smoothstep(0.,.05,fr)*smoothstep(1.,.95,fr);
float p0=0., p1=1., k=look, clapRate=13.+fract(sd*7.)*6., beat=sin(uT*clapRate+sd*40.);
if(slot>.8){ p0=look>.5?1.:0.; p1=slot>.91?7.:6.; k=busy; } else if(slot>.62){ k=mix(look,fract(sd*31.)>.5?1.:0.,busy); }
float pat9=smoothstep(-.45,.45,beat); // hands together, hands apart
if(clapIn>.001){ if(clapIn<.6){ p0=k>.5?p1:p0; p1=2.; k=clapIn/.6; } else { p0=2.; p1=3.; k=pat9*smoothstep(.6,1.,clapIn); } }
vec4 sat=vec4(base9.y+p0,base9.y+p1,k,smoothstep(.02,.3,rise)); // the seated picture, kept while they get up: one melts into the other
float stand=step(.02,rise); if(stand>.5){ // up on their feet they clap first; the keener they are, the sooner the arms go up
 float arms=max(me9.y,smoothstep(.35,.9,wave)), swing9=smoothstep(-.8,.8,sin(uT*(4.5+fract(sd*5.)*3.5)+sd*9.));
 if(arms<.3){ p0=8.; p1=9.; k=pat9*(1.-arms/.3)*smoothstep(0.,.3,rise); } else if(arms<.65){ p0=8.; p1=4.; k=(arms-.3)/.35; } else { p0=4.; p1=5.; k=swing9*smoothstep(.65,1.,arms); } }
vec3 S=stand<.5?vec3(${SIT.join(',')}):vec3(${STAND.map(v => v.toFixed(2)).join(',')});
float a=atan(-toC.x,-toC.z)-info.x; a=mod(a+3.14159,6.28318)-3.14159; a*=flip; float yi=clamp(a/.5236+3.,0.,5.999), y0=floor(yi);
vec2 base=base9;
vMix=k; vYaw=smoothstep(.36,.64,yi-y0); vCell=vec4(base.x+y0,base.y+p0,base.x+y0,base.y+p1);
vFl=p1==6.&&k>.98&&stand<.5?step(.965,fract(sin(floor(uT*9.)*3.1+sd*913.)*437.5)):0.;
vQ=vec2(uv.x,uv.y); if(flip<0.) vQ.x=1.-vQ.x;
float live=1.+.8*me9.z, lean=(sin(uT*(.42+sd*.5)+sd*60.)*.034+sin(uT*(.19+fract(sd*13.)*.2)+sd*19.)*.04)*live, nod=sin(uT*(.6+fract(sd*29.)*.7)+sd*33.)*.03*live;
if(slot>.62&&slot<.8) lean+=(fract(sd*31.)>.5?.09:-.09)*busy*flip; // leaning in to talk
bool both=sat.w>.001&&sat.w<.999; vec3 F=both?vec3(1.36,2.16,-.1):S; vec2 at9=vec2((uv.x-.5)*F.x,F.z+uv.y*F.y); float hi=clamp((at9.y-S.z)/S.y,0.,1.);
float sway=lean*hi*hi+stand*sin(ph*2.6)*.07*hi*sat.w, bob=stand>.5?abs(sin(uT*(4.5+fract(sd*5.)*2.)+sd*11.))*.075*rise-(1.-rise)*.46:sin(ph*1.3)*.005+clapIn*beat*.006;
float seat=mix(.42,.05+nod*hi,smoothstep(.12,.42,uv.y)), up9=hi*.05; vBoth=vec4(at9.x*flip,at9.y,both?bob:0.,both?sat.w:stand>.5?2.:-1.); vSat=vec4(sat.xy,sat.z,base9.x+y0);
vec3 transformed=rt*(at9.x+sway)+vec3(0.,at9.y+(both?0.:bob),0.)+toC*(stand<.5?seat:mix(.05+.1*(1.-sat.w),up9,sat.w));
vRt=rt*flip; vFw=toC; vH=at9.y-(both?bob*sat.w:0.); vPat=fract(sd*17.3); cS=cShirt;cK=cSkin;cP=cPants;cH=cHair;cA=cAlt;`)
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_lambert_pars_fragment>', () => THREE.ShaderChunk.lights_lambert_pars_fragment.replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );', `{ float rawNL = dot( geometryNormal, directLight.direction ); vec3 soft9 = clamp( ( vec3( rawNL ) + vec3( .22, .08, .03 ) ) / vec3( 1.22, 1.08, 1.03 ), 0., 1. ); irradiance = mix( irradiance, soft9 * soft9 * ( 1.25 - .25 * soft9 ) * directLight.color, gSkin ); } // skin lets light creep round the edge of its shade, red the furthest
 reflectedLight.directDiffuse += irradiance * .86 * mix( .55, 1., gRound ) * BRDF_Lambert( material.diffuseColor );
 { float into = saturate( dot( - geometryViewDir, directLight.direction ) ); float edge9 = pow( 1. - gRound, 1.5 ), up9 = .45 + .55 * saturate( geometryNormal.y * 1.4 + .2 ); into *= into; reflectedLight.directDiffuse += directLight.color * uDim * into * edge9 * ( .5 + .9 * into * up9 ) * mix( mix( material.diffuseColor, vec3( 1., .93, .8 ), .4 ), vec3( 1., .55, .3 ), gSkin * .8 ); } // hair and shoulders edged with light when the sun is behind them`))
      .replace('#include <common>', `#include <common>
varying vec2 vQ; varying vec4 vCell; varying float vMix,vPat,vH,vYaw; varying vec4 vBoth,vSat; varying vec3 vRt,vFw; varying vec3 cS,cK,cP,cH,cA; uniform sampler2D tM,tN; uniform float uDim; vec4 nT; float gRound=1.,gSkin=0.; varying float vFl;
vec2 vQ9; vec4 cell(sampler2D t,vec2 c,vec2 dx,vec2 dy){ vec2 q=clamp(vQ9,.012,.988); return textureGrad(t,(c+q)/vec2(${COLS}.,${ROWS}.),dx,dy); }
void look9(vec4 cc,float mx,vec2 q,vec2 dx,vec2 dy,out vec4 m,out vec4 n){ m=n=vec4(0.); if(q.x<0.||q.x>1.||q.y<0.||q.y>1.) return; vQ9=q;
 float w=vYaw; vec2 s=vec2(w<.5?0.:1.,0.); m=mix(cell(tM,cc.xy+s,dx,dy),cell(tM,cc.zw+s,dx,dy),mx); n=mix(cell(tN,cc.xy+s,dx,dy),cell(tN,cc.zw+s,dx,dy),mx);
 if(w>.002&&w<.998){ s.x=1.-s.x; w=w<.5?w:1.-w; m=mix(m,mix(cell(tM,cc.xy+s,dx,dy),cell(tM,cc.zw+s,dx,dy),mx),w); n=mix(n,mix(cell(tN,cc.xy+s,dx,dy),cell(tN,cc.zw+s,dx,dy),mx),w); } } // between two angles, a true blend: no dots`)
      .replace('#include <color_fragment>', `
vec2 sc=vec2(${COLS}.,${ROWS}.); vec2 dx=dFdx(vQ)/sc*.72, dy=dFdy(vQ)/sc*.72; vec4 mk;
if(vBoth.w>=0.&&vBoth.w<=1.){ // getting up: the seated picture melts into the standing one
 vec3 A9=vec3(${SIT.map(v => v.toFixed(2)).join(',')}), B9=vec3(${STAND.map(v => v.toFixed(2)).join(',')}); vec4 m1,n1,m2,n2;
 look9(vec4(vSat.w,vSat.x,vSat.w,vSat.y),vSat.z,vec2(vBoth.x/A9.x+.5,(vBoth.y-A9.z)/A9.y),dx,dy,m1,n1); look9(vCell,vMix,vec2(vBoth.x/B9.x+.5,(vBoth.y-vBoth.z-B9.z)/B9.y),dx,dy,m2,n2); mk=mix(m1,m2,vBoth.w); nT=mix(n1,n2,vBoth.w); }
else look9(vCell,vMix,vQ,dx,dy,mk,nT);
float al=mk.a; if(al<.12) discard; mk/=al; nT/=al; 
float pat=nT.a;
vec3 sh=mix(cS,cA,pat); float ot=max(0.,1.-mk.r-mk.g-mk.b);
gSkin=clamp(mk.g*1.2-.1,0.,1.); vec3 col=(sh*mk.r+cK*mk.g+cP*mk.b+cH*ot)*nT.b*1.62; { vec2 r=nT.xy*2.-1.; gRound=smoothstep(.12,.8,sqrt(max(0.,1.-dot(r,r)))); } float lap=smoothstep(.3,1.05,vH); col*=mix(vec3(.3,.27,.27),vec3(1.),lap)*mix(.62,1.,gRound); col=mix(vec3(dot(col,vec3(.3,.59,.11))),col,1.18); diffuseColor=vec4(col*uDim,clamp((al-.12)/.7,0.,1.)); if(vFl>.5) totalEmissiveRadiance+=vec3(1.,1.02,1.1)*mix(21.,5.,uDim)*smoothstep(.07,.0,length((vQ-vec2(.5,.835))*vec2(1.,1.63)));`)
      .replace('#include <normal_fragment_begin>', `vec2 nq=nT.xy*2.-1.; vec3 wn=normalize(vRt*nq.x+vec3(0.,nq.y,0.)+vFw*sqrt(max(.03,1.-dot(nq,nq)))); vec3 normal=normalize((viewMatrix*vec4(wn,0.)).xyz); vec3 nonPerturbedNormal=normal;`)
      .replace('#include <aomap_fragment>', `{ vec3 id=reflectedLight.indirectDiffuse; id=mix(id,dot(id,vec3(.2126,.7152,.0722))*vec3(1.38,.93,.68),.35*gSkin); // skin in the shade stays warm
#if NUM_DIR_LIGHTS > 0
 id*=mix(.6,1.3,clamp(dot(normal,directionalLights[0].direction)*.62+.42,0.,1.));
#endif
 reflectedLight.indirectDiffuse=id; }`)
  }
  m.customProgramCacheKey = () => 'crowd9' + night
  return m
}

/** A few flags in the stands: they idle on the breeze and swing hard when the crowd is up. */
export function crowdFlags(spots, colours, rnd) {
  const n = spots.length, g = new THREE.PlaneGeometry(1.15, .72, 12, 4).translate(.575, 1.02, 0), pole = new THREE.PlaneGeometry(.028, 1.5).translate(0, .63, 0), c1 = new Float32Array(n * 3), c2 = new Float32Array(n * 3), info = new Float32Array(n * 2), C = new THREE.Color()
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), all = mergeGeometries([g, pole.clone()]), isPole = new Float32Array(all.attributes.position.count).fill(1); isPole.fill(0, 0, g.attributes.position.count); all.setAttribute('pole', new THREE.BufferAttribute(isPole, 1))
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uT: crowdU.time, uCheer: crowdU.soft, uStir: crowdU.stir })
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 c1,c2; attribute vec2 info; attribute float pole; uniform float uT,uCheer,uStir; varying vec3 vA,vB; varying vec2 vF; varying float vPole;')
      .replace('#include <beginnormal_vertex>', 'float u=position.x/1.15, w1=u*6.-uT*(6.+info.x*2.)+info.x*30.; float dz=.13*u*cos(w1)*6.*(1.-pole); vec3 objectNormal=normalize(vec3(-dz,.15*sin(w1*.6),1.));')
      .replace('#include <begin_vertex>', 'vec3 transformed=position; transformed.z+=(1.-pole)*u*(.13*sin(w1)+.05*sin(w1*2.1+position.y*4.)); transformed.y-=(1.-pole)*u*u*.12; float A=.16+.62*uCheer, q=sin(uT*(1.3+info.x*.8)+uStir*2.2+info.x*40.)*A+info.y; float cq=cos(q),sq=sin(q); transformed.xy=vec2(cq*transformed.x+sq*transformed.y,cq*transformed.y-sq*transformed.x); transformed.y+=1.05+.25*uCheer; vA=c1; vB=c2; vF=uv; vPole=pole;')
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vA,vB; varying vec2 vF; varying float vPole;').replace('#include <color_fragment>', 'diffuseColor.rgb=vPole>.5?vec3(.6,.58,.54):mix(vA,vB,step(.5,vF.y));')
  }
  m.customProgramCacheKey = () => 'flags'
  const im = new THREE.InstancedMesh(all, m, n), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), U = V(0, 1, 0), S = V(1, 1, 1)
  spots.forEach((q, i) => { im.setMatrixAt(i, M.compose(V(q.x, q.y, q.z), Q.setFromAxisAngle(U, q.yaw + (rnd() - .5) * .8), S)); C.set(colours[rnd() * colours.length | 0]).toArray(c1, i * 3); C.set(rnd() < .5 ? '#f4f2ea' : colours[rnd() * colours.length | 0]).toArray(c2, i * 3); info.set([rnd(), (rnd() - .5) * .5], i * 2) })
  all.setAttribute('c1', new THREE.InstancedBufferAttribute(c1, 3)); all.setAttribute('c2', new THREE.InstancedBufferAttribute(c2, 3)); all.setAttribute('info', new THREE.InstancedBufferAttribute(info, 2)); im.frustumCulled = false; return im
}
