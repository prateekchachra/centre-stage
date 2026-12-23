// The commentary box. Short reactions, chosen to fit what just happened and never repeated until the rest have had a turn.
export const LINES = {
  winner: ['Oh my word!', 'How did he do that?', 'Shut the front door!', 'Are you kidding me?', 'Oh, that is outrageous!', 'You cannot teach that!', 'Take a bow!', 'That is ridiculous!', 'Where did that come from?', 'Unbelievable! Absolutely unbelievable!', 'Oh, that is delicious.', 'Somebody call the fire brigade!', 'That has painted the line!', 'Goodness gracious me!', 'What a shot! What a shot!', 'That is pure theatre!', 'Pick that one out!', 'Oh, stop it!', 'No, no, no. You cannot do that!', 'Frame it and hang it in a museum!', 'I have run out of words.', 'That looked easy. It is not easy.', 'Wow. Just wow.', 'Absolutely laser-guided!'],
  power: ['Boom!', 'That has taken the cover off the ball!', 'Good luck getting that back!', 'That was an absolute missile!', 'Thunderous!', 'Crushed it!'],
  drop: ['Oh, the touch!', 'Soft hands. So soft.', 'Cheeky! Very cheeky!', 'That is the rug, pulled clean away!', 'Like landing a butterfly on a pillow.'],
  smash: ['Put away with interest!', 'That one is in orbit!', 'See you later!', 'No mercy!'],
  ace: ['Ace! Did anybody see it?', 'Bang! No reply!', 'Unreturnable.', 'That is a rocket!', 'Straight past. Goodbye!', 'Nobody moved!'],
  rally: ['What a rally! Catch your breath, everybody.', 'I need to sit down after that one.', 'You will not see a better point this year!', 'They have left everything out there!', 'The crowd are on their feet, and so am I!', 'This is why we love this sport!'],
  net: ['Oh, the net says no.', 'That was there for the taking.', 'Heartbreak on the tape.', 'That is one to have back.'],
  out: ['Just too much on it.', 'Oh, so close!', 'Went for it. You have to admire that.', 'Too long, and everybody knows it.', 'A little greedy there.'],
  double: ['Oh dear. A gift.', 'You do not want to do that, not here.', 'The nerves are showing.'],
  match: ['What a match! What a champion!', 'They will be talking about this one for years!', 'Remember where you were for this!'],
}
/** Which kind of line suits a point, or null to stay quiet. e: { why, shot, rally, kmh, big } */
export function kindOf(e, random = Math.random) {
  if (e.match) return 'match'
  if (e.rally >= 9) return 'rally'
  if (e.why === 'ace') return 'ace'
  if (e.why === 'winner') return e.shot === 'drop' ? 'drop' : e.shot === 'smash' ? 'smash' : e.kmh > 135 && random() < .5 ? 'power' : 'winner'
  if (LINES[e.why]) return random() < (e.big || e.rally >= 5 ? .7 : .3) ? e.why : null
  return null
}
/** Fits a line to the player it is about. */
export const spoken = (t, title) => title === 'Mr' ? t : t.replace(/\bhe\b/g, title === 'Ms' ? 'she' : 'they')
export class Commentary {
  constructor(random = Math.random) { this.random = random; this.left = {} }
  /** `title` is the hitter's: Mr, Ms or nothing. A line for this point, or null. Every line of a kind is used once before any comes back. */
  point(e) {
    const k = kindOf(e, this.random); if (!k) return null
    let l = this.left[k]; if (!l?.length) { const last = this.last; l = this.left[k] = [...LINES[k]].filter(t => t !== last || LINES[k].length < 2) }
    this.last = l.splice(this.random() * l.length | 0, 1)[0]; return spoken(this.last, e.title)
  }
}
