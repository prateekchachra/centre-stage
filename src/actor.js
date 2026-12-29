import * as THREE from 'three'
import { Human, arc } from './human.js'
import { Weight } from './weight.js'
import { Gait, Mover, spring, HOP, LAND, hopLift, hopSink } from './gait.js'
import { Aim, Glide, LIMBS, TURNS } from './follow.js'
import { Glance, chase, ease } from './neck.js'
const V = (x, y, z) => new THREE.Vector3(x, y, z), { exp, min, max, abs, hypot } = Math
const ss = (a, b, x) => { x = min(1, max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x) }
// Keyframes around contact at t=0. hand, racquet axis, torso yaw, left arm ('on' = both hands).
const K = {
  // both strokes below follow a slow-motion reference pose by pose: both arms reach back together, the hand drops to the thigh with the racquet head hanging, up through the ball and over the shoulder
  fh: [[-.8, [.12, 1.06, -.42], [-.35, .8, -.4], 0, 'on', [.45, .85, .1]], [-.67, [.26, 1.42, -.04], [.05, .98, .1], .9, [.18, 1.54, -.14], [.42, 1.05, .25]], [-.55, [.46, 1.48, .14], [.3, .9, .25], 1.4, [.5, 1.46, -.12], [.4, 1.05, .35]], [-.445, [.62, 1.36, .26], [.7, .3, .6], 1.6, [.62, 1.38, -.12], [.4, 1.0, .4]], [-.36, [.64, 1.18, .34], [.75, .02, .65], 1.6, [.62, 1.3, -.18], [.4, .95, .4]], [-.29, [.62, .97, .38], [.75, -.1, .65], 1.52, [.54, 1.26, -.34], [.42, .95, .4]], [-.235, [.58, .82, .34], [.6, -.3, .7], 1.32, [.26, 1.3, -.54], [.45, 1.0, .4]], [-.165, [.54, .72, .22], [.3, -.65, .7], .95, [-.1, 1.4, -.44], [.48, 1.1, .35]], [-.1, [.62, .74, .02], [.4, -.72, .55], .6, [-.27, 1.39, -.32], [.5, 1.1, .25]], [-.036, [.67, .9, -.26], [.85, -.35, .35], .3, [-.25, 1.5, -.26], [.52, 1.1, .1]], [0, [.66, 1.02, -.42], [.96, -.08, -.2], .12, [-.2, 1.54, -.27], [.52, 1.1, 0]], [.045, [.48, 1.2, -.62], [.6, .5, -.6], -.1, [-.26, 1.54, -.22], [.5, 1.2, -.3]], [.095, [.17, 1.4, -.67], [-.05, .95, -.3], -.35, [-.28, 1.53, -.2], [.45, 1.35, -.5]], [.14, [-.03, 1.48, -.58], [-.55, .75, .15], -.5, [-.32, 1.48, -.18], [.36, 1.5, -.62]], [.195, [-.2, 1.5, -.48], [-.85, .1, .5], -.68, [-.34, 1.36, -.2], [.2, 1.42, -.78]], [.25, [-.3, 1.48, -.38], [-.5, -.45, .72], -.7, [-.32, 1.34, -.22], [.15, 1.5, -.8]], [.32, [-.28, 1.47, -.38], [-.4, -.65, .65], -.65, [-.28, 1.28, -.26], [.15, 1.36, -.8]], [.4, [-.22, 1.36, -.42], [-.6, -.25, .72], -.5, [-.24, 1.22, -.32], [.22, 1.15, -.7]], [.53, [-.1, 1.22, -.45], [-.7, .55, .2], -.25, [-.2, 1.16, -.36], [.36, .98, -.35]], [.8, [.12, 1.06, -.42], [-.35, .8, -.4], 0, 'on', [.45, .85, .1]]],
  // two-handed: a low, compact take-back with long arms, the racquet head falls below the hands, then up and round until both hands reach the ear
  bh: [[-.8, [.12, 1.06, -.42], [-.35, .8, -.4], 0, 'on'], [-.7, [-.03, 1.07, -.42], [-.28, .93, -.18], -.35, 'on'], [-.56, [-.24, 1.15, -.2], [-.14, .97, .1], -.95, 'on'], [-.43, [-.37, 1.22, .04], [-.05, .97, .2], -1.36, 'on'], [-.33, [-.42, 1.25, .16], [-.02, .94, .32], -1.56, 'on'], [-.255, [-.45, 1.22, .2], [-.02, .86, .5], -1.6, 'on'], [-.195, [-.46, 1.08, .16], [-.08, .45, .88], -1.54, 'on'], [-.14, [-.45, .91, .05], [-.15, -.2, .97], -1.36, 'on'], [-.09, [-.43, .8, -.11], [-.35, -.66, .66], -1.1, 'on'], [-.04, [-.42, .84, -.32], [-.8, -.4, .4], -.75, 'on'], [0, [-.36, .97, -.46], [-.96, -.05, -.2], -.5, 'on'], [.045, [-.2, 1.14, -.6], [-.7, .35, -.6], -.2, 'on'], [.09, [.02, 1.34, -.64], [-.1, .7, -.7], .12, 'on'], [.121, [.16, 1.46, -.58], [.4, .65, -.55], .35, 'on'], [.17, [.28, 1.55, -.48], [.75, .4, .3], .55, 'on'], [.24, [.3, 1.55, -.42], [.6, -.1, .75], .68, 'on'], [.31, [.28, 1.5, -.42], [.5, -.4, .75], .65, 'on'], [.38, [.24, 1.38, -.44], [.6, -.05, .75], .5, 'on'], [.485, [.17, 1.22, -.46], [.35, .75, .3], .25, 'on'], [.8, [.12, 1.06, -.42], [-.35, .8, -.4], 0, 'on']],
  // left-hander's two-hander: the same swing, carried on until the racquet lies across the back
  bhl: [[-.8, [.12, 1.06, -.42], [-.35, .8, -.4], 0, 'on'], [-.7, [-.03, 1.07, -.42], [-.28, .93, -.18], -.35, 'on'], [-.56, [-.24, 1.15, -.2], [-.14, .97, .1], -.95, 'on'], [-.43, [-.37, 1.22, .04], [-.05, .97, .2], -1.36, 'on'], [-.33, [-.42, 1.25, .16], [-.02, .94, .32], -1.56, 'on'], [-.255, [-.45, 1.22, .2], [-.02, .86, .5], -1.6, 'on'], [-.195, [-.46, 1.08, .16], [-.08, .45, .88], -1.54, 'on'], [-.14, [-.45, .91, .05], [-.15, -.2, .97], -1.36, 'on'], [-.09, [-.43, .8, -.11], [-.35, -.66, .66], -1.1, 'on'], [-.04, [-.42, .84, -.32], [-.8, -.4, .4], -.75, 'on'], [0, [-.36, .97, -.46], [-.96, -.05, -.2], -.5, 'on'], [.045, [-.2, 1.14, -.6], [-.7, .35, -.6], -.2, 'on'], [.09, [.02, 1.34, -.64], [-.1, .7, -.7], .12, 'on'], [.121, [.16, 1.46, -.58], [.4, .65, -.55], .35, 'on'], [.17, [.28, 1.55, -.48], [.75, .4, .3], .55, 'on'], [.24, [.33, 1.54, -.38], [.35, -.15, .92], .74, 'on'], [.31, [.32, 1.52, -.36], [-.3, -.3, .9], .74, 'on'], [.38, [.3, 1.46, -.38], [-.3, -.2, .93], .64, 'on'], [.47, [.25, 1.32, -.43], [.25, .4, .85], .4, 'on'], [.58, [.18, 1.16, -.45], [.1, .85, .2], .18, 'on'], [.8, [.12, 1.06, -.42], [-.35, .8, -.4], 0, 'on']],
  // left-hander's forehand: a long, straight take-back with the free arm out at the ball, then up in front and round over the head like a lasso
  fhl: [[-.8, [.12, 1.06, -.42], [-.35, .8, -.4], 0, 'on', [.45, .85, .1]], [-.66, [.38, 1.12, -.14], [.05, .98, .0], .9, [.36, 1.3, -.24], [.42, .92, .2]], [-.53, [.46, 1.16, .08], [-.12, .94, -.2], 1.35, [.48, 1.34, -.24], [.4, .95, .35]], [-.42, [.44, 1.2, .24], [-.3, .93, -.1], 1.5, [.5, 1.4, -.36], [.4, 1.0, .45]], [-.34, [.44, 1.2, .38], [-.12, .95, .25], 1.52, [.42, 1.36, -.5], [.42, 1.05, .45]], [-.27, [.44, 1.14, .5], [.1, .72, .68], 1.45, [.3, 1.28, -.6], [.44, 1.1, .42]], [-.19, [.45, 1.02, .56], [.12, .12, .98], 1.25, [.18, 1.22, -.64], [.46, 1.12, .36]], [-.12, [.47, .88, .46], [.1, -.2, .97], .98, [.08, 1.21, -.58], [.48, 1.12, .28]], [-.075, [.54, .78, .2], [.22, -.42, .88], .72, [0, 1.22, -.51], [.52, 1.1, .2]], [-.035, [.63, .84, -.16], [.66, -.55, .5], .4, [-.07, 1.22, -.45], [.54, 1.1, .08]], [0, [.65, 1.0, -.42], [.94, -.2, -.2], .14, [-.13, 1.21, -.38], [.52, 1.12, -.02]], [.035, [.55, 1.24, -.62], [.62, .3, -.7], -.04, [-.18, 1.19, -.32], [.5, 1.24, -.22]], [.07, [.46, 1.5, -.6], [.16, .85, -.48], -.14, [-.22, 1.17, -.27], [.5, 1.4, -.3]], [.11, [.42, 1.74, -.42], [-.22, .96, .05], -.2, [-.25, 1.15, -.23], [.52, 1.55, -.28]], [.15, [.33, 1.86, -.25], [-.68, .52, .5], -.24, [-.27, 1.12, -.2], [.54, 1.64, -.2]], [.2, [.22, 1.91, -.16], [-.86, .22, .46], -.27, [-.24, 1.08, -.22], [.54, 1.68, -.14]], [.28, [.16, 1.9, -.13], [-.85, .12, .5], -.28, [-.22, 1.06, -.24], [.54, 1.66, -.12]], [.37, [.18, 1.88, -.14], [-.86, .16, .42], -.26, [-.21, 1.05, -.26], [.54, 1.62, -.1]], [.44, [.33, 1.73, -.2], [-.6, .66, .28], -.2, [-.2, 1.05, -.29], [.54, 1.48, -.06]], [.52, [.42, 1.54, -.27], [-.18, .95, .02], -.12, [-.22, 1.08, -.32], [.52, 1.26, 0]], [.62, [.34, 1.28, -.36], [-.22, .9, -.25], -.05, [-.14, 1.1, -.38], [.48, 1.02, .06]], [.8, [.12, 1.06, -.42], [-.35, .8, -.4], 0, 'on', [.45, .85, .1]]],
  // the drop shot, from slow motion: set up exactly like a big forehand, then a short chop down the back of the ball, low and well out in front, and the racquet stops there while the free arm flies back
  fhd: [[-.8, [.12, 1.06, -.42], [-.35, .8, -.4], 0, 'on'], [-.55, [.4, 1.44, 0], [-.05, .97, .05], 1.15, [.36, 1.44, -.24]], [-.32, [.52, 1.5, .14], [.12, .95, .25], 1.35, [.24, 1.4, -.42]], [-.17, [.56, 1.38, .02], [.45, .8, .4], 1.05, [-.08, 1.3, -.5]], [-.07, [.54, 1.1, -.24], [.88, .15, .2], .68, [-.32, 1.22, -.3]], [0, [.48, .95, -.46], [.95, -.2, -.2], .42, [-.44, 1.16, -.04]], [.08, [.38, .88, -.62], [.8, -.12, -.55], .26, [-.48, 1.12, .16]], [.2, [.27, .93, -.7], [.55, .08, -.8], .14, [-.46, 1.1, .28]], [.4, [.22, .95, -.68], [.42, .05, -.85], .06, [-.42, 1.04, .22]], [.8, [.12, 1.06, -.42], [-.35, .8, -.4], 0, 'on']],
  // backhand: racquet upright beside the head, the hand falls from chest to hip under the ball with the head held up, dies low in front, and the body rises to face the net. The free hand opens in front and stays there
  bhd: [[-.8, [.12, 1.06, -.42], [-.35, .8, -.4], 0, 'on'], [-.6, [-.14, 1.2, -.32], [-.12, .97, .12], -.8, 'on'], [-.42, [-.36, 1.21, -.12], [0, .96, .28], -1.3, 'on'], [-.24, [-.4, 1.2, -.1], [-.02, .95, .3], -1.38, 'on'], [-.13, [-.43, 1.15, -.24], [-.25, .93, .15], -1.28, 'on'], [-.06, [-.41, 1.08, -.4], [-.6, .78, 0], -1.16, [-.48, 1.1, -.02]], [0, [-.35, .96, -.52], [-.88, .38, -.2], -1.02, [-.55, 1.09, .02]], [.07, [-.2, .86, -.6], [-.9, .05, -.42], -.85, [-.58, 1.1, .02]], [.15, [-.05, .82, -.6], [-.82, -.08, -.55], -.62, [-.58, 1.11, -.05]], [.28, [.03, .86, -.58], [-.7, .1, -.7], -.4, [-.52, 1.1, -.14]], [.44, [.08, .95, -.5], [-.5, .5, -.65], -.2, [-.36, 1.06, -.28]], [.8, [.12, 1.06, -.42], [-.35, .8, -.4], 0, 'on']],
  // slice: racquet starts high with an open face and carves down and through
  fhs: [[-.8, [.12, 1.06, -.42], [-.35, .8, -.4], 0, 'on'], [-.4, [.5, 1.46, .1], [.1, .95, .3], 1.05, [-.1, 1.3, -.5]], [-.12, [.56, 1.34, -.1], [.5, .7, .4], .75, [-.4, 1.25, -.35]], [0, [.46, 1.04, -.45], [.94, .1, -.2], .35, [-.45, 1.18, -.15]], [.14, [.2, .84, -.7], [.75, .2, -.6], .05, [-.42, 1.12, -.05]], [.34, [-.05, .92, -.66], [.3, .6, -.7], -.2, [-.35, 1.1, -.1]], [.8, [.12, 1.06, -.42], [-.35, .8, -.4], 0, 'on']],
  // backhand slice, from slow motion: the racquet lies back over the shoulder, cuts down past the front leg with the tip falling, then the arm sails out to its own side at shoulder height. The free hand stays home by the stomach
  bhs: [[-.8, [.12, 1.06, -.42], [-.35, .8, -.4], 0, 'on'], [-.64, [-.1, 1.18, -.36], [-.12, .92, .3], -.75, 'on'], [-.46, [-.28, 1.27, -.12], [.1, .72, .66], -1.35, 'on'], [-.3, [-.34, 1.3, .01], [.22, .6, .78], -1.55, 'on'], [-.2, [-.36, 1.28, -.06], [.12, .62, .78], -1.5, 'on'], [-.12, [-.38, 1.21, -.24], [-.25, .66, .68], -1.4, [-.36, 1.2, .06]], [-.055, [-.38, 1.12, -.44], [-.72, .55, .25], -1.25, [-.36, 1.1, .1]], [0, [-.34, .99, -.58], [-.95, .12, -.22], -1.12, [-.36, 1.04, .1]], [.06, [-.17, .86, -.69], [-.66, -.28, -.7], -1.02, [-.37, 1.0, .08]], [.12, [.06, .8, -.66], [-.15, -.5, -.85], -.92, [-.38, .97, .04]], [.19, [.32, .83, -.46], [.3, -.6, -.7], -.8, [-.38, .95, 0]], [.27, [.58, .98, -.2], [.66, -.4, -.5], -.66, [-.38, .95, -.04]], [.36, [.73, 1.19, 0], [.84, .1, -.12], -.54, [-.37, .96, -.06]], [.46, [.74, 1.32, .06], [.72, .5, .2], -.46, [-.36, .97, -.08]], [.57, [.6, 1.24, -.2], [.3, .88, -.05], -.32, [-.32, .99, -.18]], [.68, [.37, 1.13, -.42], [-.1, .9, -.3], -.14, [-.2, 1.02, -.34]], [.8, [.12, 1.06, -.42], [-.35, .8, -.4], 0, 'on']],
  // the chipped return: the same cut, and it stops there
  bhc: [[-.8, [.12, 1.06, -.42], [-.35, .8, -.4], 0, 'on'], [-.64, [-.1, 1.18, -.36], [-.12, .92, .3], -.75, 'on'], [-.46, [-.28, 1.27, -.12], [.1, .72, .66], -1.35, 'on'], [-.3, [-.34, 1.3, .01], [.22, .6, .78], -1.55, 'on'], [-.2, [-.36, 1.28, -.06], [.12, .62, .78], -1.5, 'on'], [-.12, [-.38, 1.21, -.24], [-.25, .66, .68], -1.4, [-.36, 1.2, .06]], [-.055, [-.38, 1.12, -.44], [-.72, .55, .25], -1.25, [-.36, 1.1, .1]], [0, [-.34, .99, -.58], [-.95, .12, -.22], -1.12, [-.36, 1.04, .1]], [.07, [-.16, .9, -.7], [-.72, .02, -.66], -1.0, [-.37, 1.02, .08]], [.17, [.02, .9, -.7], [-.45, .15, -.85], -.84, [-.38, 1.0, .04]], [.32, [.12, .96, -.62], [-.3, .5, -.78], -.55, [-.37, .99, -.04]], [.52, [.13, 1.03, -.5], [-.32, .72, -.55], -.22, [-.26, 1.02, -.24]], [.8, [.12, 1.06, -.42], [-.35, .8, -.4], 0, 'on']],
  // one-handed: shoulders turned further, contact well out in front, free arm thrown back to hold the chest side-on
  bh1: [[-.8, [.12, 1.06, -.42], [-.35, .8, -.4], 0, 'on'], [-.71, [-.2, 1.13, -.4], [-.22, .92, -.05], -.62, 'on'], [-.6, [-.42, 1.19, -.18], [-.08, .9, .3], -1.2, 'on'], [-.5, [-.48, 1.25, .02], [.05, .92, .36], -1.5, 'on'], [-.39, [-.52, 1.28, .12], [.16, .85, .48], -1.7, 'on'], [-.305, [-.55, 1.27, .17], [.22, .78, .56], -1.82, 'on'], [-.245, [-.57, 1.2, .17], [.18, .72, .65], -1.82, 'on'], [-.19, [-.57, 1.07, .12], [0, .55, .83], -1.76, 'on'], [-.13, [-.55, .93, .05], [-.3, .2, .93], -1.6, [-.4, 1.1, .34]], [-.08, [-.5, .84, -.1], [-.35, -.5, .8], -1.4, [-.36, .98, .38]], [-.03, [-.38, .85, -.4], [-.75, -.5, .35], -1.2, [-.34, .92, .46]], [0, [-.28, .92, -.68], [-.96, -.05, -.2], -1.12, [-.3, .82, .5]], [.05, [-.12, 1.16, -.86], [-.5, .35, -.8], -1.05, [-.28, .8, .56]], [.107, [.08, 1.42, -.9], [-.05, .62, -.78], -.94, [-.3, .84, .64]], [.163, [.29, 1.62, -.82], [.25, .85, -.45], -.8, [-.36, .92, .68]], [.233, [.5, 1.78, -.6], [.42, .88, .1], -.62, [-.44, 1.0, .64]], [.317, [.66, 1.84, -.36], [.5, .62, .6], -.46, [-.5, 1.05, .54]], [.43, [.73, 1.76, -.18], [.42, .35, .84], -.36, [-.5, 1.02, .4]], [.54, [.62, 1.52, -.26], [.3, .82, .45], -.24, [-.44, .98, .12]], [.68, [.34, 1.24, -.42], [-.05, .95, -.05], -.08, [-.34, 1.0, -.22]], [.8, [.12, 1.06, -.42], [-.35, .8, -.4], 0, 'on']],
  // down together, up together, trophy, racquet drop, contact, pronation, finish across the body. Sixth value: where the hitting elbow points.
  // serve: both hands start low together; the ball arm goes out and up while the racquet swings back behind the body, hangs, comes level and stands up into the trophy pose. Feet stay planted and apart until the legs drive
  sv: [[-1.64, [.07, .76, -.3], [.2, -.8, -.5], .95, [.03, .73, -.38], [.32, .98, .12]], [-1.32, [.03, .72, -.22], [.02, -.92, -.38], 1.1, [.06, .73, -.32], [.22, 1.0, .22]], [-1.16, [-.18, .88, .1], [-.5, -.85, .1], 1.22, [.4, .9, -.42], [-.04, 1.12, .3]], [-1.0, [-.42, 1.04, .26], [-.42, -.88, .16], 1.34, [.56, 1.4, -.5], [-.24, 1.28, .33]], [-.84, [-.45, 1.14, .31], [.28, -.94, .16], 1.45, [.42, 1.84, -.54], [-.25, 1.34, .36]], [-.67, [-.35, 1.2, .35], [.82, -.08, .52], 1.54, [.25, 2.0, -.48], [-.28, 1.28, .42]], [-.51, [-.11, 1.3, .36], [.6, .76, .16], 1.52, [.09, 2.07, -.38], [-.24, 1.12, .5]], [-.38, [.02, 1.41, .33], [.14, .98, .02], 1.47, [0, 2.06, -.33], [-.03, 1.12, .54]], [-.3, [.1, 1.5, .27], [-.32, .92, .22], 1.4, [-.05, 1.99, -.31], [.17, 1.25, .54]], [-.23, [.2, 1.56, .18], [-.9, .3, .32], 1.32, [-.12, 1.88, -.34], [.4, 1.38, .5]], [-.19, [.17, 1.6, .2], [-.85, -.42, .35], 1.22, [-.1, 1.68, -.42], [.46, 1.46, .42]], [-.15, [.16, 1.64, .22], [-.35, -.88, .32], 1.1, [-.1, 1.46, -.4], [.5, 1.54, .34]], [-.11, [.18, 1.68, .22], [.12, -.95, .28], .95, [-.12, 1.3, -.34], [.52, 1.64, .24]], [-.07, [.22, 1.8, .18], [.34, -.6, .72], .78, [-.14, 1.22, -.3], [.5, 1.76, .1]], [-.04, [.24, 1.96, .06], [-.05, .22, .97], .62, [-.16, 1.18, -.27], [.46, 1.8, 0]], [-.018, [.22, 2.06, -.1], [-.3, .84, .42], .52, [-.17, 1.16, -.26], [.42, 1.8, -.06]], [0, [.18, 2.1, -.22], [-.46, .87, -.18], .42, [-.18, 1.15, -.25], [.4, 1.76, -.1]], [.03, [.22, 2.08, -.34], [.15, .92, -.38], .28, [-.2, 1.14, -.24], [.42, 1.76, -.14]], [.07, [.36, 1.86, -.6], [.62, .1, -.78], .02, [-.26, 1.1, -.26], [.46, 1.66, -.26]], [.12, [.24, 1.42, -.78], [.36, -.72, -.6], -.32, [-.34, 1.08, -.16], [.46, 1.44, -.44]], [.175, [-.06, 1.04, -.72], [-.3, -.92, -.22], -.6, [-.42, 1.1, -.02], [.34, 1.24, -.56]], [.24, [-.32, .88, -.5], [-.66, -.68, .32], -.76, [-.46, 1.12, .08], [.16, 1.12, -.6]], [.33, [-.42, .86, -.36], [-.72, -.5, .48], -.78, [-.46, 1.1, .08], [.08, 1.06, -.56]], [.44, [-.38, .88, -.38], [-.74, -.4, .3], -.62, [-.4, 1.06, -.02], [.14, 1.02, -.48]], [.6, [-.04, .97, -.5], [-.55, .22, -.72], -.26, [-.14, 1.0, -.42], [.36, .9, -.14]], [.9, [.12, 1.06, -.42], [-.35, .8, -.4], 0, 'on', [.45, .85, .1]]],
  // volleys, from slow motion: a short turn with the racquet head up, a punch out in front stepping across, and the strings stop there. No take-back at all.
  fhv: [[-.8, [.12, 1.06, -.42], [-.35, .8, -.4], 0, 'on'], [-.42, [.36, 1.3, -.3], [.2, .95, .1], .55, [.02, 1.32, -.5]], [-.2, [.5, 1.34, -.18], [.45, .85, .25], .75, [-.24, 1.36, -.44]], [-.07, [.52, 1.24, -.34], [.62, .76, .05], .55, [-.42, 1.34, -.3]], [0, [.46, 1.14, -.52], [.72, .66, -.15], .35, [-.5, 1.3, -.18]], [.1, [.36, 1.06, -.7], [.66, .6, -.42], .18, [-.5, 1.24, -.12]], [.24, [.26, 1.04, -.72], [.4, .78, -.46], .05, [-.42, 1.18, -.16]], [.45, [.16, 1.06, -.56], [-.05, .95, -.3], 0, [-.2, 1.12, -.36]], [.8, [.12, 1.06, -.42], [-.35, .8, -.4], 0, 'on']],
  // on the backhand the free hand cradles the racquet by the shoulder, lets go as it punches, and the arms part to keep the chest side-on
  bhv: [[-.8, [.12, 1.06, -.42], [-.35, .8, -.4], 0, 'on'], [-.42, [-.1, 1.3, -.34], [-.1, .97, .15], -.7, 'on'], [-.2, [-.26, 1.4, -.18], [-.12, .9, .42], -1.05, 'on'], [-.08, [-.28, 1.3, -.34], [-.5, .84, .15], -.95, [-.3, 1.34, -.12]], [0, [-.22, 1.14, -.56], [-.74, .64, -.16], -.8, [-.42, 1.26, .08]], [.1, [-.06, 1.0, -.72], [-.66, .5, -.5], -.66, [-.48, 1.16, .26]], [.26, [.06, .98, -.7], [-.4, .66, -.6], -.5, [-.46, 1.06, .3]], [.48, [.12, 1.04, -.54], [-.3, .85, -.4], -.2, [-.32, 1.02, -.1]], [.8, [.12, 1.06, -.42], [-.35, .8, -.4], 0, 'on']],
  // the lob: down low under the ball, then straight up, and the racquet finishes upright above the head
  fho: [[-.8, [.12, 1.06, -.42], [-.35, .8, -.4], 0, 'on'], [-.55, [.46, 1.24, .06], [.2, .9, .3], 1.15, [.44, 1.36, -.22]], [-.25, [.6, .86, .26], [.6, -.25, .72], 1.25, [.3, 1.25, -.5]], [-.1, [.62, .7, 0], [.6, -.66, .4], .7, [-.2, 1.34, -.36]], [0, [.6, .9, -.42], [.94, -.22, -.15], .25, [-.3, 1.4, -.25]], [.08, [.46, 1.3, -.56], [.5, .8, -.3], .05, [-.34, 1.38, -.2]], [.2, [.3, 1.66, -.44], [.05, .99, .1], -.08, [-.36, 1.32, -.18]], [.38, [.24, 1.72, -.36], [-.1, .95, .3], -.12, [-.34, 1.24, -.22]], [.6, [.2, 1.35, -.42], [-.2, .95, -.1], 0, [-.12, 1.14, -.38]], [.8, [.12, 1.06, -.42], [-.35, .8, -.4], 0, 'on']],
  bho: [[-.8, [.12, 1.06, -.42], [-.35, .8, -.4], 0, 'on'], [-.55, [-.28, 1.14, -.14], [-.14, .96, .15], -1.1, 'on'], [-.37, [-.42, 1.18, .1], [-.06, .93, .35], -1.45, 'on'], [-.22, [-.46, .98, .12], [-.2, .3, .93], -1.45, 'on'], [-.1, [-.42, .7, -.08], [-.45, -.75, .45], -1.15, 'on'], [0, [-.36, .9, -.46], [-.95, -.2, -.2], -.65, 'on'], [.08, [-.24, 1.26, -.6], [-.45, .85, -.25], -.4, 'on'], [.2, [-.1, 1.58, -.5], [-.05, .99, .1], -.2, 'on'], [.38, [-.05, 1.62, -.42], [.1, .95, .3], -.1, 'on'], [.58, [.04, 1.3, -.44], [-.15, .97, 0], 0, 'on'], [.8, [.12, 1.06, -.42], [-.35, .8, -.4], 0, 'on']],
  // the smash: side-on at once, racquet straight up beside the head, the free hand pointing at the ball, legs scissoring, then thrown up at it and down across the body
  sm: [[-1.6, [.1, 1.02, -.44], [-.2, .3, -.93], .75, [-.04, 1.04, -.5], [.42, .95, .05]], [-1.2, [.2, 1.22, -.3], [.05, .95, -.1], .85, [0, 1.3, -.5], [.44, 1.05, .1]], [-.85, [.32, 1.5, .06], [-.05, .98, .05], 1.25, [-.1, 1.72, -.5], [.5, 1.25, .35]], [-.5, [.3, 1.6, .2], [-.2, .95, .1], 1.38, [-.14, 2.0, -.36], [.48, 1.32, .5]], [-.27, [.21, 1.56, .22], [-.2, .92, .06], 1.15, [-.16, 1.86, -.42], [.42, 1.3, .8]], [-.12, [.28, 1.6, .24], [.1, -.95, .28], .55, [-.24, 1.45, -.4], [.5, 1.68, .02]], [-.05, [.26, 1.92, .02], [.42, .12, .8], .2, [-.2, 1.24, -.3], [.44, 1.72, -.12]], [0, [.19, 2.12, -.22], [.03, .98, -.18], -.1, [-.14, 1.16, -.24], [.4, 1.7, -.1]], [.09, [.06, 1.78, -.6], [-.12, .05, -.98], -.5, [-.2, 1.08, -.44], [.45, 1.5, -.2]], [.17, [-.14, 1.3, -.86], [-.35, -.6, -.6], -.72, [-.27, 1.06, -.38], [.42, 1.4, -.34]], [.3, [-.4, .92, -.7], [-.5, -.75, .3], -.85, [-.34, 1.06, -.26], [.42, 1.28, -.42]], [.6, [-.1, 1.0, -.52], [-.4, .6, -.4], -.3, [-.2, 1.1, -.35], [.44, 1.02, -.12]], [.9, [.12, 1.06, -.42], [-.35, .8, -.4], 0, 'on', [.45, .85, .1]]],
}
// Flat: the hand stays level through the ball and ends across the chest. Heavy: from slow motion of the real stroke, the hand falls to the knee, comes up beside the body and whips over the head to finish on the same side.
const level = k => K[k].map(([t, h, r, y, l, e]) => { const u = ss(-.42, -.2, t) * (1 - ss(.45, .75, t)), f = p => [p[0], p[1] + (1.08 - p[1]) * .55 * u, p[2]]; return [t, f(h), t > .02 ? [r[0], r[1] * (1 - .5 * u), r[2]] : r, y, Array.isArray(l) ? l : 'on', ...(e ? [e] : [])] })
K.fhf = level('fh'); K.bhf = level('bh')
K.fhh = [...K.fh.filter(k => k[0] <= 0).map(([t, h, r, y, l, e]) => { const d = ss(-.33, -.18, t) * ss(0, -.06, t); return [t, [h[0] - .05 * d, h[1] - .14 * d, h[2]], r, y, l, e] }),
  [.045, [.6, 1.2, -.68], [.74, .35, -.58], -.16, [-.28, 1.5, -.16], [.52, 1.16, -.3]], [.095, [.48, 1.44, -.82], [.34, .72, -.6], -.42, [-.34, 1.42, -.08], [.46, 1.3, -.54]], [.15, [.36, 1.7, -.74], [0, .98, -.12], -.62, [-.38, 1.32, -.02], [.42, 1.5, -.62]], [.21, [.27, 1.92, -.6], [-.42, .84, .34], -.66, [-.38, 1.24, 0], [.43, 1.66, -.54]],
  // the arm stays in front of the forehead and above it: only the racquet passes over the head
  [.29, [.15, 1.93, -.46], [-.74, .52, .42], -.6, [-.36, 1.18, -.04], [.45, 1.63, -.55]], [.38, [.05, 1.86, -.4], [-.84, .24, .48], -.5, [-.34, 1.14, -.12], [.45, 1.6, -.55]], [.48, [.02, 1.74, -.42], [-.88, .1, .4], -.4, [-.3, 1.12, -.22], [.45, 1.5, -.54]], [.58, [.08, 1.56, -.45], [-.8, .4, .2], -.28, [-.22, 1.12, -.3], [.46, 1.32, -.42]], [.72, [.3, 1.34, -.22], [-.4, .7, .1], -.14, [-.06, 1.1, -.4], [.46, 1.1, 0]], K.fh.at(-1)]
