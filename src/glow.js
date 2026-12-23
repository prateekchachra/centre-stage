// Low sun in the air: golden haze that is brightest when you look toward the sun, beams where light clears the rim of
// the stands, and the glare a lens picks up. The beams ask the stadium's own shadow map where the sun gets through.
import * as THREE from 'three'
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
const VERT = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }'
const COMMON = /* glsl */`varying vec2 v; uniform sampler2D tDepth; uniform mat4 inv; uniform vec3 eye,sun; uniform vec2 px;
vec3 spot(vec2 u,float z){ vec4 p=inv*vec4(vec3(u,z)*2.-1.,1.); return p.xyz/p.w; }`
export class Glow extends Pass {
  constructor() {
    super(); this.half = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false })
    const u = this.u = { tDepth: { value: null }, tScene: { value: null }, tAir: { value: null }, tSun: { value: null }, toSun: { value: new THREE.Matrix4() }, inv: { value: new THREE.Matrix4() }, eye: { value: new THREE.Vector3() }, sun: { value: new THREE.Vector3(0, 1, 0) }, light: { value: new THREE.Color() }, air: { value: 0 }, glare: { value: 0 }, seen: { value: 1 }, t: { value: 0 }, px: { value: new THREE.Vector2() }, sunAt: { value: new THREE.Vector3() }, aspect: { value: 1 } }
    this.march = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, vertexShader: VERT, fragmentShader: `${COMMON} uniform sampler2DShadow tSun; uniform mat4 toSun; uniform float air,t;
float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y); }
void main(){ vec3 P=spot(v,texture2D(tDepth,v).r), d=P-eye; float far=length(d); d/=far; far=min(far,95.);
 float j=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))), s=0.; const int N=20;
 for(int i=0;i<N;i++){ float k=(float(i)+j)/float(N), D=far*k*k; vec3 p=eye+d*D; vec4 q=toSun*vec4(p,1.); // steps are short near the eye and longer further off
  float lit=1.; if(all(greaterThan(q.xy,vec2(.003)))&&all(lessThan(q.xy,vec2(.997)))&&q.z<1.) lit=texture(tSun,vec3(q.xy,q.z-.0012));
  float beam=vn(q.xy*vec2(26.,17.)+t*.02)*.65+vn(q.xy*61.-t*.03)*.35; // uneven air: the same all the way along a ray of sun, so it reads as beams
  s+=lit*(.35+1.3*smoothstep(.25,.8,beam))*exp(-max(p.y,0.)*.035)*2.*k*far/float(N); }
 float c=dot(d,sun), g=.62, hg=(1.-g*g)/pow(1.+g*g-2.*g*c,1.5);
 gl_FragColor=vec4(s*air*(.12+.3*hg),far,0.,1.); }` }))
    this.mix = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, vertexShader: `varying vec2 v; varying float open; uniform sampler2DShadow tSun; uniform mat4 toSun; uniform vec3 eye;
void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); vec4 q=toSun*vec4(eye,1.); open=0.; for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++) open+=texture(tSun,vec3(q.xy+vec2(x,y)*.012,q.z-.0015)); open/=25.; } // can the lens itself see the sun?`, fragmentShader: `${COMMON} varying float open; uniform sampler2D tScene,tAir; uniform vec3 light,sunAt; uniform float glare,seen,aspect;
void main(){ vec4 c=texture2D(tScene,v); vec3 P=spot(v,texture2D(tDepth,v).r), d=P-eye; float far=min(length(d),95.); d=normalize(d); float s=0.,w=0.;
 for(int y=-2;y<2;y++) for(int x=-2;x<2;x++){ vec2 a=texture2D(tAir,v+(vec2(x,y)+.5)*px).rg; float k=1./(.02+abs(a.y-far)/far); s+=a.x*k; w+=k; } s/=w; // smooths the grain without letting haze bleed over the players' outlines
 vec3 gold=light*vec3(1.,.97,.9); c.rgb=c.rgb*exp(-s*.55)+gold*s;
 float a=acos(clamp(dot(d,sun),-1.,1.)); vec3 pale=mix(light,vec3(dot(light,vec3(.3,.6,.1))),.45);
 float g=glare*seen*(.12+.88*open); c.rgb+=pale*g*(.05*exp(-a*2.2)+.1*exp(-a*6.)+.012/(.004+a*a));
 if(sunAt.z>0.){ vec2 q=(v-sunAt.xy)*vec2(aspect,1.); float l=length(q), n=atan(q.y,q.x), ray=pow(abs(cos(n*4.+.5)),180.)*.6+pow(abs(cos(n*3.-.4)),260.)*.4; c.rgb+=pale*g*sunAt.z*(ray*exp(-l*7.)*.5+.004/(.0006+l*l)*.25); }
 gl_FragColor=c; }` }))
    this.S = new THREE.Vector3()
  }
  setSize(w, h) { const a = Math.max(2, w >> 1), b = Math.max(2, h >> 1); this.half.setSize(a, b); this.u.px.value.set(1 / a, 1 / b); this.u.aspect.value = w / h }
  /** Before each picture: where the eye and the sun are. `clear`: 0 behind a cloud or the stands, 1 in full sun. */
  aim(cam, light, dir, t, clear) {
    const u = this.u; u.tSun.value = light.shadow.map?.depthTexture || null; u.toSun.value.copy(light.shadow.matrix); u.inv.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); u.eye.value.setFromMatrixPosition(cam.matrixWorld); u.sun.value.copy(dir); u.light.value.copy(light.color).multiplyScalar(light.intensity); u.t.value = t; u.seen.value = clear
    const p = this.S.copy(dir).multiplyScalar(300).add(u.eye.value).project(cam), ahead = dir.dot(cam.getWorldDirection(new THREE.Vector3())) > 0, off = Math.max(Math.abs(p.x), Math.abs(p.y)); u.sunAt.value.set(p.x / 2 + .5, p.y / 2 + .5, ahead ? THREE.MathUtils.smoothstep(1.3 - off, 0, .3) : 0)
  }
  render(gl, write, read) {
    const u = this.u; u.tDepth.value = read.depthTexture; u.tScene.value = read.texture; u.tAir.value = this.half.texture
    gl.setRenderTarget(this.half); this.march.render(gl); gl.setRenderTarget(this.renderToScreen ? null : write); this.mix.render(gl)
  }
}
/** Light that skims a surface toward you: rough ground, fuzz on cloth and fine hair all light up when the sun is ahead. */
export const skim = (chunk, k, tint = 'vec3(1.)') => chunk.replace('vec3 irradiance = dotNL * directLight.color;', `vec3 irradiance = dotNL * directLight.color; { float into = saturate( dot( - geometryViewDir, directLight.direction ) ), edge = 1. - saturate( dot( geometryNormal, geometryViewDir ) ); reflectedLight.directSpecular += directLight.color * smoothstep( 0., .3, dotNL ) * into * into * edge * edge * ${k} * ${tint}; }`)
