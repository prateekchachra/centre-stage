// One shader for hard, clay and grass. Lines are drawn analytically so they stay sharp at any distance.
import * as THREE from 'three'
import { skim } from './glow.js'
import { surf } from './surface.js'
const lin = c => new THREE.Color(c)
export const NOISE = /* glsl */`
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }`
export function courtMaterial(s) {
  const m = new THREE.MeshStandardMaterial({ roughness: .8 })
  const feet = m.userData.feet = Array.from({ length: 6 }, () => new THREE.Vector4(0, 9, 0, 1))
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { cIn: { value: lin(s.inner) }, cOut: { value: lin(s.outer) }, cLine: { value: lin(s.line) }, uFeet: { value: feet }, uNight: { value: s.sky?.night ? 1 : 0 }, tN: surf(['hard', 'clay', 'lawn'][s.kind] + '_n'), tC: surf(['hard', 'clay', 'lawn'][s.kind] + '_c') })
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;')
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vW; uniform vec3 cIn,cOut,cLine; uniform vec4 uFeet[6]; uniform float uNight;
${NOISE}
#define KIND ${s.kind}
float bar(float d,float w,float px){ return 1.-smoothstep(w-px,w+px,abs(d)); }
float seg(vec2 p,vec2 c,vec2 h,vec2 px){ vec2 q=abs(p-c); return (1.-smoothstep(h.x-px.x,h.x+px.x,q.x))*(1.-smoothstep(h.y-px.y,h.y+px.y,q.y)); }
float lines(vec2 p,vec2 px){ vec2 a=abs(p); float l=0.;
 l=max(l,seg(a,vec2(5.46,5.9425),vec2(.025,5.9425),px)); l=max(l,seg(a,vec2(4.09,5.9425),vec2(.025,5.9425),px));
 l=max(l,seg(a,vec2(2.7425,11.835),vec2(2.7425,.05),px)); l=max(l,seg(a,vec2(2.0575,6.375),vec2(2.0575,.025),px));
 l=max(l,seg(a,vec2(0.,3.2),vec2(.025,3.2),px)); l=max(l,seg(a,vec2(0.,11.785),vec2(.025,.1),px)); return l; }
float gH,gA; vec2 gS; uniform sampler2D tN,tC;
// the baked surface, laid twice at different turns and sizes and blended in patches so it never repeats
vec3 lay(vec2 p,float size,float k){ mat2 R=mat2(.8,.6,-.6,.8); vec2 a=p/size, b=R*p/(size*1.31)+.37; float m=smoothstep(.35,.65,vn(p*1.7+5.)); vec3 A=texture2D(tN,a).xyz, B=texture2D(tN,b).xyz; vec2 sb=(B.xy*2.-1.)*R; gS+=k*mix(A.xy*2.-1.,sb,m); gA*=mix(A.z,B.z,m); return mix(texture2D(tC,a).rgb,texture2D(tC,b).rgb,m)*2.; }
// mown grass: short blades lying in every direction, the brighter ones on top
float blades(vec2 p,float a,float w,float l){ float c=cos(a),s=sin(a); p=mat2(c,-s,s,c)*p; float col=floor(p.x/w); p.y+=h21(vec2(col,a))*l; float row=floor(p.y/l); float r=h21(vec2(col*1.7+a*9.,row)); vec2 f=vec2(fract(p.x/w)-.5,fract(p.y/l)); f.x+=(r-.5)*.5*f.y+(h21(vec2(row,col))-.5)*.3; float t=1.-f.y; return smoothstep(.42*sqrt(t)+.02,.1*t,abs(f.x))*(.45+.55*r)*(.55+.45*f.y); }`)
      .replace('#include <color_fragment>', `
