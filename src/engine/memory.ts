/**
 * The memory model. A memory here is not one number, it is a spread of possibilities: for every fact,
 * how likely is each (kind of memory, how hard the fact is, how durable it is)? Each answer reweights
 * that spread by Bayes' rule, then moves it. Same maths as training/memory/belief.py, checked against it in tests.
 */
export interface Kind { alpha: number; mu_p: number; sd_p: number; mu_f: number; sd_f: number; gain: number; sat: number; space: number; dspread: number; noise: number; lapse: number; keep: number; dlapse: number; weight: number }
export interface Fit { grid: { n: number; lo: number; hi: number }; difficulty: number[]; kinds: Kind[] }

const HARD = [-1, 0, 1], SPREAD = [[-Math.sqrt(3), 1 / 6], [0, 2 / 3], [Math.sqrt(3), 1 / 6]], SLIP = 0.01;
export const DAY = 864e5;

export class Model {
  N: number; g: Float64Array; step: number;
  private F: number[];
  constructor(public fit: Fit) { const { n, lo, hi } = fit.grid; this.N = n; this.step = (hi - lo) / (n - 1); this.g = Float64Array.from({ length: n }, (_, i) => lo + this.step * i); this.F = fit.kinds.map((k) => Math.exp(-Math.log(0.9) / k.alpha) - 1); }

  /** Chance of recalling after t days, for one kind of memory and one durability cell. */
  private recall(k: number, i: number, t: number) { return Math.exp(-this.fit.kinds[k].alpha * Math.log1p(this.F[k] * t * Math.exp(-this.g[i]))); }

  /** The spread after meeting a fact for the first time. */
  first(k: number, passed: boolean): Float64Array {
    const K = this.fit.kinds[k], b = new Float64Array(3 * this.N), lean = passed ? [1.2, 1, 0.8] : [0.7, 1, 1.3], w = this.fit.difficulty.map((x, d) => x * lean[d]), ws = w[0] + w[1] + w[2];
    for (let d = 0; d < 3; d++) { const mu = (passed ? K.mu_p : K.mu_f) - 0.5 * K.dspread * HARD[d], sd = passed ? K.sd_p : K.sd_f; let s = 0; for (let i = 0; i < this.N; i++) s += b[d * this.N + i] = Math.exp(-0.5 * ((this.g[i] - mu) / sd) ** 2) + 1e-12; for (let i = 0; i < this.N; i++) b[d * this.N + i] *= w[d] / ws / s; }
    return b;
  }
  chance(k: number, b: Float64Array, t: number) { let p = 0; for (let i = 0; i < this.N; i++) p += (b[i] + b[this.N + i] + b[2 * this.N + i]) * this.recall(k, i, t); return p * (1 - SLIP); }

  /** One question answered: y is 1 or 0. Or pass undefined for "a visit happens, outcome not known yet", which keeps both futures in the spread. */
  after(k: number, b: Float64Array, t: number, y?: 0 | 1): { p: number; b: Float64Array } {
    const K = this.fit.kinds[k], N = this.N, out = new Float64Array(3 * N), { lo } = this.fit.grid; let p = 0; for (let i = 0; i < N; i++) p += (b[i] + b[N + i] + b[2 * N + i]) * this.recall(k, i, t) * (1 - SLIP);
    const push = (d: number, m: number, to: number) => { for (const [z, q] of SPREAD) { const x = Math.min(N - 1 - 1e-4, Math.max(0, (to + z * K.noise - lo) / this.step)), j = Math.floor(x), w = x - j; out[d * N + j] += m * q * (1 - w); out[d * N + j + 1] += m * q * w; } };
    for (let d = 0; d < 3; d++) for (let i = 0; i < N; i++) {
      const m = b[d * N + i]; if (m < 1e-14) continue; const R = this.recall(k, i, t), pr = (1 - SLIP) * R, g = this.g[i];
      const up = g + Math.log1p(Math.exp(K.gain - K.dspread * HARD[d] - K.sat * g) * Math.expm1(K.space * (1 - R))), down = Math.min(K.lapse - K.dlapse * HARD[d] + K.keep * g, g);
      if (y !== 0) push(d, m * pr / (y === 1 ? p : 1), up); if (y !== 1) push(d, m * (1 - pr) / (y === 0 ? 1 - p : 1), down);
    }
    return { p, b: out };
  }
}

export interface Answer { id: string; at: number; ok: boolean }
interface Fact { b: Float64Array[]; last: number }

/** One person's memory of one walk. Every fact shares what the others reveal about which kind of memory this person has. */
export class Memory {
  facts = new Map<string, Fact>(); log: number[]; answers: Answer[] = [];
  constructor(public m: Model) { this.log = m.fit.kinds.map((k) => Math.log(k.weight)); }
  get kinds() { const top = Math.max(...this.log), e = this.log.map((x) => Math.exp(x - top)), s = e.reduce((a, b) => a + b, 0); return e.map((x) => x / s); }
  answer(id: string, ok: boolean, at = Date.now()) {
    this.answers.push({ id, at, ok }); const f = this.facts.get(id), y = ok ? 1 : 0;
    if (!f) { this.facts.set(id, { b: this.log.map((_, k) => this.m.first(k, ok)), last: at }); return; }
    const t = Math.max(0, at - f.last) / DAY; f.b = f.b.map((b, k) => { const r = this.m.after(k, b, t, y); this.log[k] += Math.log(Math.max(1e-4, y ? r.p : 1 - r.p)); return r.b; }); f.last = at;
  }
  /** Chance of remembering this fact at a moment. Facts never tested are treated as met once, today. */
  chance(id: string, at = Date.now()) { const f = this.facts.get(id); if (!f) return 0; const w = this.kinds, t = Math.max(0, at - f.last) / DAY; return f.b.reduce((s, b, k) => s + w[k] * this.m.chance(k, b, t), 0); }
  /** What happens to these facts over the coming days, if you come back on the given days. Returns a function of day. */
  future(ids: string[], visits: number[], now = Date.now()) {
    const w = this.kinds, stops = [...visits].sort((a, b) => a - b), rows = ids.map((id) => {
      const f = this.facts.get(id) ?? { b: w.map((_, k) => this.m.first(k, true)), last: now }; const steps = [{ from: -Math.max(0, now - f.last) / DAY, b: f.b }];
      for (const v of stops) { const s = steps[steps.length - 1]; steps.push({ from: v, b: s.b.map((b, k) => this.m.after(k, b, v - s.from).b) }); } return steps;
    });
    return (day: number) => rows.map((steps) => { let s = steps[0]; for (const q of steps) if (q.from <= day) s = q; return s.b.reduce((a, b, k) => a + w[k] * this.m.chance(k, b, day - s.from), 0); });
  }
}
