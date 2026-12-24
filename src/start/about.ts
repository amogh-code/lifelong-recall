import "./site"; import "./pages.css";
import { calm, cells, idx, later, Stage, Heavy } from "./stage";
import { rng } from "../world/pen";
const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;

// ---------- 100 pebbles learned as lists, 100 linked into a story. 13 and 93 stay up (Bower and Clark, 1969) ----------
const KEEP = [13, 93], cv = $<HTMLCanvasElement>("#fall"), g = cv.getContext("2d")!, button = $<HTMLButtonElement>("#shake"), note = $(".ask-back small"), nums = [...document.querySelectorAll<HTMLElement>("[data-n]")];
interface Peb { side: number; hx: number; hy: number; x: number; y: number; vx: number; vy: number; a: number; w: number; stays: boolean; wait: number; art: number; free: boolean; rest: boolean; hot: number }
const pebs: Peb[] = []; let W = 0, H = 0, R = 8, raf = 0, last = 0, t0 = -1, down = false, sprites: HTMLCanvasElement[] = [], split = false;
{ const r = rng(11); for (let s = 0; s < 2; s++) { const order = Array.from({ length: 100 }, (_, i) => i).map((i) => [r(), i]).sort((a, b) => a[0] - b[0]).map((q) => q[1]); for (let i = 0; i < 100; i++) pebs.push({ side: s, hx: 0, hy: 0, x: 0, y: 0, vx: 0, vy: 0, a: r() * 6, w: 0, stays: order.indexOf(i) < KEEP[s], wait: r() * 1.5, art: Math.floor(r() * 6), free: false, rest: false, hot: 0 }); } }
function paintStones(d: number) {
  const r = rng(4); sprites = Array.from({ length: 12 }, (_, k) => { const c = document.createElement("canvas"), n = (c.width = c.height = Math.ceil(R * d * 2.8)), q = c.getContext("2d")!, m = n / 2; q.beginPath(); for (let i = 0; i <= 20; i++) { const a = (i / 20) * Math.PI * 2, u = R * d * (0.93 + 0.08 * Math.sin(a * 2 + k * 1.7) + 0.05 * Math.sin(a * 3 + k + r() * 0.2)); q.lineTo(m + Math.cos(a) * u, m + Math.sin(a) * u * 0.9); } q.closePath(); const s = q.createRadialGradient(m - R * d * 0.35, m - R * d * 0.4, 0, m, m, R * d * 1.15), hot = k >= 6; s.addColorStop(0, hot ? "#ffe0ab" : "#a27a5c"); s.addColorStop(0.5, hot ? "#f09a3e" : "#6b4a35"); s.addColorStop(1, hot ? "#8a4212" : "#2c1a11"); q.shadowColor = hot ? "#ff9a3caa" : "#000c"; q.shadowBlur = R * d * (hot ? 0.55 : 0.3); q.shadowOffsetY = hot ? 0 : R * d * 0.18; q.fillStyle = s; q.fill(); return c; });
}
function lay() {
  const d = Math.min(2, devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); const half = W / 2; R = Math.max(5.5, Math.min(half, H * 0.8) / 27); paintStones(d); const r = rng(5);
  for (let s = 0; s < 2; s++) {
    const cx = half * (s + 0.5), top = R * 1.6, space = H * 0.8 - top, w = half - R * 5; const mine = pebs.filter((p) => p.side === s);
    if (s === 0) { const put: { x: number; y: number }[] = []; mine.forEach((p) => { let best = { x: 0, y: 0 }, far = -1; for (let k = 0; k < 26; k++) { const q = { x: cx + (r() - 0.5) * w, y: top + r() * space }, m = put.reduce((a, b) => Math.min(a, Math.hypot(b.x - q.x, b.y - q.y)), 1e9); if (m > far) { far = m; best = q; } } put.push(best); p.hx = best.x; p.hy = best.y; }); }
    else { const n = Math.max(6, Math.round(Math.sqrt((100 * w) / space))), rows = Math.ceil(100 / n); mine.forEach((p, i) => { const row = Math.floor(i / n), k = i % n, u = (row % 2 ? n - 1 - k : k) / (n - 1); p.hx = cx + (u - 0.5) * w; p.hy = top + ((row + 0.5 + 0.18 * Math.sin(u * 6.3 + row)) / rows) * space; }); }
  }
  pebs.forEach((p) => { if (!p.free) { p.x = p.hx; p.y = p.hy; } else { p.y = Math.min(p.y, H - R); p.x = p.side ? Math.max(half + R, Math.min(W - R, p.x)) : Math.max(R, Math.min(half - R, p.x)); } }); draw();
}
function draw() {
  g.clearRect(0, 0, W, H); const chain = pebs.filter((p) => p.side === 1); g.lineWidth = Math.max(1.5, R * 0.22); g.strokeStyle = "#e0a05a99"; g.lineJoin = "round"; g.beginPath(); chain.forEach((p, i) => (i ? g.lineTo(p.free ? p.hx : p.x, p.free ? p.hy : p.y) : g.moveTo(p.x, p.y))); g.stroke();
  g.fillStyle = "#ffd9ab2a"; g.fillRect(W / 2 - 0.5, H * 0.06, 1, H * 0.88);
  for (const p of pebs) { const s = sprites[p.art], n = R * 2.8; g.save(); g.translate(p.x, p.y); g.rotate(p.a * 0.3 + p.w); g.globalAlpha = p.free ? 0.8 : 1; g.drawImage(s, -n / 2, -n / 2, n, n); if (p.hot > 0.01) { g.globalAlpha = p.hot; g.drawImage(sprites[p.art + 6], -n / 2, -n / 2, n, n); } g.restore(); }
}
function step(now: number) {
  raf = 0; const dt = Math.min(0.033, (now - last) / 1000 || 0.016); last = now; if (t0 < 0) t0 = now; const t = (now - t0) / 1000; let busy = false; const hop = [100, 100];
  // only pebbles in the same column can touch, so sort them into columns first
  const cols = new Map<number, Peb[]>(); for (const p of pebs) if (p.free) { const k = Math.round(p.x / (R * 2)); (cols.get(k) ?? cols.set(k, []).get(k)!).push(p); }
  for (const p of pebs) {
    if (down && !p.stays && !p.free) { if (t > p.wait) { p.free = true; p.vx = (Math.sin(p.a * 9) * W) / 40; p.vy = 0; p.rest = false; } else if (t > p.wait - 0.35) { p.x = p.hx + Math.sin(t * 70) * R * 0.13; } busy = true; }
    if (p.free && !p.rest) {
      p.vy += 1500 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.w += (p.vx / R) * dt * 0.8; const lo = p.side ? W / 2 + R : R, hi = p.side ? W - R : W / 2 - R; if (p.x < lo) { p.x = lo; p.vx = Math.abs(p.vx) * 0.5; } if (p.x > hi) { p.x = hi; p.vx = -Math.abs(p.vx) * 0.5; }
      const k = Math.round(p.x / (R * 2)); for (let c = k - 1; c <= k + 1; c++) for (const q of cols.get(c) ?? []) { if (q === p || q.side !== p.side) continue; const dx = p.x - q.x, dy = p.y - q.y, d = Math.hypot(dx, dy) || 1, m = R * 1.86 - d; if (m > 0) { p.x += (dx / d) * m * 0.7; p.y += (dy / d) * m * 0.7; const vn = (p.vx * dx + p.vy * dy) / d; if (vn < 0) { p.vx -= (dx / d) * vn * 1.25; p.vy -= (dy / d) * vn * 1.25; } p.vx *= 0.97; } }
      if (p.y > H - R) { p.y = H - R; p.vy = p.vy > 90 ? -p.vy * 0.28 : 0; p.vx *= 0.8; } if (t > p.wait + 2.2) p.rest = true; else busy = true;
    }
    if (!down) { const f = 1 - Math.exp(-7 * dt); p.x += (p.hx - p.x) * f; p.y += (p.hy - p.y) * f; p.w *= 1 - f; if (Math.hypot(p.x - p.hx, p.y - p.hy) > 0.4) busy = true; else p.free = false; }
    const goal = down && p.stays ? 1 : 0; p.hot += (goal - p.hot) * (1 - Math.exp(-3 * dt)); if (Math.abs(goal - p.hot) > 0.01) busy = true; if (p.free && down) hop[p.side]--;
  }
  if (down) nums.forEach((n, i) => (n.textContent = String(hop[i]))); draw(); if (busy) raf = requestAnimationFrame(step); else button.disabled = false;
}
button.addEventListener("click", () => {
  down = !down; split = split || down; nums.forEach((n, i) => { n.textContent = String(down && calm ? KEEP[i] : 100); n.classList.toggle("lit", down); }); button.textContent = down ? "Hang them again" : "Now say them back"; note.innerHTML = down ? 'Percent recalled, after 12 lists of ten words. <a href="made.html#sources">Bower and Clark, 1969</a>' : "Each pebble is a word someone learned.";
  if (calm) { const r = rng(3); pebs.forEach((p) => { p.free = down && !p.stays; p.hot = down && p.stays ? 1 : 0; if (p.free) { p.x = W / 2 * p.side + R + r() * (W / 2 - 2 * R); p.y = H - R - r() * R * 3; } else { p.x = p.hx; p.y = p.hy; } }); draw(); return; }
  pebs.forEach((p) => { p.rest = false; }); button.disabled = true; t0 = -1; last = performance.now(); if (!raf) raf = requestAnimationFrame(step);
});
lay(); addEventListener("resize", lay);

// ---------- one carving in the dark, breathing under a lamp that comes and goes ----------
later(() => {
  const s = new Stage(384, [idx("fire"), idx("hand"), idx("sapiens")]), i = idx("hand"), p = cells[i], x = new Heavy(p.x, 40, 10), y = new Heavy(p.y, 40, 10);
  s.add($<HTMLCanvasElement>("#lone"), (t, dt, v) => { const A = v.c.clientWidth / v.c.clientHeight, z = Math.max(1.05, 1.05 / A), h = v.hand, k = calm ? 0.8 : 0.5 + 0.5 * Math.sin(t * 0.8); s.cam(p.x, p.y, z); s.st(i, 1, h ? 0.25 : 0.85 * (1 - k)); s.lamp(x.to(h ? p.x + (h.x - 0.5) * z * A : p.x - 0.12, dt), y.to(h ? p.y + (h.y - 0.5) * z : p.y - 0.15, dt), h ? 1.1 : 1.1 * k); });
});