vec2 p=vW.xz; vec2 px=max(fwidth(p)*.75,vec2(.0015)); float dist=length(vW-cameraPosition);
float fine=1.-smoothstep(4.,22.,dist); float ln=lines(p,px); vec3 col; gH=0.; gA=1.; gS=vec2(0.); float rgh=.8;
float play=(1.-smoothstep(5.2,5.8,abs(p.x)))*(1.-smoothstep(11.6,12.2,abs(p.y)));
float big=fbm(p*.35), mid=fbm(p*2.3), g1=vn(p*330.), g2=vn(p*140.);
float bx=exp(-pow(p.x/2.9,2.))*exp(-pow((abs(p.y)-12.35)/1.15,2.));
#if KIND==0
 float inn=step(abs(p.x),5.485)*step(abs(p.y),11.885);
 inn=seg(p,vec2(0.),vec2(5.485,11.885),px);
 vec3 lc=lay(p,.3,1.25); vec3 t1=texture2D(tN,p/1.1).xyz; lc*=1.+(t1.z-.89)*.55; col=mix(cOut,cIn,inn); col*=(.955+.09*big+.03*(mid-.5))*mix(vec3(1.),lc,.95)*(.45+.61*gA);
 float sc=smoothstep(.56,.9,fbm(vec2(p.x*1.1,p.y*5.)+3.))*bx; col=mix(col,col*.8+.015,sc*.5);
 col=mix(col,cLine*.86*(.8+.22*gA),ln*(.96-.1*mid)); gS*=1.-.45*ln; rgh=clamp(.5+.2*big+.12*mid+.55*(1.-gA)+.22*sc+.1*ln,.42,.95); // smooth paint over sand: duller in the grit, on the lines and where shoes have rubbed it
#elif KIND==1
 vec3 lc=lay(p,.6,1.); float play2=clamp(bx*1.25+.12*play,0.,1.);
 // rolled and watered: broad damp and dry areas, the faint arcs of the drag net, dry dust gathering where players work
 float dry=smoothstep(.25,.75,big*.7+mid*.3), net=vn(vec2(p.x*38.+mid*5.,p.y*1.6+big*3.)), scuff=fbm(vec2(p.x*2.6,p.y*4.2)+fbm(p*2.1)*1.4), fleck=vn(p*26.)*.6+vn(p*61.)*.4;
 col=cIn*(.86+.2*dry+.05*(net-.5))*mix(vec3(1.),lc,.9)*(.62+.42*gA); vec3 dustC=mix(cIn,vec3(dot(cIn,vec3(.3,.6,.1))),.22)*1.42;
 col=mix(col,dustC*(.9+.2*fleck),(.05+.3*play2)*smoothstep(.3,.8,scuff*.75+fleck*.25)); col*=1.-.14*play2*smoothstep(.5,.28,scuff);
 float dust=(.1+.2*play2)*smoothstep(.25,.75,fleck*.6+mid*.4)+play2*.08; col=mix(col,cLine*.84*(.7+.32*gA),ln*(1.-dust)); gS*=1.-.3*ln;
 rgh=.96; gH=(scuff-.5)*.009*(.25+play2)*(1.-smoothstep(8.,26.,dist))+(net-.5)*.0009*(1.-smoothstep(5.,14.,dist));
#else
 float st=smoothstep(-.06,.06,sin(p.x*3.14159/.686)); vec3 vd=normalize(vW-cameraPosition); float dir=mix(st,1.-st,smoothstep(-.4,.4,vd.z)); // blades bent toward you look dark, away from you light: level with you the stripes melt away and come back the other way round

 vec3 a=cIn*vec3(.9,.93,.86), b=cIn*vec3(1.13,1.11,1.1); col=mix(a,b,dir)*(.86+.28*big);
 vec3 lc=lay(p,1.05,.6); lc=mix(vec3(dot(lc,vec3(.3,.6,.1))),lc,.75); vec3 t2=texture2D(tC,mat2(.8,.6,-.6,.8)*p/5.3).rgb; float tuft=(dot(t2,vec3(.3,.6,.1))-.5)*.55; // single leaves up close, tufts from further off
 col*=mix(vec3(1.),lc,.92)*(.42+.72*gA)*(1.+tuft); float blade=clamp(gA+tuft,0.,1.3); col=mix(col,col*vec3(1.25,1.16,.78),smoothstep(.5,.85,fbm(p*4.)*.6+fbm(p*.6)*.45)*.3);
 float worn=clamp(bx*1.35*(.45+1.1*fbm(p*vec2(3.,5.))),0.,1.); worn=smoothstep(.3,.8,worn+(.75-blade)*.7);
 col=mix(col,vec3(.30,.27,.10)*(.4+.75*blade)*(.8+.4*mid),smoothstep(.1,.6,bx*(.6+.8*mid))*.6); // tired, yellowed leaves round the bare ground
 vec3 soil=vec3(.40,.315,.195)*(.72+.35*mid+.18*big)*(.86+.16*vn(p*90.)+.12*(g2-.5)); soil=mix(soil,vec3(.42,.37,.2)*lc,.3*smoothstep(.6,1.1,blade)); float drag=fbm(vec2(p.x*2.2,p.y*7.)+fbm(p*1.9)*1.3), left=smoothstep(.56,.74,fbm(p*vec2(5.,6.5)+7.)+(blade-.75)*.35); soil*=.8+.42*smoothstep(.25,.75,drag); soil=mix(soil,soil*vec3(.7,.68,.66),smoothstep(.62,.8,vn(p*17.)*.55+vn(p*43.)*.45)*.6); // shoes drag it about, damp crumbs, and a few tufts hold on
 col=mix(col,soil,worn*(.92-.5*left));
 col=mix(col,cLine*(.8+.12*blade),ln*(.93-.35*worn)); rgh=.93; gS*=1.-.72*worn; gH+=(drag-.5)*.007*worn*fine;
