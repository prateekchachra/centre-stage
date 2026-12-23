// How loose clothing moves. Each hem is a ring of twelve small weights on springs, pushed by the wind, by the air the
// player runs through and by their own starts, stops and turns. The shirt and shorts bend to follow in the vertex shader.
import * as THREE from 'three'
const N = 12, TAU = Math.PI * 2, { sin, cos, max, min, exp, hypot } = Math
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
/** Wind over the court: slow gusts that wander in strength and direction, m/s. */
export const wind = { base: 1.6, dir: .7, x: 0, z: 0, gust: 0, step(t) {
  const g = max(0, .55 + .45 * sin(t * .31) + .35 * sin(t * .83 + 1.7) + .22 * sin(t * 2.1 + .4)), a = this.dir + .35 * sin(t * .17) + .15 * sin(t * .9)
  this.gust = g; this.x = sin(a) * this.base * g; this.z = cos(a) * this.base * g; return this } }
// how far each hem hangs free, how quickly it answers, and how far out it can go
const HEMS = [{ bone: 'pelvis', len: .30, w: 12, z: .3, out: .045, give: .7 }, { bone: 'thR', len: .22, w: 15, z: .32, out: .026, give: .5 }, { bone: 'thL', len: .22, w: 15, z: .32, out: .026, give: .5 }]
export class Cloth {
  constructor() {
    this.r = Array.from({ length: 3 }, () => ({ x: new Float32Array(N), v: new Float32Array(N), p: null, vel: V(), acc: V(), sw: V(), sv: V() }))
    this.u = { uRing: { value: new Float32Array(N * 3) }, uSway: { value: [V(), V(), V()] }, uAir: { value: V() }, uClock: { value: 0 }, uTail: { value: V() }, uHemC: { value: [V(), V(), V()] } }
    this.tail = { x: V(), v: V() }; this.t = Math.random() * 50; this.air = V()
  }
  reset() { for (const r of this.r) { r.p = null; r.x.fill(0); r.v.fill(0); r.sw.set(0, 0, 0); r.sv.set(0, 0, 0) } this.tail.x.set(0, 0, 0); this.tail.v.set(0, 0, 0) }
  /** at(bone): where it is in the world; to(bone, v): turns a world direction into the way that bone faces, the frame the clothes were cut in. */
  step(dt, at, to, w = wind) {
    if (!(dt > 0)) return; this.t += dt; this.u.uClock.value = this.t; const sub = dt > .02 ? 2 : 1, h = dt / sub
    for (let k = 0; k < 3; k++) {
      const H = HEMS[k], r = this.r[k], p = at(H.bone); if (!r.p || r.p.distanceTo(p) > 1.2) { r.p = p.clone(); r.vel.set(0, 0, 0); continue }
      const vel = p.clone().sub(r.p).divideScalar(dt); r.p.copy(p); const was = r.vel.clone(); r.vel.lerp(vel, 1 - exp(-dt * 30)); const acc = r.vel.clone().sub(was).divideScalar(dt).clampLength(0, 45)
      const air = to(H.bone, V(w.x, 0, w.z).sub(r.vel)), a = to(H.bone, acc), g = to(H.bone, V(0, -9.8, 0)), q = air.length(), f = V(g.x, 0, g.z).multiplyScalar(k ? .035 : .02).add( V(a.x, 0, a.z).multiplyScalar(-.055)).add(V(air.x, 0, air.z).multiplyScalar(.045 * q ** .6)) // m/s² and m/s, both as a push on the hem
      if (k === 0) this.air.lerp(air, 1 - exp(-dt * 10))
      for (let s = 0; s < sub; s++) {
        r.sv.addScaledVector(f.clone().multiplyScalar(H.give).addScaledVector(r.sw, -H.w * H.w / 10).multiplyScalar(10), h).multiplyScalar(exp(-2 * H.z * H.w * h)); r.sw.addScaledVector(r.sv, h).clampLength(0, H.out)
        const x0 = r.x.slice(); for (let i = 0; i < N; i++) {
          const c = cos(i / N * TAU), z = sin(i / N * TAU), up = 1 - min(1, max(0, (vel.y + 1.4) / 2.8)), flick = sin(this.t * (9 + q * 1.3) + i * 2.1) * sin(this.t * 5.3 + i * 1.3 + k) * min(1, q / 6)
          const push = (f.x * c + f.z * z) * 9 + flick * 2.6 + (vel.y < -.2 ? min(2.5, -vel.y) * .9 : 0) - acc.y * .02 + (up - .5) * .1, side = (x0[(i + 1) % N] + x0[(i + N - 1) % N] - 2 * x0[i]) * 260
          r.v[i] = (r.v[i] + (push - H.w * H.w * x0[i] + side) * h) * exp(-2 * H.z * H.w * h); r.x[i] = x0[i] + r.v[i] * h
          if (r.x[i] < -.006) { r.x[i] = -.006; r.v[i] = max(0, r.v[i]) } if (r.x[i] > H.out) { r.x[i] = H.out; r.v[i] = min(0, r.v[i]) } // it presses against the leg but never through it
        }
      }
      this.u.uRing.value.set(r.x, k * N); this.u.uSway.value[k].copy(r.sw)
    }
    // a ponytail or long hair swings later and further
    const T = this.tail, F = V().copy(this.r[0].sw).multiplyScalar(2.2).add(V(this.air.x, 0, this.air.z).multiplyScalar(.006)); T.v.addScaledVector(F.sub(T.x), 70 * dt).multiplyScalar(exp(-5 * dt)); T.x.addScaledVector(T.v, dt).clampLength(0, .12); this.u.uTail.value.copy(T.x)
    this.u.uAir.value.copy(this.air)
  }
}
/** Vertex shader part. Works in the pose the clothes were cut in, before the skeleton bends them. */
export const FLOW = /* glsl */`
uniform float uRing[36]; uniform vec3 uSway[3], uAir, uTail; uniform float uClock,uHairY;
float ringAt(int k,float a){ a=fract(a/6.2831853+1.)*12.; int i=int(a); float f=fract(a); f=f*f*(3.-2.*f); return mix(uRing[k*12+i%12],uRing[k*12+(i+1)%12],f); }
float ripple(vec2 p,float q){ float t=uClock*(5.+q*1.5); return sin(p.x*3.+p.y*34.-t)*.5+sin(p.x*8.+p.y*19.-t*1.63+1.3)*.32+sin(p.x*13.-p.y*41.-t*2.2)*.18; }
vec3 flowOf(vec3 p){
#if FLOWS==0
 float q=min(length(uAir),9.), sl=smoothstep(.2,.27,abs(p.x))*step(1.1,p.y), w=(1.-sl)*smoothstep(1.26,.88,p.y); w*=w*.4+.6; float a=atan(p.z,p.x); vec3 o=vec3(cos(a),0.,sin(a));
 vec3 d=o*ringAt(0,a)+uSway[0]*.8; float in1=dot(d,o); if(in1<-.005) d-=o*(in1+.005); d.y+=length(d.xz)*.22;
 float lee=.35+.65*smoothstep(-.4,.9,dot(normalize(uAir.xz+1e-4),o.xz)); d=d*w+o*max(-.003,ripple(vec2(a,p.y),q)*.0021*q*lee)*w;
 float ca=atan(p.z,p.y-1.36), hs=sl*smoothstep(.22,.33,abs(p.x)); vec3 so=vec3(sign(p.x)*.3,cos(ca)*.2-.5,sin(ca)); return d+hs*(uSway[0]*.28+so*(.004+.0013*q*ripple(vec2(ca*2.,p.x),q))*step(p.y,1.42));
#elif FLOWS==1
 int k=p.x>0.?1:2; float s=p.x>0.?1.:-1., q=min(length(uAir),9.), w=smoothstep(.86,.62,p.y)*smoothstep(.0,.03,abs(p.x)); w*=w*.35+.65; vec2 c=vec2(p.x-s*.125,p.z); float a=atan(c.y,c.x); vec3 o=vec3(cos(a),0.,sin(a));
 vec3 d=o*ringAt(k,a)+uSway[k]*.85; float in1=dot(d,o); if(in1<-.004) d-=o*(in1+.004); d*=1.-.5*smoothstep(.3,.9,-s*o.x); d.y+=length(d.xz)*.3;
 float lee=.35+.65*smoothstep(-.4,.9,dot(normalize(uAir.xz+1e-4),o.xz)); return d*w+o*max(-.002,ripple(vec2(a+s,p.y),q)*.002*q*lee)*w-normal*.011*smoothstep(.862,.9,p.y); // the waistband stays tucked under the shirt
#elif FLOWS==4
 float q=min(length(uAir),9.), a=atan(p.z,p.x), w=smoothstep(1.04,1.12,p.y)*smoothstep(1.34,1.2,p.y); return normalize(vec3(p.x,0.,p.z)+1e-5)*max(-.001,ripple(vec2(a,p.y),q)*.0013*q)*w; // tucked in, so only the loose part over the ribs stirs
#elif FLOWS==3
 float q=min(length(uAir),9.), w=smoothstep(.965,.70,p.y); w*=w*.3+.7; float a=atan(p.z,p.x); vec3 o=vec3(cos(a),0.,sin(a)); vec3 d=o*ringAt(0,a)*1.15+uSway[0]*.95; float in1=dot(d,o); if(in1<-.012) d-=o*(in1+.012); d.y+=length(d.xz)*.4;
 float lee=.35+.65*smoothstep(-.4,.9,dot(normalize(uAir.xz+1e-4),o.xz)); return d*w+o*max(-.003,ripple(vec2(a*1.6,p.y),q)*.0026*q*lee)*w; // a skirt swings from the waist as one piece
#else
 float w=smoothstep(uHairY,uHairY-.24,p.y); w*=w; vec3 d=uTail; if(p.z>0.) d.z=max(d.z,-.01); return d*w+vec3(0.,1.,0.)*length(uTail)*.25*w+vec3(sin(uClock*7.+p.y*40.),0.,cos(uClock*6.1+p.y*33.))*.0011*min(length(uAir),6.)*w;
#endif
}`
export const FLOWS = { shirt: 0, shorts: 1, hair: 2, skirt: 3, tank: 4 }
/** Adds the movement to a material, or to the depth material its shadow is drawn with. */
export function flowing(sh, kind, u) {
  Object.assign(sh.uniforms, u)
  sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n#define FLOWS ${FLOWS[kind]}\n${FLOW}`)
    .replace('#include <beginnormal_vertex>', kind === 'hair' ? '$&' : `#include <beginnormal_vertex>
{ vec3 n=objectNormal, t1=normalize(cross(n,abs(n.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.))), t2=cross(n,t1); vec3 o=position+flowOf(position); vec3 fn=cross(position+t1*.008+flowOf(position+t1*.008)-o,position+t2*.008+flowOf(position+t2*.008)-o); float fl=dot(fn,fn); objectNormal=fl>1e-12?fn*inversesqrt(fl):n; }`)
    .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed+=flowOf(position);')
}
