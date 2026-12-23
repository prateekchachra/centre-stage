// Materials baked in Blender (blender/surfaces.py): real grit, blades, loops and pores, seen from straight above.
// <name>_n: slope in RG, how much sky each point sees in B. <name>_c: colour variation around mid grey.
import * as THREE from 'three'
import { picture } from './fetch.js'
const T = {}, blank = () => { const t = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1); t.needsUpdate = true; return t }
const jobs = []
/** A uniform that holds a flat stand-in until the picture has arrived. */
export function surf(name) {
  if (T[name]) return T[name]
  const u = T[name] = { value: name.endsWith('_c') ? new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1) : blank() }; u.value.needsUpdate = true
  if (typeof Image !== 'undefined') jobs.push((async () => { const img = await picture(`tex/${name}.webp`); const t = new THREE.Texture(img); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; u.value = t })().catch(() => {}))
  return u
}
/** Waits for the pictures, but not for long: a late one simply appears when it arrives. */
export const surfacesReady = () => Promise.race([Promise.all(jobs), new Promise(r => setTimeout(r, 9000))])
