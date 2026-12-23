// One shader for hard, clay and grass. Lines are drawn analytically so they stay sharp at any distance.
import * as THREE from 'three'
const lin = c => new THREE.Color(c)
export const NOISE = /* glsl */`
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }`
export function courtMaterial(s) {
  const m = new THREE.MeshStandardMaterial({ roughness: .8 })
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { cIn: { value: lin(s.inner) }, cOut: { value: lin(s.outer) }, cLine: { value: lin(s.line) } })
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;')
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vW; uniform vec3 cIn,cOut,cLine;
${NOISE}
#define KIND ${s.kind}
float bar(float d,float w,float px){ return 1.-smoothstep(w-px,w+px,abs(d)); }
float seg(vec2 p,vec2 c,vec2 h,vec2 px){ vec2 q=abs(p-c); return (1.-smoothstep(h.x-px.x,h.x+px.x,q.x))*(1.-smoothstep(h.y-px.y,h.y+px.y,q.y)); }
float lines(vec2 p,vec2 px){ vec2 a=abs(p); float l=0.;
 l=max(l,seg(a,vec2(5.46,5.9425),vec2(.025,5.9425),px)); l=max(l,seg(a,vec2(4.09,5.9425),vec2(.025,5.9425),px));
 l=max(l,seg(a,vec2(2.7425,11.835),vec2(2.7425,.05),px)); l=max(l,seg(a,vec2(2.0575,6.375),vec2(2.0575,.025),px));
 l=max(l,seg(a,vec2(0.,3.2),vec2(.025,3.2),px)); l=max(l,seg(a,vec2(0.,11.785),vec2(.025,.1),px)); return l; }
float gH;
// mown grass: short blades lying in every direction, the brighter ones on top
float blades(vec2 p,float a,float w,float l){ float c=cos(a),s=sin(a); p=mat2(c,-s,s,c)*p; float col=floor(p.x/w); p.y+=h21(vec2(col,a))*l; float row=floor(p.y/l); float r=h21(vec2(col*1.7+a*9.,row)); vec2 f=vec2(fract(p.x/w)-.5,fract(p.y/l)); f.x+=(r-.5)*.5*f.y+(h21(vec2(row,col))-.5)*.3; float t=1.-f.y; return smoothstep(.42*sqrt(t)+.02,.1*t,abs(f.x))*(.45+.55*r)*(.55+.45*f.y); }`)
      .replace('#include <color_fragment>', `
vec2 p=vW.xz; vec2 px=max(fwidth(p)*.75,vec2(.0015)); float dist=length(vW-cameraPosition);
float fine=1.-smoothstep(4.,22.,dist); float ln=lines(p,px); vec3 col; gH=0.; float rgh=.8;
float play=(1.-smoothstep(5.2,5.8,abs(p.x)))*(1.-smoothstep(11.6,12.2,abs(p.y)));
float big=fbm(p*.35), mid=fbm(p*2.3), g1=vn(p*330.), g2=vn(p*140.);
float bx=exp(-pow(p.x/2.9,2.))*exp(-pow((abs(p.y)-12.35)/1.15,2.));
#if KIND==0
 float inn=step(abs(p.x),5.485)*step(abs(p.y),11.885);
 inn=seg(p,vec2(0.),vec2(5.485,11.885),px);
 col=mix(cOut,cIn,inn); col*=.93+.12*big+.05*(mid-.5); col*=1.+(g1-.5)*.16*fine;
 float sc=smoothstep(.66,.8,fbm(vec2(p.x*1.1,p.y*5.)+3.))*bx; col=mix(col,col*.72+.02,sc*.6);
 col=mix(col,cLine*.88,ln*(.95-.12*mid)); rgh=.62+.16*big+.1*g2; gH=(g1*.6+g2*.4)*.0011*fine;
#elif KIND==1
 col=cIn*(.8+.34*big+.16*(mid-.5));
 float brush=vn(vec2(p.x*46.+mid*3.,p.y*2.2)); col*=1.+(brush-.5)*.12*(1.-smoothstep(9.,34.,dist));
 float foot=fbm(vec2(p.x*3.4,p.y*7.)+fbm(p*3.)*2.); float wear=clamp(bx*1.5+.16*play,0.,1.);
 col=mix(col,col*(.74+.62*foot),wear); col=mix(col,vec3(.80,.52,.36),smoothstep(.55,.75,foot)*wear*.32);
 col*=1.+(g1-.5)*.3*fine; float dust=smoothstep(.42,.72,fbm(p*5.+9.))*.42+wear*.25;
 col=mix(col,cLine*.86,ln*(1.-dust)); rgh=.94; gH=(g1*.5+g2*.9)*.0022*fine+(foot-.5)*.018*wear*(1.-smoothstep(8.,26.,dist));
