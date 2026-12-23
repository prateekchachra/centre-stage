// Sunlight. One big shadow for the stadium, drawn once, plus a tight, very sharp one that travels with each player.
// Edges are crisp where a shoe meets the court and soften with height, as they do under the real sun.
import * as THREE from 'three'
const BOX = 4.6, DEEP = 60, BACK = 14
const C = THREE.ShaderChunk
if (!C.shadowmap_pars_fragment.includes('sunSoft')) {
  const at = C.shadowmap_pars_fragment.lastIndexOf('#endif')
  C.shadowmap_pars_fragment = C.shadowmap_pars_fragment.slice(0, at) + /* glsl */`
#if NUM_DIR_LIGHT_SHADOWS == 3 && defined( SHADOWMAP_TYPE_PCF )
float sunSoft( sampler2DShadow m, float bias, vec4 c ) {
  if( any(lessThan(c.xy,vec2(.004))) || any(greaterThan(c.xy,vec2(.996))) || c.z>1. ) return 1.;
  c.z+=bias; float phi=interleavedGradientNoise(gl_FragCoord.xy)*PI2, h=0., n=0.;
  for(int i=0;i<4;i++){ vec2 o=vogelDiskSample(i,4,phi)*(.03/${BOX.toFixed(1)}); // how far above is whatever blocks the sun?
    float a=1.-texture(m,vec3(c.xy+o,c.z)); if(a<=0.) continue; n+=1.; h+=.05+.35*(1.-texture(m,vec3(c.xy+o,c.z-.25/${DEEP.toFixed(1)})))+.8*(1.-texture(m,vec3(c.xy+o,c.z-.8/${DEEP.toFixed(1)})))+1.6*(1.-texture(m,vec3(c.xy+o,c.z-2./${DEEP.toFixed(1)}))); }
  h=n>0.?h/n:.4; float r=(.0022+.0105*h)/${BOX.toFixed(1)}, s=0.; for(int i=0;i<12;i++) s+=texture(m,vec3(c.xy+vogelDiskSample(i,12,phi)*r,c.z)); return s/12.; }
#endif
#endif
`
  C.lights_fragment_begin = C.lights_fragment_begin.replace(/directLight\.color \*= \( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap[^;]+;/, k => `#if NUM_DIR_LIGHT_SHADOWS != 3 || UNROLLED_LOOP_INDEX == 0
${k}
#endif
#if NUM_DIR_LIGHT_SHADOWS == 3 && UNROLLED_LOOP_INDEX == 0 && defined( SHADOWMAP_TYPE_PCF )
if(receiveShadow) directLight.color*=sunSoft(directionalShadowMap[1],directionalLightShadows[1].shadowBias,vDirectionalShadowCoord[1])*sunSoft(directionalShadowMap[2],directionalLightShadows[2].shadowBias,vDirectionalShadowCoord[2]);
#endif`)
}
export function playerSun(dir, res) { // carries no light itself, only a shadow for the sun to use
  const l = new THREE.DirectionalLight('#fff', 0), s = l.shadow, h = BOX / 2; l.castShadow = true; s.mapSize.set(res, res); Object.assign(s.camera, { left: -h, right: h, top: h, bottom: -h, near: 1, far: DEEP + 1 }); s.bias = -.00016; s.normalBias = .008; l.userData.dir = dir.clone(); return l
}
const M = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), P = new THREE.Vector3(), O = new THREE.Vector3()
export function follow(l, x, y, z) { // moves in whole shadow pixels so edges never crawl
  const d = l.userData.dir, t = BOX / l.shadow.mapSize.x; M.lookAt(d, O, l.up).extractBasis(X, Y, Z); P.set(x, y, z); const a = P.dot(X), b = P.dot(Y); P.addScaledVector(X, Math.round(a / t) * t - a).addScaledVector(Y, Math.round(b / t) * t - b)
  l.target.position.copy(P); l.position.copy(P).addScaledVector(d, BACK); l.updateMatrixWorld(); l.target.updateMatrixWorld()
}
