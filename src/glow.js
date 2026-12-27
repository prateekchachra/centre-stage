// Low sun in the air: golden haze that is brightest when you look toward the sun, beams where light clears the rim of
// the stands, and the glare a lens picks up. The beams ask the stadium's own shadow map where the sun gets through.
import * as THREE from 'three'
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
const VERT = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }'
const COMMON = /* glsl */`varying vec2 v; uniform sampler2D tDepth; uniform mat4 inv; uniform vec3 eye,sun; uniform vec2 px;
vec3 spot(vec2 u,float z){ vec4 p=inv*vec4(vec3(u,z)*2.-1.,1.); return p.xyz/p.w; }`
// smooths the grain without letting haze or shade bleed over the players' outlines; what the sun itself lights up is shaded less
const GATHER = /* glsl */`float s=0.,w=0.,o=0.; for(int y=-2;y<2;y++) for(int x=-2;x<2;x++){ vec3 a=texture2D(tAir,v+(vec2(x,y)+.5)*px).rgb; float k=1./(.02+abs(a.y-far)/far); s+=a.x*k; o+=a.z*k; w+=k; } s/=w; o/=w;
 c.rgb*=mix(vec3(1.),pow(vec3(o),vec3(.9,1.,1.04)),dim*mix(1.,.5,smoothstep(.5,2.4,dot(c.rgb,vec3(.3,.6,.1)))));`
