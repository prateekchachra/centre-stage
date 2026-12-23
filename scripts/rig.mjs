// Copies the joints Blender measured (public/people/people.dat) into src/rig.js. Usage: node scripts/rig.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
const raw = gunzipSync(readFileSync('public/people/people.dat')), H = JSON.parse(raw.subarray(4, 4 + raw.readUInt32LE(0))), J = H.joints
const r = v => [-v[0], v[2], v[1]].map(x => +x.toFixed(4)), o = {}
for (const [k, n] of Object.entries({ sh: 'upperarm_r', el: 'lowerarm_r', wr: 'hand_r', hip: 'thigh_r', kn: 'calf_r', an: 'foot_r', neck: 'neck_01', skull: 'head' })) o[k] = r(J[n])
o.grip = Object.fromEntries(['k', 'fwd', 'palm', 'c'].map(k => [k, r(J.grip_r[k])]))
o.hand = { ...Object.fromEntries(['ax', 'ta', 'tf', 'palm'].map(k => [k, r(J.hand[k])])), fingers: Object.fromEntries(Object.entries(J.hand.fingers).map(([k, v]) => [k, v.map(r)])) }
writeFileSync('src/rig.js', `// Joints of the Blender person (blender/build.py), right side, in game space: metres, y up, facing -z. Written by scripts/rig.mjs.\nexport const RIG = ${JSON.stringify(o)}\nexport const BONES = ${JSON.stringify(H.bones)}\n`)