#else
 float st=smoothstep(-.06,.06,sin(p.x*3.14159/.686)); vec3 vd=normalize(vW-cameraPosition); float dir=vd.z>0.?1.-st:st;
 vec3 a=cIn*vec3(.9,.93,.86), b=cIn*vec3(1.13,1.11,1.1); col=mix(a,b,dir)*(.86+.28*big);
 float bl=vn(vec2(p.x*210.,p.y*70.)), bl2=vn(vec2(p.x*90.+4.,p.y*160.)); float close=1.-smoothstep(1.6,6.5,dist), bd=bl*.55+bl2*.45;
 if(close>.01){ float b=0.; for(int i=0;i<6;i++){ float k=float(i); b=max(b*.86,blades(p+k*.37,k*1.13+.4+(mid-.5)*1.6,.0042+.0006*k,.03+.004*k)); } bd=mix(bd,.12+b*.95,close); }
 float blade=mix(.5,bd,fine);
 col*=.62+.76*blade; col=mix(col,col*vec3(1.3,1.2,.75),smoothstep(.5,.8,fbm(p*4.)*.6+fbm(p*.6)*.45)*.36);
 float worn=clamp(bx*1.35*(.45+1.1*fbm(p*vec2(3.,5.))),0.,1.); worn=smoothstep(.28,.85,worn);
 col=mix(col,vec3(.56,.45,.27)*(.75+.5*blade),worn*.85);
 col=mix(col,cLine*(.8+.12*blade),ln*(.93-.35*worn)); rgh=.86; gH=blade*mix(.006,.0035,close)*fine;
#endif
 float netAO=exp(-abs(p.y)*7.)*(1.-smoothstep(6.2,6.6,abs(p.x))); col*=1.-.28*netAO;
 diffuseColor.rgb=col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rgh;')
      .replace('#include <normal_fragment_maps>', `{ vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition); vec3 r1=cross(sy,normal), r2=cross(normal,sx); float dt=dot(sx,r1);
 vec2 dh=vec2(dFdx(gH),dFdy(gH)); vec3 gr=sign(dt)*(dh.x*r1+dh.y*r2); normal=normalize(abs(dt)*normal-gr); }`)
  }
  m.customProgramCacheKey = () => 'court2' + s.kind
  return m
}
export function skyMaterial(k) {
  const a = k.az * Math.PI / 180, e = k.el * Math.PI / 180
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: lin(k.top) }, hor: { value: lin(k.horizon) }, sunC: { value: lin(k.sun) }, sun: { value: new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)) }, cov: { value: k.clouds }, night: { value: k.night ? 1 : 0 }, t: { value: 0 } },
    vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position.z=gl_Position.w*.99999; }',
    fragmentShader: `varying vec3 d; uniform vec3 top,hor,sunC,sun; uniform float cov,night,t; ${NOISE}
void main(){ vec3 n=normalize(d); float y=max(n.y,0.); vec3 c=mix(hor,top,pow(y,.48)); float s=max(dot(n,sun),0.);
 if(night<.5){ c+=sunC*(pow(s,6.)*.12+pow(s,60.)*.25); }
 if(n.y>.02){ vec2 p=n.xz/(n.y+.12)*1.5+t*.004; float f=fbm(p*1.3+fbm(p*2.)*.6); float w=smoothstep(1.-cov-.28,1.-cov+.2,f)*smoothstep(.02,.25,n.y);
  float sh=fbm(p*1.3+sun.xz*.12+fbm(p*2.)*.6); vec3 lit=night>.5?vec3(.05,.055,.08):mix(vec3(.62,.67,.74),sunC*1.12,clamp(.62+(f-sh)*4.+pow(s,4.)*.3,0.,1.)); c=mix(c,lit,w*.88);
  if(night<.5) c+=sunC*smoothstep(.99955,.9998,s)*40.*(1.-w); }
 gl_FragColor=vec4(c,1.); }`,
  })
}