const CORNER = /* glsl */`
// How much of the open sky the things around a point keep from it: under a bench, where a wall meets the court, between two rows of seats.
uniform vec2 lens; float noise(vec2 p){ return fract(52.9829189*fract(dot(floor(p),vec2(.06711056,.00583715)))); }
float corner(vec3 P,float far){ if(far>90.) return 1.; vec3 a=spot(v+vec2(px.x,0.),texture2D(tDepth,v+vec2(px.x,0.)).r)-P, b=P-spot(v-vec2(px.x,0.),texture2D(tDepth,v-vec2(px.x,0.)).r), c=spot(v+vec2(0.,px.y),texture2D(tDepth,v+vec2(0.,px.y)).r)-P, e=P-spot(v-vec2(0.,px.y),texture2D(tDepth,v-vec2(0.,px.y)).r);
 vec3 n=normalize(cross(dot(a,a)<dot(b,b)?a:b,dot(c,c)<dot(e,e)?c:e)); float R=clamp(.28+.028*far,.3,1.3), s=0., turn=noise(gl_FragCoord.xy)*6.2832, slack=.008+.0016*far; vec2 r=min(lens*R/far,vec2(.16)); const int N=14;
 for(int i=0;i<N;i++){ float k=(float(i)+.5)/float(N), A=turn+float(i)*2.39996; vec2 u=v+vec2(cos(A),sin(A))*r*(.06+.94*k); if(u.x<0.||u.y<0.||u.x>1.||u.y>1.) continue; vec3 q=spot(u,texture2D(tDepth,u).r)-P; float l2=dot(q,q); s+=max(0.,dot(q,n)-slack)/(l2+.004)*max(0.,1.-l2/(R*R))*sqrt(l2); }
 return clamp(1.-s*4./float(N),0.,1.); }
`
export const LAMPS = 10
export class Glow extends Pass {
  constructor() {
    super(); this.half = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false })
    const u = this.u = { tDepth: { value: null }, tScene: { value: null }, tAir: { value: null }, tSun: { value: null }, toSun: { value: new THREE.Matrix4() }, inv: { value: new THREE.Matrix4() }, eye: { value: new THREE.Vector3() }, sun: { value: new THREE.Vector3(0, 1, 0) }, light: { value: new THREE.Color() }, air: { value: 0 }, glare: { value: 0 }, seen: { value: 1 }, t: { value: 0 }, px: { value: new THREE.Vector2() }, sunAt: { value: new THREE.Vector3() }, lens: { value: new THREE.Vector2() }, dim: { value: 1 }, lamps: { value: Array.from({ length: LAMPS }, () => new THREE.Vector3(0, 30, 0)) }, aspect: { value: 1 }, inView: { value: 0 } }
    this.march = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, vertexShader: VERT, fragmentShader: `${COMMON} ${CORNER} uniform sampler2DShadow tSun; uniform mat4 toSun; uniform float air,t;
float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y); }
void main(){ vec3 P=spot(v,texture2D(tDepth,v).r), d=P-eye; float far=length(d), open9=corner(P,far); d/=far; far=min(far,95.);
 float j=noise(gl_FragCoord.xy), s=0.; const int N=20;
 for(int i=0;i<N;i++){ float k=(float(i)+j)/float(N), D=far*k*k; vec3 p=eye+d*D; vec4 q=toSun*vec4(p,1.); // steps are short near the eye and longer further off
  float lit=1.; if(all(greaterThan(q.xy,vec2(.003)))&&all(lessThan(q.xy,vec2(.997)))&&q.z<1.) lit=texture(tSun,vec3(q.xy,q.z-.0012));
  float beam=vn(q.xy*vec2(26.,17.)+t*.02)*.65+vn(q.xy*61.-t*.03)*.35; // uneven air: the same all the way along a ray of sun, so it reads as beams
  s+=lit*(.35+1.3*smoothstep(.25,.8,beam))*exp(-max(p.y,0.)*.035)*2.*k*far/float(N); }
 float c=dot(d,sun), g=.62, hg=(1.-g*g)/pow(1.+g*g-2.*g*c,1.5); hg/=1.+hg*.3; // looking straight into the sun must not white out the people in front of it
 gl_FragColor=vec4(s*air*(.12+.3*hg),far,open9,1.); }` }))
    // at night the light hangs in the damp air round every bank of lamps: how much of it lies between the eye and each point has an exact answer, no steps needed
    this.dusk = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, vertexShader: VERT, fragmentShader: `${COMMON} ${CORNER} uniform vec3 lamps[${LAMPS}]; uniform float air;
void main(){ vec3 P=spot(v,texture2D(tDepth,v).r), d=P-eye; float far=length(d), open9=corner(P,far), s=0.; d/=far; far=min(far,95.);
 for(int i=0;i<${LAMPS};i++){ vec3 q=lamps[i]-eye; float t=dot(q,d), h=sqrt(max(dot(q,q)-t*t,.0)+2.5); s+=(atan((far-t)/h)+atan(t/h))/h; }
 gl_FragColor=vec4(s*air,far,open9,1.); }` }))
    this.still = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, vertexShader: VERT, fragmentShader: `${COMMON} uniform sampler2D tScene,tAir; uniform vec3 light; uniform float dim;
void main(){ vec4 c=texture2D(tScene,v); float ok=c.r+c.g+c.b; if(!(ok>0.&&ok<4000.)) c=max(texture2D(tScene,v+px*vec2(1.,0.)),0.);
 vec3 P=spot(v,texture2D(tDepth,v).r); float far=min(length(P-eye),95.); ${GATHER}
 c.rgb=c.rgb*exp(-s*.4)+light*s; gl_FragColor=c; }` }))
    this.mix = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, vertexShader: `varying vec2 v; varying float open; uniform sampler2DShadow tSun; uniform mat4 toSun; uniform vec3 eye;
void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); vec4 q=toSun*vec4(eye,1.); open=0.; for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++) open+=texture(tSun,vec3(q.xy+vec2(x,y)*.012,q.z-.0015)); open/=25.; } // can the lens itself see the sun?`, fragmentShader: `${COMMON} varying float open; float disc(vec2 q,float r,float soft){ return smoothstep(r,r*(1.-soft),length(q)); } uniform sampler2D tScene,tAir; uniform vec3 light,sunAt; uniform float dim,glare,seen,aspect,inView;
void main(){ vec4 c=texture2D(tScene,v); float ok=c.r+c.g+c.b; if(!(ok>0.&&ok<4000.)) c=max(texture2D(tScene,v+px*vec2(1.,0.)),0.); // one impossible pixel takes its neighbour's colour
 vec3 P=spot(v,texture2D(tDepth,v).r), d=P-eye; float far=min(length(d),95.); d=normalize(d); ${GATHER}
 vec3 gold=light*vec3(1.,.97,.9); c.rgb=c.rgb*exp(-s*.55)+gold*s; vec3 clean=c.rgb; // the picture before the lens adds its glare
 float a=acos(clamp(dot(d,sun),-1.,1.)); vec3 pale=mix(light,vec3(dot(light,vec3(.3,.6,.1))),.45);
 float g=glare*seen*(.12+.88*open); c.rgb+=pale*g*(.05*exp(-a*2.2)+.1*exp(-a*6.)+.012/(.004+a*a));
 if(sunAt.z>0.){ // what a phone camera makes of it: a burst of needles, a smear of light, and small coloured reflections thrown across the picture
  vec2 A=vec2(aspect,1.), q=(v-sunAt.xy)*A; float l=length(q), n=atan(q.y,q.x), L=g*sunAt.z, V=L*(.22+.78*inView);
  float ray=pow(abs(cos(n*3.+.35)),420.)+.6*pow(abs(cos(n*4.-.5)),300.)+.35*pow(abs(cos(n*7.+1.1)),160.); c.rgb+=pale*V*ray*(exp(-l*3.6)*1.5+exp(-l*13.)*3.);
  c.rgb+=pale*V*(.0035/(.0005+l*l)*.42+.2*exp(-l*6.5)); c.rgb+=mix(pale,light,.5)*L*.055*exp(-l*1.8);
  vec3 bow=clamp(vec3(1.-abs(l-.47)*26.,1.-abs(l-.445)*26.,1.-abs(l-.42)*26.),0.,1.); c.rgb+=bow*V*.035*dot(light,vec3(.33)); // the faint ring
  vec2 m=(vec2(.5)-sunAt.xy)*A, o=(v-.5)*A; float B=dot(light,vec3(.33))*V;
  c.rgb+=B*(vec3(.12,1.,.55)*(disc(o-m*.86,.017,.5)*.34+disc(o-m*.86,.05,1.)*.07) + vec3(.2,.75,1.)*disc(o-m*.52,.034,.25)*.05 + vec3(1.,.5,.18)*disc(o-m*.3,.062,.2)*.035 + vec3(.6,.35,1.)*disc(o+m*.34,.022,.4)*.07 + vec3(.3,1.,.7)*(smoothstep(.115,.108,length(o-m*1.2))-smoothstep(.104,.094,length(o-m*1.2)))*.04); }
 c.rgb=mix(c.rgb,clean,.62*smoothstep(9.,5.,far)); // whoever stands close keeps their arms and outline, with the light behind them
 gl_FragColor=c; }` }))
    this.S = new THREE.Vector3()
  }
  setSize(w, h) { const a = Math.max(2, w >> 1), b = Math.max(2, h >> 1); this.half.setSize(a, b); this.u.px.value.set(1 / a, 1 / b); this.u.aspect.value = w / h }
  /** Before each picture: where the eye and the sun are. No `light`: it is night. `clear`: 0 behind a cloud or the stands, 1 in full sun. */
  aim(cam, light, dir, t, clear) {
    const u = this.u; u.inv.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); u.eye.value.setFromMatrixPosition(cam.matrixWorld); u.lens.value.set(cam.projectionMatrix.elements[0] / 2, cam.projectionMatrix.elements[5] / 2)
    this.night = !light; if (!light) return void u.light.value.set('#dfe8ff')
    u.tSun.value = light.shadow.map?.depthTexture || null; u.toSun.value.copy(light.shadow.matrix); u.sun.value.copy(dir); u.light.value.copy(light.color).multiplyScalar(light.intensity); u.t.value = t; u.seen.value = clear
    const p = this.S.copy(dir).multiplyScalar(300).add(u.eye.value).project(cam), ahead = dir.dot(cam.getWorldDirection(new THREE.Vector3())) > 0, off = Math.max(Math.abs(p.x), Math.abs(p.y)); u.sunAt.value.set(p.x / 2 + .5, p.y / 2 + .5, ahead ? THREE.MathUtils.smoothstep(2.4 - off, 0, 1) : 0); u.inView.value = ahead ? THREE.MathUtils.smoothstep(1.35 - off, 0, .4) : 0
  }
  render(gl, write, read) {
    const u = this.u; u.tDepth.value = read.depthTexture; u.tScene.value = read.texture; u.tAir.value = this.half.texture
    gl.setRenderTarget(this.half); (this.night ? this.dusk : this.march).render(gl); gl.setRenderTarget(this.renderToScreen ? null : write); (this.night ? this.still : this.mix).render(gl)
  }
}
/** Light that skims a surface toward you: rough ground, fuzz on cloth and fine hair all light up when the sun is ahead. */
export const skim = (chunk, k, tint = 'vec3(1.)') => chunk.replace('vec3 irradiance = dotNL * directLight.color;', `vec3 irradiance = dotNL * directLight.color; { float into = saturate( dot( - geometryViewDir, directLight.direction ) ), edge = 1. - saturate( dot( geometryNormal, geometryViewDir ) ); reflectedLight.directSpecular += directLight.color * smoothstep( 0., .3, dotNL ) * into * into * edge * edge * ${k} * ${tint}; }`)