#endif
 float netAO=exp(-abs(p.y)*7.)*(1.-smoothstep(6.2,6.6,abs(p.x))); col*=1.-.28*netAO;
 col*=1.-uNight*.42*smoothstep(7.,24.,length(p*vec2(1.25,.8))); // the lamps are aimed at the middle
 diffuseColor.rgb=col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rgh;')
      .replace('#include <aomap_fragment>', `{ float o=mix(1.,gA,.8); for(int i=0;i<6;i++){ vec4 f=uFeet[i]; float d=dot(vW.xz-f.xz,vW.xz-f.xz); o*=f.w<1.5?1.-.7*exp(-d/(.011+.25*f.y))/(1.+30.*f.y*f.y):1.-.26*exp(-d/.32); } reflectedLight.indirectDiffuse*=o; reflectedLight.directDiffuse*=mix(1.,o,.3); } // light the shoes and body keep off the ground`)
      .replace('#include <normal_fragment_maps>', `{ vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition); vec3 r1=cross(sy,normal), r2=cross(normal,sx); float dt=dot(sx,r1);
 vec2 dh=vec2(dFdx(gH)-dot(dFdx(vW.xz),gS),dFdy(gH)-dot(dFdy(vW.xz),gS)); vec3 gr=sign(dt)*(dh.x*r1+dh.y*r2); normal=normalize(abs(dt)*normal-gr); }`)
  }
  { const was = m.onBeforeCompile; m.onBeforeCompile = (sh, gl) => { was(sh, gl); sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', () => skim(THREE.ShaderChunk.lights_physical_pars_fragment, ['.1', '.34', '.1'][s.kind], ['vec3(1.)', 'vec3(1.,.8,.66)', 'vec3(.8,1.,.5)'][s.kind])) } }
  m.customProgramCacheKey = () => 'court15' + s.kind
  return m
}
export function skyMaterial(k) {
  const a = k.az * Math.PI / 180, e = k.el * Math.PI / 180
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: lin(k.top) }, hor: { value: lin(k.horizon) }, sunC: { value: lin(k.sun) }, sun: { value: new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)) }, cov: { value: k.clouds }, night: { value: k.night ? 1 : 0 }, t: { value: 0 }, veil: { value: 0 }, disc: { value: 1 } },
    vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position.z=gl_Position.w*.99999; }',
    fragmentShader: `varying vec3 d; uniform vec3 top,hor,sunC,sun; uniform float cov,night,t,veil,disc; ${NOISE}
void main(){ vec3 n=normalize(d); float y=max(n.y,0.); vec3 c=mix(hor,top,pow(y,.48)); float s=max(dot(n,sun),0.);
 if(night<.5){ c+=sunC*(pow(s,6.)*.12+pow(s,60.)*.25)*(1.-.6*veil); }
 if(n.y>.02){ vec2 p=n.xz/(n.y+.12)*1.5+t*.011; float f=fbm(p*1.3+fbm(p*2.)*.6); float w=smoothstep(1.-cov-.28,1.-cov+.2,f)*smoothstep(.02,.25,n.y); w=max(w,veil*smoothstep(.9,.995,s+(f-.5)*.12)); // a cloud passing the sun
  float sh=fbm(p*1.3+sun.xz*.12+fbm(p*2.)*.6); vec3 lit=night>.5?vec3(.05,.055,.08):mix(vec3(.62,.67,.74),sunC*1.12,clamp(.62+(f-sh)*4.+pow(s,4.)*.3,0.,1.)); c=mix(c,lit,w*.88);
  if(night<.5) c+=sunC*smoothstep(.99955,.9998,s)*40.*disc*(1.-w); }
 gl_FragColor=vec4(c,1.); }`,
  })
}
