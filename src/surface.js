// Materials baked in Blender (blender/surfaces.py): real grit, blades, loops and pores, seen from straight above.
// <name>_n: slope in RG, how much sky each point sees in B. <name>_c: colour variation around mid grey.
import * as THREE from 'three'
const T = {}, blank = () => { const t = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1); t.needsUpdate = true; return t }
const jobs = []
/** A uniform that holds a flat stand-in until the picture has arrived. */
export function surf(name) {
  if (T[name]) return T[name]
  const u = T[name] = { value: name.endsWith('_c') ? new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1) : blank() }; u.value.needsUpdate = true
  if (typeof Image !== 'undefined') jobs.push((async () => { const img = new Image(); img.src = `tex/${name}.webp`; await img.decode(); const t = new THREE.Texture(img); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; u.value = t })().catch(() => {}))
  return u
}
export const surfacesReady = () => Promise.all(jobs)