// Cubic Hermite through the keys: speed carries through every pose instead of stopping at each one.
for (const n in K) for (const k of K[n]) { k.on = k[4] === 'on'; k.v = [...k[1], ...k[2], k[3], ...(k.on ? [0, 1, 2].map(i => k[1][i] + k[2][i] * .2) : k[4]), ...(k[5] || [])] }
function key(type, t) {
  const k = K[type], n = k.length; let i = 0
  while (i < n - 2 && t > k[i + 1][0]) i++
  const a = k[i], b = k[i + 1], h = b[0] - a[0], u = min(1, max(0, (t - a[0]) / h)), p = k[i - 1], q = k[i + 2], u2 = u * u, u3 = u2 * u
  const o = a.v.map((x, c) => {
    const y = b.v[c], s = (y - x) / h, m0 = p ? (s * (a[0] - p[0]) + (x - p.v[c]) / (a[0] - p[0]) * h) / (b[0] - p[0]) : 0, m1 = q ? (s * (q[0] - b[0]) + (q.v[c] - y) / (q[0] - b[0]) * h) / (q[0] - a[0]) : 0
    return (2 * u3 - 3 * u2 + 1) * x + (u3 - 2 * u2 + u) * h * m0 + (3 * u2 - 2 * u3) * y + (u3 - u2) * h * m1
  })
  return { hand: V(o[0], o[1], o[2]), rac: V(o[3], o[4], o[5]).normalize(), yaw: o[6], left: V(o[7], o[8], o[9]), elbow: o.length > 10 ? V(o[10], o[11], o[12]) : null, on: a.on && b.on }
}
// Real strokes take their time either side of the hit: stretch the take-back and the finish, leave contact alone.
/** The server's jump: off the ground just before the hit, down again a fifth of a second after it. */
const leap = t => { const u = t + .17, T = .4; return u > 0 && u < T ? 4.905 * u * (T - u) * ss(0, .1, u) * ss(T, T - .07, u) : 0 }
const JUMP = { load: .32, air: .66 }, PUSH = 4.905 * JUMP.air / 1 // half a metre off the ground; the legs leave the ground at the speed they were already pushing
const sink = t => { const T = 2 * .17 / PUSH, u = t - (JUMP.load - T); return t < 0 || t > JUMP.load ? 0 : u < 0 ? .17 * ss(0, JUMP.load - T, t) : .17 * (1 - (u / T) ** 2) }
const calm = t => t < -.2 ? -.2 + (t + .2) * .7 : t > .1 ? .1 + (t - .1) * .7 : t, calmSv = t => t > .1 ? .1 + (t - .1) * .75 : t
const turned = (v, a) => { const x = v.x, c = Math.cos(a), s = Math.sin(a); v.x = x * c + v.z * s; v.z = v.z * c - x * s; return v } // court frame into a body turned by a
/** Three springs that carry a hand or a direction smoothly from pose to pose. */
class Soft { constructor(v) { this.o = [v.x, v.y, v.z].map(x => ({ x, v: 0 })) } to(v, w, dt) { v.x = spring(this.o[0], v.x, w, dt); v.y = spring(this.o[1], v.y, w, dt); v.z = spring(this.o[2], v.z, w, dt); return v } }
const bump = (a, b, c, d, t) => ss(a, b, t) * ss(d, c, t) // rises a->b, falls c->d
export class Actor extends Mover {
  constructor(look, far) {
    super()
    this.h = new Human(look, true); this.h.fine = !far; this.group = this.h.group; this.s = far ? -1 : 1; this.group.rotation.y = far ? Math.PI : 0
    this.m = look.lefty ? -1 : 1; this.one = look.backhand === 'one'; this.x = 0; this.z = 12.4 * this.s; this.vx = this.vz = 0; this.tx = 0; this.tz = this.z; this.max = 6; this.stroke = null
    this.smooth = null; this.tw = 0; this.hv = V(0, 0, 0); this.lastHand = V(0, 0, 0); this.jump = 0; this.look = V(0, 1, 0); this.mood = 0; this.t = 0; this.hop = 9; this.ax = this.az = 0; this.lunge = 0; this.power = .5; this.gait = new Gait(); this.by = null; this.wait = 0; this.stroll = 0; this.spin = 0; this.style = 0; this.gait.place(0, 12.4)
  }
  /** How tall next to the average man on tour. */
  get size() { return this.h.size ?? 1 }
  setLook(l) { this.h.setLook(l); this.m = l.lefty ? -1 : 1; this.one = l.backhand === 'one' }
  place(x, z) { this.x = this.tx = x; this.z = this.tz = z; this.vx = this.vz = this.ax = this.az = 0; this.stroke = null; this.by = null; this.stroll = 0; this.soft = this.eases = this.u = this.wt = this.seen = this.flow = null; this.hv.set(0, 0, 0); this.lv?.set(0, 0, 0); this.h.mem = {}; this.h.cloth?.reset(); this.gait.place(x * this.s * this.m, z * this.s) }
  /** at: seconds until contact; ball: world contact point */
  swing(type, at, ball, dir, power = .55, shot) { const flat = type === 'fh' && shot === 'drive' && power > .8; this.stroke = { type, k: type !== 'sv' && shot === 'volley' ? type + 'v' : shot === 'lob' && (type === 'fh' || type === 'bh' && !this.one) ? type + 'o' : type !== 'sv' && shot === 'drop' ? type + 'd' : type !== 'sv' && (shot === 'slice' || shot === 'chip') ? type + (shot === 'chip' && type === 'bh' ? 'c' : 's') : type === 'bh' && this.one ? 'bh1' : type === 'sv' && !this.serving ? 'sm' : type === 'fh' && shot === 'heavy' ? 'fhh' : type !== 'sv' && shot === 'drive' ? type + 'f' : type, t: -at, ball: ball && V(ball.x, ball.y, ball.z), dir, f: '', plain: shot === 'basic', serve: type === 'sv' && !!this.serving }; const st = this.stroke; st.f = st.k.replace(/^(fh|bh)[fh]$/, '$1'); if (this.m < 0 && !flat && K[st.k + 'l']) st.k += 'l'; this.plan = null; this.moodT = 0; this.power = power }
  /** The same take-back, but the hand has decided on a drop shot, or a lob ('o'). */
  soften(to = 'd') { const st = this.stroke; if (st && st.type !== 'sv' && st.t < -.12 && !/v$/.test(st.f) && !(to === 'o' && st.type === 'bh' && this.one)) st.k = st.f = st.type + to }
  /** Contact is the same whether the ball is hit flat or brushed: only what comes after differs, so it can still change up to there. */
  finish(shot) { const st = this.stroke; if (!st || st.t > .02 || !/^(fh|bh)[fh]?l?$/.test(st.k)) return; const k = st.type === 'fh' && shot === 'heavy' ? 'fhh' : shot === 'drive' ? st.type + 'f' : st.type; st.k = this.m < 0 && K[k + 'l'] ? k + 'l' : k }
  /** Waiting to receive: easy side steps along the baseline, a sway, and the split step, and the racquet turned over in the fingers. */
  ready(dt, roam = true, at = 0) {
    const r = this.rd ??= { t: 0, i: -1 }; r.t += dt; const L = 4.6, i = Math.floor(r.t / L), u = r.t - i * L, x = [.55, -.55, .3, -.5][i % 4]
    if (i !== r.i) { r.i = i; r.hop = 0; if (roam) this.go((at + x * (at ? .5 : 1)) * this.s, this.tz) } if (!r.hop && u > 2.1) { r.hop = 1; this.split() }
    this.h.pose.twirl = i % 2 || i % 4 === 2 ? ss(3.3, 4.3, u) * Math.PI * 2 * (i % 4 === 2 ? -1 : 1) : 0
  }
  /** On the home screen: the side steps and the split step of ready(), and out of every other split step a shadow swing. */
  shadow(dt, at = 0) {
    if (this.stroke) return; this.serving = false; this.ready(dt, true, at); const r = this.rd, w = this.sh ??= { i: 0, at: -1 }
    if (r.i % 2 || !r.hop || w.at === r.i || this.hop < LAND) return; w.at = r.i
    const [type, power, shot] = [['fh', .85, 'heavy'], ['bh', .8], ['fh', .7], ['sv', .9], ['bh', .5, 'slice'], ['fh', .9, 'drive'], ['bh', .85], ['fh', .5, 'volley']][w.i++ % 8]
    this.serving = type === 'sv'; this.h.pose.twirl = 0; this.swing(type, type === 'sv' ? 1.9 : shot === 'volley' ? .5 : .78, null, null, power, shot)
  }
  /** From one way of standing to another: starts gently, ends gently. */
  ease(k, to, w, dt, at = 0) { return spring((this.eases ??= {})[k] ??= { x: at, v: 0 }, to, w, dt) }
  /** Your toss: the ball arm and the racquet go up together into the trophy pose, and wait there, sinking slowly, for you to swing. */
  loadServe(at, ball) { this.swing('sv', at, ball); if (this.stroke) this.stroke.hold = this.stroke.yours = true }
  /** The moment of the serve whose racquet hand is nearest to where yours is now. */
  joins(st, raw) { const h = this.seen.R; let best = 9, at = raw; for (let t = raw; t <= -.5; t += .02) { const k = key(st.k, t).hand, d = abs(k.y - h.y) + .25 * hypot(k.x - h.x, k.z - h.z) + .1 * (t - raw); if (d < best) { best = d; at = t } } return at }
  /** You swung: up and through the ball, which is met in `at` seconds. */
  hitServe(at, ball) { const st = this.stroke; if (!st?.serve) return this.swing('sv', at, ball); st.hold = false; if (st.t < 0) st.rush = { s: 0, at: max(.05, at), from: st.t, v: st.v ?? 1 }; /* the racquet still drops behind the back and comes up through the ball, only quicker */ st.ball = V(ball.x, ball.y, ball.z) }
  /** The little hop every player makes as the other one strikes. */
  split() { if (this.tw > .5 || this.stroke || hypot(this.vx, this.vz) > 1.6) return; this.hop = 0 }
  /** A jump for the fun of it: down into the knees, up, and a heavy landing. */
  jumpUp() { if (!this.stroke && (this.jp ?? 9) > JUMP.load + JUMP.air + .15) this.jp = 0 }
  /** A little hop to the side while waiting, whoever is in charge of the body. */
  skip() { if (this.stroke || this.air > .03 || this.hop < .4) return; this.hop = 0; this.skips = true }
  dribble() { this.dr = 0 }
  /** World position of a ball resting in the fingers of the free hand. */
  tossHand() { const v = this.h.root.localToWorld(this.h.palmSpot()); return { x: v.x, y: v.y, z: v.z } }
  /** Watches each shoe for landings and slides, and tells the court about them. */
  soles(dt) {
    if (!this.onFoot) return
    this.h.root.updateWorldMatrix(true, false)
    for (const n of ['R', 'L']) {
      const b = this.h.bone['foot' + n], o = (this.ft ??= {})[n] ??= { p: V(0, 0, 0), down: true, air: 0, seg: V(0, 0, 0), sl: 0 }, p = this.h.root.localToWorld(b.position.clone())
      const low = p.y - this.h.ankle < .022, v = Math.hypot(p.x - o.p.x, p.z - o.p.z) / dt, fall = (o.p.y - p.y) / dt; if (v > 14) { o.p.copy(p); o.seg.copy(p); o.down = low; continue }
      const f = V(0, 0, -1).applyQuaternion(b.quaternion); if (this.h.root.scale.x < 0) f.x *= -1; f.transformDirection(this.group.matrixWorld); const yaw = Math.atan2(f.x, f.z), at = { x: p.x + f.x * .07, z: p.z + f.z * .07 }
      const ev = { ...at, yaw, right: (n === 'R') === (this.h.root.scale.x > 0), v, speed: hypot(this.vx, this.vz), turn: hypot(this.ax, this.az), fall: max(0, fall) }
      if (low && !o.down) { if (o.air > .06) this.onFoot('land', ev); o.seg.copy(p) } // a new step
      if (low && o.down && v > 1.1) { const d = hypot(p.x - o.seg.x, p.z - o.seg.z); if (d > .05) { this.onFoot('slide', { ...ev, ax: o.seg.x + f.x * .05, az: o.seg.z + f.z * .05, x: p.x + f.x * .05, z: p.z + f.z * .05, first: !o.sl, long: (o.run = (o.sl ? o.run : 0) + d) > .22 && o.run - d <= .22 }); o.sl = 1; o.seg.copy(p) } } else if (low) { if (o.sl) this.onFoot('land', ev); o.sl = 0; o.seg.copy(p) }
      o.air = low ? 0 : o.air + dt; o.down = low; o.p.copy(p)
    }
  }
  /** Where the feet go for this stroke, timed against contact. */
  steps(st, f) {
    // the feet go down where the body will be, not where it was once heading: a swing that begins late finds it still on the way
    const far = hypot(this.tx - this.x, this.tz - this.z), can = hypot(this.vx, this.vz) * (max(0, -st.t) + .16) + (st.t > -.45 ? .04 : 9), part = min(1, can / max(.01, far)), X = (this.x + (this.tx - this.x) * part) * f, Z = (this.z + (this.tz - this.z) * part) * this.s, side = st.type === 'bh' ? -1 : 1, lg = st.lg || 0, back = side > 0 ? 'R' : 'L', front = side > 0 ? 'L' : 'R', c = this.plan = { t: -9 }
    if (st.serve) { // up off the front foot, land inside the court, back leg kicking through
      c.R = [[-.12, .8, X + .3, Z - .4, .3, .72, null, [-.1, .8]]]; c.L = [[-.12, .19, X - .06, Z - .58, .2, .05, null, [.03, .12]]]; return c
    }
    if (st.t > -.45 && hypot(this.vx, this.vz) > 1.8) return c // met on the run: the legs keep running, there is no time to stop and set the feet
    if (st.type === 'sv') { c.R = [[-.55, -.2, X + .16, Z + .3, 1.1]]; c.L = [[-.4, -.12, X - .12, Z - .22, .5]]; return c } // smash: scissor behind the ball
    const cross = st.f === 'bh1' || /^bh[scd]$/.test(st.k) || /v$/.test(st.f), sp = hypot(this.vx, this.vz), sl = this.slides && lg > .25 ? [this.vx * f * .12, this.vz * this.s * .12] : null
    const e = st.t < -.64 ? st.t : -.62, wide = cross ? 0 : .17 * (1 - lg); // time to set up means the outside foot goes down early, and wider
    c[back] = [[e, e + .26, X + side * (.27 + wide + .42 * lg), Z + .1 - .28 * lg, side * 1.25, .05, sl]]
    c[front] = [[e < -.64 ? e + .24 : -.4, e < -.64 ? e + .48 : -.14, X - side * (cross ? -.02 : .14 + .6 * wide + .22 * lg), Z - (st.f === 'bh1' ? .56 : cross ? .46 : .4) + .5 * lg, side * (cross ? .85 : .8), .05]]
    if ((st.f === 'bh' || st.f === 'bh1') && lg < .5) { // step into it: back foot planted, front foot down toward the net before the racquet drops, and the back leg stays behind on its toes, peeling off the ground only as the front leg straightens after the hit
      const s = min(1, 1 - lg * 2), g = st.t < -.68 ? st.t + .22 : -.46, x = st.f === 'bh1' ? .1 : .02
      c[back] = [[e, e + .24, X + side * (.2 + .1 * s + .42 * lg), Z + .08 + .2 * s, side * 1.3, .05, sl], [.05, .44, X + side * .27, Z - .02, side * .6, .1]]
      c[front] = [[g, g + .25, X + side * x, Z - .4 - .12 * s, side * .75, .05]]; c.hold = .42; return c }
    if (/^bh[scd]$/.test(st.f) && lg < .5) { // the cutting backhands: a long step across at the ball, the back leg trailing on its toes; on a drop shot longer still, and then up and in
      const s = min(1, 1 - lg * 2), d = st.f === 'bhd' ? 1 : 0, g = st.t < -.68 ? st.t + .22 : -.44
      c[back] = [[e, e + .24, X - .16 - .42 * lg, Z + .08 + (.06 + .12 * d) * s, -1.3, .05, sl], d ? [.2, .5, X - .2, Z - .3, -.4, .1] : [.26, .58, X - .22, Z - .06, -.6, .08]]
      c[front] = [[g, g + .25, X - (.06 + .1 * d) * s, Z - .42 - .1 * s, -.85, .05]]; c.hold = .42; return c }
    if (lg < .5 && !cross) c[back].push([.07, .36, X + side * .44, Z - .14, side * .22, .08]) // the back leg comes through with the hips
    return c
  }
  update(dt, ballPos, track) {
    this.t += dt
    const left = this.travel(dt), h = this.h, p = h.pose, st = this.stroke, f = this.s * this.m, sp = hypot(this.vx, this.vz), walking = !st && (this.stroll > 0 || (this.amble = !!this.glide && left > (this.amble ? .18 : .6))) // a step or two is a side step, anything longer is a walk
    if (st) { if (st.rush && st.t < 0) { const q = st.rush, u = min(1, (q.s += dt) / q.at), v = u * u; st.t = u >= 1 ? q.s - q.at : min(-1e-5, q.from * (1 + 2 * u) * (1 - u) ** 2 + q.v * q.at * u * (1 - u) ** 2 + q.at * v * (u - 1)); st.v = 1 } else { st.v = st.hold ? min(1 - .55 * ss(-.56, -.34, st.t), max(0, (-.14 - st.t) * 5)) : (st.v ?? 1) + (1 - (st.v ?? 1)) * (1 - exp(-dt * 14)); st.t += dt * st.v } // the wait slows it down and the swing picks it up again, never a jolt in between
      if (st.t > (st.type === 'sv' ? 1.1 : 1.05)) { this.stroke = null; this.plan = null } }
    const was = this.hop; this.hop += dt; const splitNow = was <= HOP.load && this.hop > HOP.load
    const raw = st ? st.t : -9, sv = st?.type === 'sv', t = sv ? calmSv(raw) : calm(raw), late = st ? .016 * ss(-.2, -.07, t) * ss(.14, .04, t) : 0, kf = key(st?.k || 'fh', st ? t + late : -.8) /* the springs arrive a moment late: ask a moment early */, lead = key(st?.k || 'fh', st ? t + .075 : -.8)
    // Jumping is for resting: never while hitting, never on the run. The ground takes over smoothly, so a hop cut short is a landing and not a snap.
    const idle = this.idle = (this.idle ?? 1) + ((!st && sp < 1.6 ? 1 : 0) - (this.idle ?? 1)) * (1 - exp(-dt * (st || sp >= 1.6 ? 22 : 8)))
    // Your own jumps, small or big, lift your player while they wait.
    if (track && track !== this.airT) { const n = track.air || 0, v = this.airT ? (n - this.airV) * 30 : 0; this.airTo = max(0, n + min(.12, max(-.12, v * .06))); if (track.landed && !st && idle > .5) this.hop = LAND; this.airV = n; this.airT = track }
    if (!track) this.airTo = 0
    this.air = (this.air || 0) + ((this.airTo || 0) - (this.air || 0)) * (1 - exp(-dt * 38)); const own = this.tw > .5 && !st?.serve
    // Shown about twice as high as you really went, so that a small hop reads as a leap from the back of the stand. Not through a stroke: there the feet stay on the court.
    this.jp = (this.jp ?? 9) + dt; const mine = own ? min(.95, this.air * (1 + 1.15 * ss(.015, .07, this.air))) * idle : 0, lj = this.jp - JUMP.load, leapt = lj > 0 && lj < JUMP.air ? 4.905 * lj * (JUMP.air - lj) : 0
    if (mine > .05) this.topAir = max(this.topAir || 0, mine); else if (this.topAir && mine < .012) { this.thud = 0; this.thudBy = min(1, this.topAir / .4); this.topAir = 0 } if (leapt) this.flew = true; else if (this.flew) { this.flew = false; this.thud = 0; this.thudBy = 1 }
    this.thud = (this.thud ?? 9) + dt; const crouch = sink(this.jp) + .2 * (this.thudBy || 0) * bump(0, .09, .13, .5, this.thud) + (own && !st ? .3 * min(.2, (this.dipS = (this.dipS || 0) + ((track?.dip || 0) - (this.dipS || 0)) * (1 - exp(-dt * 18)))) * (1 - this.gait.walk) * ss(1.4, .4, sp) : 0) // the ready stance is low already: your own bend only deepens it a touch, and never while the feet are moving
    if (this.hop > .6) this.skips = false
    const jmp = leapt * idle + (own ? mine + (this.skips ? 1.3 * hopLift(this.hop) * idle : 0) : (st?.serve ? leap(raw) : 0) + hopLift(this.hop) * idle)
    if (st && !sv && st.ball && raw < -.3) { const off = abs(st.ball.x - this.tx), far = max(0, off - (st.f === 'fhv' ? .8 : st.f === 'bhv' ? .7 : st.f[0] === 'f' ? 1.12 : .92)) / .6; st.lg = min(1, max(far, ss(.72, .4, st.ball.y) * (/v$/.test(st.f) ? .4 : .75), ss(3.4, 6, sp) * .55)) }
    if (st && !st.go && (raw > -.62 || raw > -.86 && !sv && sp < 1 && hypot(this.tx - this.x, this.tz - this.z) < .3)) { st.go = true; this.steps(st, f) }
    const side = st?.type === 'bh' ? -1 : 1, act = !st || sv ? 0 : bump(-.5, -.16, .16, .6, t), lg = this.lunge = (st?.lg || 0) * act, sw = !sv && st ? bump(-.55, -.24, -.12, .02, t) : 0, svl = sv ? (st.serve ? bump(-1.02, -.62, -.4, -.2, t) * 1.12 : bump(-.95, -.45, -.27, -.04, t)) : 0
    // the server stands side-on, front foot to the post, back foot along the line
    this.rdy = this.ease('rdy', !st && !this.rest && !this.holding && !walking && this.gait.run < .5 ? 1 : 0, 9, dt) // 1: low and waiting
    this.hw = this.ease('hw', this.holding && !st ? 1 : 0, 9, dt); this.dr = (this.dr ?? 9) + dt
    const post = this.holding || st?.serve ? { L: [.13, -.25, .95], R: [-.17, .2, 1.5] } : this.rest ? { R: [.13, .02, .3], L: [-.13, -.02, -.3] } : null
    const deep = st && !sv ? (st.f === 'bh1' ? bump(-.5, -.3, .03, .24, t) : st.f === 'fh' || st.f === 'fho' || st.f === 'bho' ? bump(-.52, -.34, -.14, .02, t) : st.f === 'bh' ? bump(-.52, -.34, -.1, .08, t) : st.f === 'bhs' || st.f === 'bhc' ? .42 * bump(-.5, -.3, .04, .26, t) : st.f === 'bhd' ? .85 * bump(-.48, -.25, .06, .32, t) : st.f === 'fhd' || /v$/.test(st.f) ? bump(-.4, -.08, .22, .55, t) : 0) * (1 - lg) : 0 // sinks into the legs and over the ball, then rises through it
    const cut = st && /^bh[scd]$/.test(st.f), thru = st && !sv ? ss(-.24, .04, t) * ss(.72, .4, t) : 0 // the weight goes from the back foot on to the front one, and the legs straighten
    p.hipX = (sv && st.serve ? .1 * svl : 0) + side * (.05 * act * (1 - thru) - .07 * thru * (1 - lg) + .24 * lg); p.hipZ = (st?.f === 'bh1' ? -.25 * deep : st?.f === 'bh' ? -.1 * deep : .1 * sw) * (1 - thru) - (st?.f === 'bh1' ? .29 : st?.f === 'bh' || cut ? .27 : .17) * thru - .1 * lg - .15 * svl - (sv ? .2 * bump(-.1, .1, .4, .85, t) : 0)
    if (this.plan) this.plan.t = raw
    const G = this.gait.step(dt, { x: this.x * f, z: this.z * this.s, vx: this.vx * f, vz: this.vz * this.s, left, walk: walking, face: this.face, stance: post, calm: this.calm, back: this.by == null && !walking, busy: !st && !this.rest && !this.holding && !walking && !this.calm && this.hop > .6, plan: st ? this.plan : null, split: splitNow, leap: !!st?.serve, tall: sv && st.serve ? ss(-.54, -.34, t) * ss(.7, .4, t) : st && !sv ? act * (1 - lg) * (1 - deep * (st.f === 'bh1' ? .45 : 1)) : 0, low: (st?.f === 'bh1' ? .05 : st?.f === 'bh' ? .07 : .11) * deep + (st && !sv ? (.02 * sw - .015 * act - .012 * thru) * (1 - lg) : 0) + .08 * sw * lg + .2 * lg + (st?.ball && /v$/.test(st.f) ? .2 * ss(1.05, .4, st.ball.y) * act * (1 - lg) : 0) + .03 * act * (sv ? 1 : lg) + .17 * svl - (sv && st.serve ? .085 * ss(-.5, -.3, t) * ss(.62, .3, t) : 0) - .085 * this.hw - (this.rest ? .07 : 0) + .1 * this.rdy - (!sv && st ? .035 * bump(-.04, .05, .1, .3, t) * (1 - lg) : 0), hx: p.hipX, hz: p.hipZ })
    const W = this.wt ??= new Weight(); if (dt > 0) { // every shoe that comes down is felt all the way up
      for (const n of ['R', 'L']) { const air = !!G.f[n].sw; if (W['up' + n] && !air) W.land((.1 + .055 * sp) * (walking ? .75 : 1) + .55 * lg, n === 'R' ? 1 : -1); W['up' + n] = air }
      const fell = ((W.high || 0) - jmp) / dt; if (jmp < .004 && W.high >= .004) W.land(min(1, fell * .5)); W.high = jmp
      if (st?.ball && !sv && raw >= 0 && raw - dt < 0) W.hit(side, this.power)
    }
    const face = G.body.x, hips = G.turn.x - face, X0 = this.x * f, Z0 = this.z * this.s, go = this.ease('go', G.run, 12, dt) * (st ? ss(-.42, -.62, t) + ss(.42, .7, t) : 1), wk = G.walk * (st ? 0 : 1)
    this.group.position.set(this.x, jmp, this.z); this.group.rotation.y = (this.s < 0 ? Math.PI : 0) - face * this.m + this.spin
    this.group.updateMatrixWorld(true)
    const loc = v => h.root.worldToLocal(v.clone())
    const O = this.soft ??= { hand: new Soft(kf.hand), rac: new Aim(kf.rac), left: new Soft(kf.left), hx: { x: 0, v: 0 }, hz: { x: 0, v: 0 }, on: { x: 1, v: 0 }, yaw: { x: 0, v: 0 }, pel: { x: 0, v: 0 }, pit: { x: .15, v: 0 }, rol: { x: 0, v: 0 }, w: 16 }
    p.handR.copy(kf.hand); p.rac.copy(kf.rac); p.handL.copy(kf.left); if (st?.yours && t < -.45) { const from = st.r0 ??= this.seen && this.tw > .3 ? this.joins(st, raw) : raw, k = key(st.k, from + (-.45 - from) * min(1, max(0, (t - (st.t0 ?? raw)) / (-.45 - (st.t0 ?? raw))))); p.handR.copy(k.hand); p.rac.copy(k.rac); kf.elbow = k.elbow } /* the racquet arm joins the motion where yours already is, instead of starting again from below */ if (st?.yours && t < -.51) p.handL.copy(key(st.k, -.8 + .29 * ss(st.t0 ?? raw, -.51, t)).left); /* your tossing arm is already up: it carries on up, and only once */ p.leftOn = kf.on ? (st?.f === 'bh1' ? .27 : .13) : 0; p.elbowR = kf.elbow; let yaw = kf.yaw, pel = st ? lead.yaw * .66 : 0, w = 1
    const breathe = Math.sin(this.t * (2.1 + sp * .5)) * .5
    const srv = sv && st.serve
    let pitch = srv ? (st.yours ? 0 : 1) * bump(-1.75, -1.5, -1.3, -.95, t) - .36 * bump(-.95, -.55, -.16, -.02, t) + .92 * bump(-.03, .17, .36, .72, t) : sv ? -.3 * bump(-.85, -.45, -.2, .0, t) + .52 * bump(-.12, .14, .3, .75, t) : .17 + breathe * .012 - .13 * wk, roll = srv ? -.16 * bump(-.8, -.4, -.2, -.05, t) - .5 * bump(-.24, -.04, .03, .24, t) : sv ? -.3 * bump(-.2, -.03, .05, .4, t) : side * (.07 * act + .22 * lg)
    pitch += .1 * act + .15 * lg + (st?.f === 'bh1' ? .32 : .2) * deep + (st?.f === 'bh' || st?.f === 'bh1' || cut ? .17 * (1 - lg) * bump(-.2, -.05, .07, .34, t) : 0); let swayX = 0
    // waiting on the balls of the feet: weight drifts from side to side
    if (!st && !this.rest && !this.hw && sp < .3) { const k = (1 - wk) * (this.sw = (this.sw ?? 1) + ((this.hop < .75 ? 0 : 1) - (this.sw ?? 1)) * (1 - exp(-dt * 5))), a = this.t * (this.calm ? 2.4 : 2.7), q = Math.sin(a), A = this.calm ? .08 : .075; p.hipX += A * q * k; p.hipZ += A * .4 * Math.sin(a * 2 + .6) * k; roll -= A * .7 * q * k; yaw += A * .9 * q * k; swayX = q * k }
    if (track && !st && !this.hw) p.hipX += max(-.13, min(.13, (track.sway || 0) * .6)) * (1 - wk) // and when you sway, your player does
    // lean into every start and stop, as the body faces
    const wo = W.step(dt, { vx: this.vx * f, vz: this.vz * this.s, face: face + yaw * .5, yaw: O.yaw.x }), loose = this.loose = this.ease('loose', 1 - (st ? ss(-.46, -.12, raw) * ss(.3, .04, raw) : 0), 40, dt, 1); pitch += .1 * go
    // sprinting: racquet low in the hand, arms driving against the legs, shoulders against the hips
    let elL = null; const g = G.g, arms = (q, k) => { p.handR.lerp(V(.27, 1.1 + q * .1 * (q < 0 ? -1 : .2), -.2 - q * -.3), k); p.handL.lerp(V(-.25, 1.12 + q * .1 * (q > 0 ? 1 : -.2), -.2 - q * .3), k) }
    if (go > .01) { arms(g, go * .92); p.rac.lerp(V(.15, .45, -.85), go * .85).normalize(); if (go > .3) p.leftOn = 0; yaw += g * .24 * go; pel -= g * .2 * go }
    // walking: long, loose arms and a hanging racquet
    if (wk > .01) { const zr = -.07 + g * .17, zl = -.05 - g * .25; p.handR.lerp(V(.275, .83 + .6 * zr * zr, zr), wk); p.handL.lerp(V(-.265, .825 + .7 * zl * zl - .1 * min(0, zl), zl), wk); p.rac.lerp(V(-.02, -.66, -.75), wk).normalize(); if (wk > .4) { p.leftOn = 0; p.leftAxis = V(.25, .1, -1).normalize(); p.elbowR = V(.3, 1.12, .16 + zr * .3); elL = V(-.3, 1.12, .16 + zl * .3) } yaw += g * .13 * wk; pel -= g * .13 * wk; roll += G.side * .8 * wk }
    else if (!this.T && !this.rest && this.hw < .01) p.leftAxis = null
    if (this.rest && !st) { p.handR.set(.33, .94, -.14); p.rac.set(.1, -.64, -.76).normalize(); p.handL.set(-.33, .92, -.08); p.leftOn = 0; p.leftAxis = V(.2, .2, -1).normalize(); p.elbowR = V(.31, 1.14, .1); elL = V(-.31, 1.14, .12); p.handR.y = .86; p.handL.set(-.27, .835, -.07); pitch = .02 + breathe * .012 }
    // ready: chest over the toes, both hands together on the grip in front of the hips, racquet tipped up and forward
    const rd = this.ease('both', !st && !this.rest && !this.holding ? 1 : 0, 10, dt) * (1 - go) * (1 - wk) * (st || this.rest ? 0 : 1), give = min(1, hopSink(this.hop) / .058) * (this.hop > LAND ? 1 : 0)
    if (rd > .01) { p.handR.lerp(V(.05 + .02 * swayX, .87 - .025 * give, -.47), rd); p.rac.lerp(V(-.36, .62, -.7), rd).normalize(); if (rd > .5) p.leftOn = .105; pitch += (.26 + .05 * give) * rd
      // side steps: the hands float. They open as the feet spread and gather as they close, a beat late, trail the way you came from, and on a longer shuffle the free hand lets go and balances
      const gap = G.f.R.x - G.f.L.x, sv2 = this.ease('drag', max(-1, min(1, this.vx * f / 3)), 8, dt), beat = this.ease('beat', ss(.25, 1.6, sp) * max(-1, min(1, (gap - .42) / .22)), 13, dt), free = this.ease('free', !st && sp > 2.2 && left > .5 ? 1 : 0, 8, dt), q = rd
      p.handR.x += q * (.035 * beat - .05 * sv2 + .1 * free); p.handR.y += q * (.03 * beat + .035 * free); p.handR.z += q * (.03 * beat + .06 * free); p.rac.x += q * (-.1 * sv2 + .12 * beat); p.rac.y -= q * .1 * beat; p.rac.normalize()
      if (free > .5) p.leftOn = 0
      p.handL.lerp(V(-.3 - .07 * beat - .05 * sv2, .97 + .05 * beat, -.36 + .05 * beat), rd * free); yaw += q * .1 * sv2 + q * .05 * beat; roll += q * .025 * beat }
    if (this.showT > 0) { this.showT -= dt; p.handR.set(.3, 1.2, -.34); p.rac.set(.12, 1, -.06).normalize(); p.twirl = ss(2.3, .8, this.showT) * Math.PI * 2 } // a new racquet, held up to look at
    // before the serve: ball in the free hand out in front of the chest, racquet waiting behind it, a push down for each bounce
    if (this.hw > .01 && !st?.yours) { const q = this.hw, d = bump(0, .16, .24, .55, this.dr); p.handR.lerp(V(.36, .85, .04), q); p.rac.lerp(V(.5, -.3, -.8), q).normalize(); p.handL.lerp(V(.2, .97 - .2 * d, -.47), q); p.leftAxis = V(.75, .1, -.65).normalize(); if (q > .5) p.leftOn = 0; pitch += (.2 + .07 * d) * q; yaw += .95 * q; pel += .8 * q }
    // strokes are written in the court's frame; undo however far the body is turned
    if (st) { const u = face * (1 - go); for (const v of [p.handR, p.handL, p.rac]) turned(v, u); if (p.elbowR) p.elbowR = turned(p.elbowR.clone(), u); yaw -= u; pel -= u }
    if (st?.k === 'fh' && t > -.2 && t < .3) elL = turned(V(-.62, 1.36, -.02), face * (1 - go)) // free arm folds up beside the head, elbow out
    if (srv && t > .02 && !kf.on) elL = turned(V(-.52, 1.18, .1), face * (1 - go)) // the free arm stays clear of the ribs
    if (!kf.on && lg > 0) p.handL.lerp(V(-.62, 1.28, .02), lg * (cut ? .4 : .8)) // free arm flung out for balance
    if (this.mood) { // celebrate or sag between points
      this.mood *= exp(-dt * .45); const c = max(0, this.mood), s = max(0, -this.mood), k = min(1, c * 1.6) * (1 - wk), pump = Math.sin(min(1, (this.moodT = (this.moodT || 0) + dt) * .9 % 1) * Math.PI * 2)
      p.handL.lerp(V(-.27, 1.34 - .09 * pump, -.34), k); if (k > .3) p.leftOn = 0; pitch += s * .24 + k * .05 * pump; w = 1
    }
    // what the free hand is doing: cradling the ball, letting it go, balancing, pumping a fist, or just hanging
    if (sv && raw < -.2) p.leftAxis = V(-.9, .35, .1).normalize() // palm up under the ball
    else if (sv || st && !kf.on) p.leftAxis = V(-.1, .85, -.5).normalize()
    p.shapeL = this.tossing || this.holding && this.hw > .3 && (this.dr < .04 || this.dr > .4) ? 'ball' : this.holding ? 'release' : sv ? raw < -.6 ? 'release' : raw < -.1 ? 'open' : 'relax' : this.mood > .25 ? 'fist' : st && !kf.on ? st.f === 'bhs' || st.f === 'bhc' ? 'relax' : 'open' : null
    { // walking or standing easy: upper arms swing like pendulums, forearms follow a beat later and fold only as the arm comes forward
      const A = this.arms ??= { w: 0, R: { x: 0, v: 0 }, L: { x: 0, v: 0 } }, busy = st || this.hw > .3 || this.showT > 0 || this.mood > .25
      A.w += ((busy ? 0 : max(wk, this.rest ? 1 : 0)) - A.w) * (1 - exp(-dt * (busy ? 14 : 7)))
      const H = p.hang ??= { uaR: V(0, -1, 0), faR: V(0, -1, 0), uaL: V(0, -1, 0), faL: V(0, -1, 0) }; H.w = A.w; H.R = H.L = 1 // R, L: what a gesture leaves of it, arm by arm
      for (const [n, m, q, amp, bend, more, out] of [['R', 1, -g * wk, .2, .34, .1, .15], ['L', -1, g * wk, .34, .24, .2, .13]]) {
        const late = spring(A[n], q, 9, dt), th = .03 + amp * q + breathe * .008, fold = max(.1, bend + more * late + (q > 0 ? .06 * q : 0)), o = out + .02 * breathe
        H['ua' + n].set(m * Math.sin(o), -Math.cos(o) * Math.cos(th), -Math.cos(o) * Math.sin(th)); const f = th + fold, i = o - .16 - .1 * max(0, late) // the forearm hangs a touch inward of the elbow
        H['fa' + n].set(m * Math.sin(i), -Math.cos(i) * Math.cos(f), -Math.cos(i) * Math.sin(f))
      }
    }
    // springs carry the body from pose to pose; they tighten only through the ball
    if (st && !st.began) { st.began = true; st.t0 = raw; if (this.tw > .3 && this.seen) { const q = this.seen, set = (o, x, v) => ['x', 'y', 'z'].forEach((c, i) => { o.o[i].x = x[c]; o.o[i].v = v[c] }); set(O.hand, q.R, this.hv); set(O.left, q.L, this.lv); O.rac.x.copy(q.rac); O.yaw.x = q.yaw; O.pel.x = q.pel } } // a stroke picks your arms up where they are, at the speed they are moving
    const hot = st ? ss(-.34, -.1, raw) * ss(.42, .16, raw) : 0; O.w += ((sv ? st.yours ? 11 + 15 * ss(0, .35, raw - (st.t0 ?? raw)) : 26 : 17) + hot * (st?.rush ? 60 : 95) - O.w) * (1 - exp(-dt * 22))
    O.hand.to(p.handR, O.w, dt); O.rac.to(p.rac, O.w, dt).normalize(); O.left.to(p.handL, max(16, O.w * .7), dt); p.yaw = spring(O.yaw, yaw, 13 + hot * 60, dt); p.pelvisYaw = spring(O.pel, pel, 13 + hot * 50, dt) + hips
    p.pitch = spring(O.pit, pitch, 11 + hot * 16, dt) + wo.lean * (.4 + .6 * loose); p.roll = spring(O.rol, roll, 10 + hot * 16, dt) + wo.tilt * (.4 + .6 * loose); p.face.set(st ? .25 : .7, .1, -.8).normalize(); p.kneeR = p.kneeL = null; p.hipY = G.hipY + .055 * this.hw * ss(.6, .1, sp); p.hipX = spring(O.hx, p.hipX, 12, dt) + G.side; p.hipZ = spring(O.hz, p.hipZ, 12, dt)
    for (const n of ['R', 'L']) { const q = G.f[n], v = turned(V(q.x - X0, 0, q.z - Z0), face).divideScalar(h.size); p['foot' + n].set(v.x, q.y / h.size, v.z); p['toe' + n] = q.toe; p['fy' + n] = q.yaw - face }
    if (p.leftOn) this.onAt = (this.onAt || p.leftOn) + (p.leftOn - (this.onAt || p.leftOn)) * (O.on.x < .05 ? 1 : 1 - exp(-dt * 12)); p.leftW = spring(O.on, p.leftOn ? 1 : 0, 15, dt); p.leftOn = this.onAt || .13; h.dt = dt
    // what the muscles do not hold: gone by the time racquet meets ball, back as soon as it has left
    { const k = loose * (1 - .75 * this.tw), a = k * (this.holding || sv ? .35 : 1), u = p.flex ??= { yaw: 0, pitch: 0, roll: 0 }; u.yaw = wo.twist * k; u.pitch = wo.pitch * k; u.roll = wo.roll * k; p.hipY += wo.dip * loose
      p.handR.x += wo.R[0] * a; p.handR.y += wo.R[1] * a; p.handR.z += wo.R[2] * a; p.handL.x += wo.L[0] * a; p.handL.y += wo.L[1] * a; p.handL.z += wo.L[2] * a; p.rac.x += wo.R[0] * 1.6 * a; p.rac.y += wo.R[1] * a; p.rac.z += wo.R[2] * 1.6 * a; p.rac.normalize() }
    p.hipY -= crouch; p.pitch += crouch * .8
    p.hipY -= own && this.hop < LAND && !this.skips ? 0 : hopSink(this.hop) * (sv ? 0 : 1)
    if (!own && !sv) { const h = this.hop, on = .1 * rd + .3 * ss(HOP.load * .5, HOP.load + .05, h) * ss(LAND, LAND - .06, h) + .1 * ss(HOP.load, LAND, h) * ss(LAND + .22, LAND + .04, h); p.toeR -= on + .1 * max(0, -swayX) * rd; p.toeL -= on + .1 * max(0, swayX) * rd } // up on the balls of the feet, lightest on the foot the weight has left
    if (st && !sv && lg < .5) { const heel = (st.f === 'bh1' || st.f === 'bhd' ? .75 : .5) * bump(cut ? -.3 : -.14, .04, .3, .6, t); p[side > 0 ? 'toeR' : 'toeL'] -= heel } // back heel up, on the toes
    if (sv && st.serve && !own) { const up = .55 * bump(-.42, -.14, -.06, .1, t); p.toeR -= up; p.toeL -= up; p.toeR -= .55 * bump(-.8, -.5, -.3, -.12, t) } // drives up off the toes
    if (jmp > .01 && !own && this.hop > LAND) { const hang = min(jmp, .12); p.toeR -= hang * 3; p.toeL -= hang * 3 }
    const low = spring(this.lowS ??= { x: 0, v: 0 }, act, 15, dt); p.elbowL = elL // your height gives way to the stroke's gradually, never in one frame
    // the webcam body takes over whenever it is visible
    this.tw = spring(this.twS ??= { x: this.tw, v: 0 }, track ? 1 : 0, 13, dt); if (!track && this.tw < .01) this.flow = this.racT = null
    let face3 = null
    if (track) {
      const T = this.T ??= { w: 0, ...Object.fromEntries(Object.entries(track).map(([k, v]) => [k, v?.clone ? v.clone() : v])) }, S = this.Ts ??= {}, now = (this.flow ??= new Glide()).to(track, this.t)
      for (const k of LIMBS) (S[k] ??= new Aim(T[k])).to(T[k].copy(now[k]), k[0] === 't' || k[0] === 's' ? 13 : 30, dt).normalize()
      // hips as before. The shoulders are heavier than they look: quick to turn, slower to fold, slowest to tip, each with a soft end stop
      for (const k of TURNS) { const [w, top, end] = { hipYaw: [16, 99, 9], yaw: [15, 11, 1.28], pitch: [11, 4, .46], roll: [9, 3, .38] }[k]; T[k] = chase(S[k] ??= { x: now[k], v: 0 }, ease(now[k], end, .7), w, top, dt) }
      face3 = now.look
      T.legs = track.legs; T.hands = track.hands; if (track.grip) (this.gripD ??= track.grip.clone()).lerp(track.grip, 1 - exp(-dt * 16)).normalize(); this.gripW = this.ease('grip', track.grip ? 1 : 0, 13, dt) // lost for a picture or two, it does not snap back
    }
    // through the ball your swing is given a professional's shape; everything before and after it is yours. A one-hander is also carried all the way to its finish: at home, few arms swing that far
    this.style = spring(this.styleS ??= { x: this.style, v: 0 }, (st ? st.serve ? .92 * ss(.8, .3, raw) : max((st.plain ? .2 : .6) * bump(-.3, -.05, .34, .8, raw), (st.f === 'bh1' || st.k === 'fhh' || st.k === 'fhhl') && !st.plain ? .88 * bump(-.05, .14, .55, 1, raw) : 0) : 0), 20, dt)
    const T = this.T; p.track = null
    if (T && this.tw > .01) {
      const w = T.w = this.tw * (1 - this.style) * (1 - wk) * (1 - .6 * go), own1 = w * (1 - this.hw), mx = (a, b) => a + (b - a) * w
      // about to serve, the feet are planted side-on: the hips and chest stay over them and only the arms are yours, swung round with the chest so they stay in front of it. Walking is the player's own.
      const by = (p.yaw - T.yaw) * this.hw, mb = (a, b) => a + (b - a) * own1; if (by) { const C = this.Tc ??= {}; Object.assign(C, T); for (const k of ['uaR', 'faR', 'uaL', 'faL']) C[k] = turned(T[k].clone(), -by); p.track = C } else p.track = T
      p.yaw = mb(p.yaw, T.yaw); p.pitch = mb(p.pitch, T.pitch) + (w - own1) * .25 * (T.pitch - .1); p.roll = mb(p.roll, T.roll); p.pelvisYaw = mb(p.pelvisYaw, T.hipYaw + hips); this.two = this.ease('two', !this.holding && !st?.serve && T.hands < (this.two > .5 ? .26 : .18) ? 1 : 0, 17, dt); p.leftW = mx(p.leftW, this.two) * (1 - this.hw) // both hands together means both hands on the handle
      const v = this.hv.clone().multiplyScalar(-.055), fast = min(1, this.hv.length() / 4)
      const mine = T.faR.clone().multiplyScalar(.8).add(V(-.1, .75 * (1 - fast), -.25 * (1 - fast))).add(v).normalize(); if (this.gripD) arc(mine, this.gripD, .55 * this.gripW * (1 - .4 * fast)); if (!st?.serve) arc(mine, (this.one ? V(.1, .85, .48) : V(-.05, .95, .3)).normalize(), .85 * this.two * ss(.04, .42, -T.yaw) * (1 - ss(1, 2.6, -this.hv.z))) // turned for a backhand, two hands on it, the racquet head stays up until the hands start forward
      arc(p.rac, (this.racT ??= new Aim(mine)).to(mine, 34, dt), w)
      p.leftAxis = V(.2, .9, -.3).normalize()
      const fk = ss(.2, .7, fast) * w; if (fk > 0) p.face.lerp(this.hv.clone().normalize(), fk).normalize()
      this.lg = this.ease('lg', T.legs ? 1 : 0, 10, dt); const lw = this.lg * own1 * (1 - ss(.5, 1.4, sp)) * (1 - low)
      if (lw > .01) {
        const R = T.thR.clone().multiplyScalar(.435).addScaledVector(T.snR, .426), Lg = T.thL.clone().multiplyScalar(.435).addScaledVector(T.snL, .426), hip = min(.93 - .11 * (this.rdy || 0), max(-R.y, -Lg.y) + .09), px = (R.x + Lg.x) / 2, pz = (R.z + Lg.z) / 2
        p.hipY += (hip - p.hipY) * lw
        for (const [n, g, th, s] of [['R', R, T.thR, 1], ['L', Lg, T.thL, -1]]) {
          const w = .095 * s + .13 * Math.tanh((g.x - px) / .13), to = V(s * max(s * w, .19 * (this.rdy || 0)), max(0, hip + g.y - .09), g.z - pz), k = (this.keep ??= {})[n] ??= { at: to.clone(), o: new Soft(to), on: false }, d = to.distanceTo(k.at); if (to.y < .04) to.y = 0
          if (d > .06 || k.on) { k.at.copy(to); k.on = d > .008 || to.y > .03 } p['foot' + n].lerp(k.o.to(k.at.clone(), 16, dt), lw)
          p['knee' + n] = V(s * .095, hip - .03, 0).addScaledVector(th, .435).lerp(V(s * .2, .5, -1), max(1 - lw, .7 * (this.rdy || 0))); if (jmp > .02) { const q = p['knee' + n], m = .095 + .16; q.x = max(-m, min(m, q.x)) }
        }
      }
    }
    { const k = ss(.1, .45, jmp) * (st ? .35 : 1); if (k > 0) for (const n of ['R', 'L']) { p['foot' + n].y += .2 * k; p['foot' + n].z += (n === 'R' ? .2 : .1) * k } } // heels come up behind on the way over the top
    if (own && jmp > .02) { const hang = min(jmp, .16); p.toeR = min(p.toeR, -hang * 4); p.toeL = min(p.toeL, -hang * 4) }
    p.magnet = p.aimed = 0
    if (st?.ball) {
      const hold = this.tw > .5
      p.magnet = hold && !sv ? ss(-.32, -.05, st.t) * ss(.13, .02, st.t) : ss(sv ? -.09 : -.17, -.005, st.t) * ss(.13, .01, st.t); p.aimed = ss(sv ? -.035 : -.13, 0, st.t) * ss(sv ? .06 : .1, .005, st.t) // the arm may start reaching early; the racquet head still lags behind it until the end
      p.ballAt = loc(st.ball); p.hitDir = turned(V((st.dir?.x || 0) * f, .05, -1).normalize(), face)
    } else p.ballAt = null
    // eyes stay on the contact point for a beat after the strike
    if (st?.ball && raw > -.03 && raw < .16) this.look.lerp(st.ball, 1 - exp(-dt * 20)); else if (wk > .4) { const v = max(.3, sp); this.look.lerp(V(this.x + this.vx / v * 6, 1.25, this.z + this.vz / v * 6), 1 - exp(-dt * 5)) } // walkers look where they are going
    else if (!st && !this.holding && ballPos.y < .4 && hypot(ballPos.x - this.x, ballPos.z - this.z) < 3) this.look.lerp(V(this.x * .4, 1.45, -this.z), 1 - exp(-dt * 5)) // a dead ball at your feet is not worth staring at
    else this.look.lerp(V(ballPos.x, ballPos.y, ballPos.z), 1 - exp(-dt * 13))
    h.smile(spring(this.grin ??= { x: 0, v: 0 }, this.smile || 0, 5, dt)) // a face changes slower than a hand
    if (this.gaze) this.look.lerp(this.gaze, 1 - exp(-dt * 7))
    // turn your head and your player's head goes with it, on top of watching the ball; through a stroke the eyes belong to the ball
    p.glance = (this.glance ??= new Glance()).to(dt, face3, (1 - wk) * (st ? .25 : 1) * (this.serving || this.holding ? .7 : 1))
    p.look.copy(loc(this.look)); this.habit?.(p, loc); this.extra?.(p, loc, dt)
    h.apply(); h.billow(dt)
    if (dt > 0) this.soles(dt)
    if (dt > 0) this.hv.lerp(h.P.R.clone().sub(this.lastHand).divideScalar(dt), .4); this.lastHand.copy(h.P.R)
    if (dt > 0) { const q = this.seen ??= { R: V(0, 0, 0), L: h.P.L.clone(), rac: V(0, 1, 0) }; (this.lv ??= V(0, 0, 0)).lerp(h.P.L.clone().sub(q.L).divideScalar(dt), .4); q.R.copy(h.P.R); q.L.copy(h.P.L); q.rac.copy(p.rac); q.yaw = p.yaw; q.pel = p.pelvisYaw - hips }
  }
}
