// The ball: two pieces of brushed felt around one winding rubber seam, a little fuzz standing off it, a printed mark, and the dirt of whichever court it is on.
import * as THREE from 'three'
import { R } from './physics.js'
import { surf } from './surface.js'
/** The seam of a real ball: one closed line that folds the felt into two equal dog-bones. */
export const seamAt = t => { const a = .75, b = .25, p = [a * Math.cos(t) + b * Math.cos(3 * t), a * Math.sin(t) - b * Math.sin(3 * t), 2 * Math.sqrt(a * b) * Math.sin(2 * t)], l = Math.hypot(...p); return p.map(v => v / l) }
/** Distance to the seam over the whole ball, and the printed mark, looked up by direction. */
function chart(W = 512, H = 256) {
  const pts = Array.from({ length: 200 }, (_, i) => seamAt(i / 200 * Math.PI * 2)), d = new Uint8Array(W * H * 4), c = document.createElement('canvas'); c.width = 256; c.height = 96
  const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = 'italic 800 42px Avenir Next, Arial, sans-serif'; g.fillText('Centre Stage', 128, 44, 244); g.font = '800 40px Avenir Next, Arial, sans-serif'; g.fillText('1', 128, 86); const ink = g.getImageData(0, 0, 256, 96).data
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const th = (y + .5) / H * Math.PI, ph = ((x + .5) / W - .5) * Math.PI * 2, X = Math.sin(th) * Math.cos(ph), Y = Math.cos(th), Z = Math.sin(th) * Math.sin(ph); let best = -1; for (const p of pts) { const q = p[0] * X + p[1] * Y + p[2] * Z; if (q > best) best = q }
    const o = (y * W + x) * 4; d[o] = Math.min(255, Math.acos(Math.min(1, best)) / .5 * 255)
    const u = (X - Y) * .7071, v = (X + Y) * .7071, px = Math.round(128 + u / .74 * 128), py = Math.round(48 - v / .28 * 48); d[o + 1] = Z > 0 && px >= 0 && px < 256 && py >= 0 && py < 96 ? ink[(py * 256 + px) * 4 + 3] : 0; d[o + 3] = 255
  }
  const t = new THREE.DataTexture(d, W, H); t.magFilter = t.minFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true; return t
}
const HEAD = `varying vec3 vO; uniform sampler2D fN, sm; uniform vec3 axis, soil; uniform float blur, dirt, far;
vec3 fS; float fA, rub;
float bh(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); }
float bn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(bh(i),bh(i+vec3(1,0,0)),f.x),mix(bh(i+vec3(0,1,0)),bh(i+vec3(1,1,0)),f.x),f.y),mix(mix(bh(i+vec3(0,0,1)),bh(i+vec3(1,0,1)),f.x),mix(bh(i+vec3(0,1,1)),bh(i+vec3(1,1,1)),f.x),f.y),f.z); }
vec2 look(vec3 n){ return texture2D(sm,vec2(atan(n.z,n.x)/6.28318+.5,acos(clamp(n.y,-1.,1.))/3.14159)).rg; }
vec3 turn(vec3 v,float a){ return v*cos(a)+cross(axis,v)*sin(a)+axis*dot(axis,v)*(1.-cos(a)); }
// seam, groove beside it, print: smeared along the spin when it turns fast
vec3 skin3(vec3 n){ vec3 s=vec3(0.); if(blur<.02){ vec2 q=look(n); return vec3(smoothstep(.115,.085,q.x),smoothstep(.22,.1,q.x),q.y); } for(int i=0;i<9;i++){ vec2 q=look(turn(n,blur*(float(i)/8.-.5))); s+=vec3(smoothstep(.115,.085,q.x),smoothstep(.22,.1,q.x),q.y); } return s/9.; }`
export function makeBall() {
  const U = { fN: surf('felt_n'), sm: { value: chart() }, axis: { value: new THREE.Vector3(0, 1, 0) }, blur: { value: 0 }, soil: { value: new THREE.Color('#8a8a80') }, dirt: { value: .1 }, far: { value: 0 } }
  const felt = shell => sh => {
    Object.assign(sh.uniforms, U)
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vO; ${shell ? 'attribute float lay; varying float vL;' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvO=position; ${shell ? `vL=lay; transformed+=normalize(position)*lay*${(R * .055).toFixed(5)};` : ''}`)
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}\n${shell ? 'varying float vL;' : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{ vec3 n=normalize(vO), s=skin3(n); rub=s.x;
${shell ? `vec3 q=n*46.+vec3(bn(n*17.),bn(n*17.+9.),bn(n*17.+21.))*vL*1.6; float h=bn(q)*.65+bn(q*2.1)*.35; if(h<.42+vL*.3||s.y>.45) discard; diffuseColor.rgb=mix(vec3(.60,.74,.075),vec3(.80,.90,.26),vL*.8+bh(floor(q))*.2); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.06,.07,.07),s.z*.8);`
    : `vec3 w=pow(abs(n),vec3(4.)); w/=w.x+w.y+w.z; vec3 a=texture2D(fN,vO.xy/.02).xyz,b=texture2D(fN,vO.zy/.02).xyz,c=texture2D(fN,vO.xz/.02).xyz; float still=1.-smoothstep(.1,1.,blur);
fS=(w.z*vec3(a.xy*2.-1.,0.)+w.x*vec3(0.,b.y*2.-1.,b.x*2.-1.)+w.y*vec3(c.x*2.-1.,0.,c.y*2.-1.))*(1.-s.x)*still; fA=mix(.5,w.z*a.z+w.x*b.z+w.y*c.z,still);
float tuft=bn(n*9.)*.6+bn(n*23.)*.4; vec3 col=mix(vec3(.52,.66,.055),vec3(.70,.82,.12),tuft)*(.5+1.05*fA);
col*=1.-.45*s.y*(1.-s.x); col=mix(col,vec3(.05,.06,.07),s.z*.85*(.6+.4*tuft)); col=mix(col,vec3(.74,.76,.68),s.x); diffuseColor.rgb=col;`}
float soak=smoothstep(.45,.8,bn(n*3.1+4.)*.6+bn(n*8.)*.4); diffuseColor.rgb=mix(diffuseColor.rgb,soil*(.6+.5*bn(n*30.)),dirt*(.25+.75*soak)); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.55,rub);')
      // light catches in the fuzz: the edge glows a little, most of all with the sun behind it
      .replace('#include <opaque_fragment>', '{ float e=pow(1.-saturate(dot(normal,normalize(vViewPosition))),2.5); outgoingLight+=(reflectedLight.indirectDiffuse*.9+reflectedLight.directDiffuse*.35)*e*(1.-rub); outgoingLight+=diffuseColor.rgb*(.07+.75*far); }\n#include <opaque_fragment>')
    if (!shell) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', '{ vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition), r1=cross(sy,normal), r2=cross(normal,sx); float dt=dot(sx,r1); vec2 dh=-vec2(dot(dFdx(vO),fS),dot(dFdy(vO),fS)); normal=normalize(abs(dt)*normal-sign(dt)*(dh.x*r1+dh.y*r2)); }')
  }
  const mat = shell => Object.assign(new THREE.MeshStandardMaterial({ roughness: .96 }), { onBeforeCompile: felt(shell), customProgramCacheKey: () => 'ball' + shell })
  const ball = new THREE.Mesh(new THREE.SphereGeometry(R, 48, 32), mat(false)), N = 9, g = new THREE.InstancedBufferGeometry().copy(new THREE.SphereGeometry(R, 40, 26)); g.instanceCount = N; g.setAttribute('lay', new THREE.InstancedBufferAttribute(Float32Array.from({ length: N }, (_, i) => (i + 1) / N), 1))
  const fuzz = new THREE.Mesh(g, mat(true)); fuzz.frustumCulled = false; ball.add(fuzz); ball.castShadow = true
  const v = new THREE.Vector3(), q = new THREE.Quaternion(), COURT = [['#5b6a78', .13], ['#b4542c', .34], ['#6d7a35', .17]]
  /** grow: far away the ball is drawn a little larger and brighter than life, as it looks on television, so it can be followed against the crowd.
   *  px: how many pixels across the ball is drawn. */
  ball.turn = (wx, wy, wz, dt, px, grow = 1) => {
    const w = Math.hypot(wx, wy, wz); if (w > 1) { v.set(wx / w, wy / w, wz / w); if (dt > 0) ball.quaternion.premultiply(q.setFromAxisAngle(v, w * dt)); U.axis.value.copy(v).applyQuaternion(q.copy(ball.quaternion).invert()) }
    U.blur.value = Math.min(2.6, Math.max(0, w - 12) * Math.min(dt, 1 / 60) * .8); fuzz.visible = px > 14; U.far.value = grow > 1 ? Math.min(1, (grow - 1) * 1.6) : 0; ball.scale.setScalar(grow)
  }
  ball.court = kind => { const [c, d] = COURT[kind] || COURT[0]; U.soil.value.set(c); U.dirt.value = d }
  return ball
}
