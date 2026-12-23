/** Records a carving as strokes, then cuts it into a height map the wall shader can light. */
export type P = [number, number];
interface Stroke { p: P[]; w: number; d: number; fill?: boolean; closed?: boolean; taper?: boolean }

export function rng(seed: number) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

const TAU = Math.PI * 2;

export class Pen {
  strokes: Stroke[] = [];
  text: { s: string; x: number; y: number; size: number; font?: string }[] = [];
  r: () => number;
  constructor(seed = 1, public wobble = 0.35) { this.r = rng(seed); }
  rand(a: number, b: number) { return a + (b - a) * this.r(); }

  /** Straight segments between points, with a little of the hand in them. */
  line(p: P[], w = 2, d = 1) { this.strokes.push({ p: this.shake(dense(p, 2)), w, d }); return this; }
  /** Smooth curve through the points. */
  curve(p: P[], w = 2, d = 1, closed = false) { this.strokes.push({ p: this.shake(smooth(p, closed)), w, d, closed }); return this; }
  /** Rubbed-in pigment inside a smooth outline. */
  fill(p: P[], d = 0.6, sharp = false) { this.strokes.push({ p: sharp ? p : smooth(p, true), w: 0, d, fill: true }); return this; }
  arc(x: number, y: number, r: number, a0 = 0, a1 = TAU, w = 2, ry = r, rot = 0, d = 1) {
    const n = Math.max(6, Math.ceil((Math.abs(a1 - a0) * r) / 2)), p: P[] = [], c = Math.cos(rot), s = Math.sin(rot);
    for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n, u = Math.cos(a) * r, v = Math.sin(a) * ry; p.push([x + u * c - v * s, y + u * s + v * c]); }
    this.strokes.push({ p: this.shake(p), w, d }); return this;
  }
  ring(x: number, y: number, r: number, w = 2, d = 1) { return this.arc(x, y, r, -1.3, TAU - 1.3, w, r, 0, d); }
  dot(x: number, y: number, r = 1.4, d = 1) { this.strokes.push({ p: [[x, y], [x + 0.01, y]], w: r * 2, d }); return this; }
  disc(x: number, y: number, r: number, d = 0.6) { const p: P[] = []; for (let i = 0; i < 24; i++) p.push([x + r * Math.cos((i / 24) * TAU), y + r * Math.sin((i / 24) * TAU)]); this.strokes.push({ p, w: 0, d, fill: true }); return this; }
  word(s: string, x: number, y: number, size: number, font?: string) { this.text.push({ s, x, y, size, font }); return this; }

  private shake(p: P[]): P[] {
    if (!this.wobble) return p; let a = 0, b = 0; const k = this.wobble;
    return p.map(([x, y]) => { a = a * 0.8 + (this.r() - 0.5) * k; b = b * 0.8 + (this.r() - 0.5) * k; return [x + a, y + b] as P; });
  }
}

function dense(p: P[], step: number): P[] {
  const o: P[] = [p[0]];
  for (let i = 1; i < p.length; i++) { const [x0, y0] = p[i - 1], [x1, y1] = p[i], n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / step)); for (let k = 1; k <= n; k++) o.push([x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n]); }
  return o;
}
function smooth(p: P[], closed: boolean): P[] {
  const n = p.length; if (n < 3) return dense(p, 2); const o: P[] = [], at = (i: number) => (closed ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))]);
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), k = Math.max(3, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 1.6));
    for (let j = 0; j < k; j++) { const t = j / k, t2 = t * t, t3 = t2 * t; o.push([0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3)) as P); }
  }
  o.push(closed ? o[0] : p[n - 1]); return o;
}

export const SERIF = '"Alegreya SC", Georgia, serif';

/**
 * Cut the carving into a square canvas. Red is groove depth, green is when each spot gets cut
 * (so the shader can carve it stroke by stroke), blue is rubbed-in pigment.
 */
export function cut(pen: Pen, size: number, canvas: HTMLCanvasElement | OffscreenCanvas) {
  canvas.width = canvas.height = size; const g = canvas.getContext("2d", { willReadFrequently: false }) as CanvasRenderingContext2D, k = size / 100;
  g.fillStyle = "#000"; g.fillRect(0, 0, size, size); g.globalCompositeOperation = "lighten"; g.lineCap = g.lineJoin = "round";
  const len = pen.strokes.map((s) => (s.fill ? 12 : s.p.reduce((a, q, i) => (i ? a + Math.hypot(q[0] - s.p[i - 1][0], q[1] - s.p[i - 1][1]) : 1.5), 0)));
  const total = len.reduce((a, b) => a + b, 0) + pen.text.reduce((a, t) => a + t.s.length * 14, 0) || 1; let at = 0;
  const path = (p: P[], a = 0, b = p.length) => { g.beginPath(); for (let i = a; i < b; i++) i === a ? g.moveTo(p[i][0] * k, p[i][1] * k) : g.lineTo(p[i][0] * k, p[i][1] * k); };
  const G = (t: number) => Math.round(18 + 237 * Math.min(1, t));
  pen.strokes.forEach((s, i) => {
    if (s.fill) {
      path(s.p); g.closePath(); g.fillStyle = `rgb(0,${G((at + len[i]) / total)},${Math.round(255 * s.d)})`; g.fill();
    } else {
      const n = s.p.length, chunk = Math.max(1, Math.ceil(n / Math.max(1, Math.ceil(len[i] / 3))));   // timing, in short pieces
      g.lineWidth = Math.max(2, (s.w + 3) * k);
      for (let a = 0; a < n - 1; a += chunk) { path(s.p, a, Math.min(n, a + chunk + 1)); g.strokeStyle = `rgb(0,${G((at + (len[i] * a) / n) / total)},0)`; g.stroke(); }
      for (const [f, v] of [[1.9, 0.2], [1.45, 0.42], [1.05, 0.7], [0.6, 1]] as const) { path(s.p); g.lineWidth = Math.max(1, s.w * f * k); g.strokeStyle = `rgb(${Math.round(255 * v * s.d)},0,0)`; g.stroke(); }
    }
    at += len[i];
  });
  for (const t of pen.text) {
    g.font = `700 ${t.size * k}px ${t.font ?? SERIF}`; g.textAlign = "center"; g.textBaseline = "middle"; const w = g.measureText(t.s).width, n = t.s.length || 1;
    const grad = g.createLinearGradient(t.x * k - w / 2, 0, t.x * k + w / 2, 0); grad.addColorStop(0, `rgb(0,${G(at / total)},0)`); at += n * 14; grad.addColorStop(1, `rgb(0,${G(at / total)},0)`);
    g.fillStyle = grad; g.fillRect(t.x * k - w / 2 - 4 * k, (t.y - t.size * 0.62) * k, w + 8 * k, t.size * 1.24 * k);
    for (const [f, v] of [[0.09, 0.22], [0.055, 0.45], [0.025, 0.72]] as const) { g.lineWidth = t.size * f * k; g.strokeStyle = `rgb(${Math.round(255 * v)},0,0)`; g.strokeText(t.s, t.x * k, t.y * k); }
    g.fillStyle = "rgb(255,0,0)"; g.fillText(t.s, t.x * k, t.y * k);
  }
  g.globalCompositeOperation = "source-over";
}
