// side 0 is the player, side 1 the opponent
const PTS = ['0', '15', '30', '40']
export class Score {
  constructor({ mode = 'short', first = 0 } = {}) {
    this.mode = mode
    this.target = mode === 'full' ? 6 : mode === 'short' ? 3 : 0
    this.games = [0, 0]; this.pts = [0, 0]
    this.first = first; this.server = first
    this.tb = mode === 'tiebreak'; this.winner = null
  }
  get total() { return this.pts[0] + this.pts[1] }
  /** true: serve from the right (deuce) side */
  get deuceSide() { return this.total % 2 === 0 }
  point(w) {
    if (this.winner !== null) return { match: true }
    const l = 1 - w
    this.pts[w]++
    const need = this.tb ? 7 : 4
    if (this.pts[w] >= need && this.pts[w] - this.pts[l] >= 2) {
      this.games[w]++
      const wasTb = this.tb
      if (!wasTb) this.first = 1 - this.first
      this.final = wasTb ? [...this.pts] : null
      this.pts = [0, 0]; this.server = this.first; this.tb = false
      const g = this.games, lead = g[w] - g[l]
      if (wasTb || (g[w] >= this.target && lead >= 2)) { this.winner = w; return { game: true, match: true } }
      if (g[0] === this.target && g[1] === this.target) this.tb = true
      return { game: true }
    }
    if (this.tb) this.server = Math.floor((this.total + 1) / 2) % 2 ? 1 - this.first : this.first
    return {}
  }
  label(s) {
    if (this.tb) return String(this.pts[s])
    const a = this.pts[s], b = this.pts[1 - s]
    if (a >= 3 && b >= 3) return a > b ? 'AD' : '40'
    return PTS[a]
  }
  /** Would the next point to `s` win the match? */
  matchPoint(s) {
    if (this.winner !== null) return false
    const c = Object.assign(new Score(), structuredClone({ ...this }))
    return !!c.point(s).match
  }
}
const WORDS = {
  en: { n: ['love', 'fifteen', 'thirty', 'forty'], all: 'all', deuce: 'Deuce', adv: n => `Advantage, ${n}`, game: n => `Game, ${n}`, match: n => `Game, set and match, ${n}` },
  fr: { n: ['zéro', 'quinze', 'trente', 'quarante'], all: 'partout', deuce: 'Égalité', adv: n => `Avantage, ${n}`, game: n => `Jeu, ${n}`, match: n => `Jeu, set et match, ${n}` },
}
export function announce(score, res, w, names, lang) {
  const W = WORDS[lang] || WORDS.en
  if (res.match) return W.match(names[w])
  if (res.game) return W.game(names[w])
  const s = score.server, [a, b] = [score.pts[s], score.pts[1 - s]]
  if (score.tb) return a === b ? `${a} ${W.all}` : a > b ? `${a}, ${b}, ${names[s]}` : `${b}, ${a}, ${names[1 - s]}`
  if (a >= 3 && b >= 3) return a === b ? W.deuce : W.adv(names[a > b ? s : 1 - s])
  return a === b ? `${W.n[a]} ${W.all}` : `${W.n[a]}, ${W.n[b]}`
}
