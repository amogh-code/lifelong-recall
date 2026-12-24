import "./site"; import "./pages.css";
import { glyph } from "./site";
import { calm, cells, Heavy, idx, later, Stage, stops, type View } from "./stage";
import { draw } from "../world/glyphs";
import { cut } from "../world/pen";
import fit from "../engine/kinds.json";
import { Memory, Model, type Fit } from "../engine/memory";
const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;

// ---------- lines, depth, light: the same carving three times ----------
const some = ["hand", "tiktaalik", "bird", "boot", "sun"].map(idx), c1 = $<HTMLCanvasElement>("#s1"), g1 = c1.getContext("2d")!, map = document.createElement("canvas"), N1 = 480; let pick = some[0], pen = draw(stops[pick].id), t1 = 0, raf1 = 0, fresh = 0, lit: View | undefined, stage: Stage | undefined; map.width = map.height = 512;
function lines(now = 0) {
  raf1 = 0; if (!t1) t1 = now; const total = pen.strokes.reduce((a, s) => a + s.p.length, 0), upto = calm ? total : ((now - t1) / 1800) * total; let left = upto; c1.width = c1.height = N1; const k = N1 / 100; g1.lineCap = g1.lineJoin = "round"; g1.strokeStyle = "#ffcf8a"; g1.fillStyle = "#ffcf8a33"; let tip: [number, number] | undefined;
  for (const s of pen.strokes) { if (left <= 0) break; const n = Math.min(s.p.length, Math.ceil(left)); left -= s.p.length; g1.beginPath(); for (let i = 0; i < n; i++) g1.lineTo(s.p[i][0] * k, s.p[i][1] * k); if (s.fill) g1.fill(); g1.lineWidth = 2.5; g1.stroke(); tip = s.p[n - 1]; }
  if (upto < total) { if (tip) { g1.fillStyle = "#fff3da"; g1.beginPath(); g1.arc(tip[0] * k, tip[1] * k, 8, 0, 7); g1.fill(); } raf1 = requestAnimationFrame(lines); }
}
function depth() { const s = document.createElement("canvas"); cut(pen, 512, s); const g = s.getContext("2d")!, d = g.getImageData(0, 0, 512, 512); for (let i = 0; i < d.data.length; i += 4) { const v = Math.max(d.data[i], d.data[i + 2] * 0.35); d.data[i] = 20 + v * 0.92; d.data[i + 1] = 14 + v * 0.86; d.data[i + 2] = 10 + v * 0.7; } const o = $<HTMLCanvasElement>("#s2"); o.width = o.height = 512; o.getContext("2d")!.putImageData(d, 0, 0); }
function choose(i: number) { pick = i; pen = draw(stops[i].id); t1 = 0; fresh = 0; if (!raf1) raf1 = requestAnimationFrame(lines); depth(); document.querySelectorAll<HTMLElement>(".pick button").forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.i! === i))); if (calm && lit) stage?.paint(lit, 0.001); }
for (const i of some) { const b = document.createElement("button"); b.type = "button"; b.dataset.i = String(i); b.setAttribute("aria-label", stops[i].title); b.append(glyph(stops[i].id)); b.addEventListener("click", () => choose(i)); $(".pick").append(b); } choose(pick);
later(() => {
  stage = new Stage(512, some); const x = new Heavy(0, 60, 9), y = new Heavy(0, 60, 9); let was = -1, ms = 0;
  lit = stage.add($<HTMLCanvasElement>("#s3"), (t, dt, v, s) => { const p = cells[pick], h = v.hand; if (was !== pick) { was = pick; x.x = p.x - 0.3; y.x = p.y - 0.3; } fresh += dt; s.cam(p.x, p.y, 1); s.st(pick, calm ? 1 : Math.min(1, fresh / 1.8), 0); s.lamp(x.to(p.x + (h ? h.x - 0.5 : 0.24 * Math.sin(t * 0.9)), dt), y.to(p.y + (h ? h.y - 0.5 : -0.14 + 0.1 * Math.sin(t * 1.37)), dt), 1.1); },
    { after: (q) => { ms = ms ? ms * 0.7 + q * 0.3 : q; const c = stage!.gl; $(".speed").textContent = `Your device just lit ${(Math.round((c.width * c.height) / 1000) * 1000).toLocaleString("en")} dots in ${ms < 10 ? ms.toFixed(1) : ms < 300 ? Math.round(ms) : (ms / 1000).toFixed(1)} ${ms < 300 ? "thousandths of a second" : "seconds"}.`; } });
});

// ---------- the same numbers as docs/memory-test-*.json ----------
const sets = { mm: [["This wall", 0.539], ["Running average", 0.544], ["FSRS-6", 0.568], ["SBD", 0.58], ["FSRS-7", 0.591]], duo: [["Running average", 0.424], ["SBD", 0.501], ["This wall", 0.508], ["FSRS-7", 0.524], ["FSRS-6", 0.686]] } as const;
for (const [k, rows] of Object.entries(sets)) for (const [n, v] of rows) { const d = document.createElement("div"), a = document.createElement("span"), b = document.createElement("i"), c = document.createElement("em"); a.textContent = n; b.style.width = `${(v / 0.7) * 100}%`; c.textContent = v.toFixed(3); if (n.startsWith("This")) d.className = "us"; const t = document.createElement("div"); t.append(b); d.append(a, t, c); $(`[data-set=${k}]`).append(d); }

// ---------- one memory, held as many possible memories ----------
const model = new Model(fit as Fit), DAY = 864e5, cv = $<HTMLCanvasElement>("#spread"), g = cv.getContext("2d")!, N = model.N; let m = new Memory(model), now = 0, shown = new Float32Array(N), goal = new Float32Array(N), raf = 0, met = false;
function reset() { m = new Memory(model); now = 0; m.answer("x", true, 0); met = false; read(); }
function read() { const f = m.facts.get("x")!, w = m.kinds; goal.fill(0); f.b.forEach((b, k) => b.forEach((p, i) => { goal[i % N] += p * w[k]; })); const p = m.chance("x", now); $(".odds").textContent = `Chance you'd remember it now: ${Math.round(p * 100)} in 100`; $<HTMLButtonElement>("[data-do=reset]").disabled = !met; if (!raf) raf = requestAnimationFrame(step); }
function step() {
  let far = 0; for (let i = 0; i < N; i++) { const d = goal[i] - shown[i]; shown[i] += calm ? d : d * 0.16; far = Math.max(far, Math.abs(d)); }
  const r = Math.min(2, devicePixelRatio || 1), W = (cv.width = cv.clientWidth * r), H = (cv.height = cv.clientHeight * r), top = Math.max(0.06, ...shown), pad = 34 * r; g.fillStyle = "#f3d9b4"; g.font = `500 ${16 * r}px Alegreya, serif`; g.textAlign = "left"; g.fillText("gone in minutes", 16 * r, H - 11 * r); g.textAlign = "right"; g.fillText("lasts for years", W - 16 * r, H - 11 * r);
  for (let i = 0; i < N; i++) { const h = (shown[i] / top) * (H - pad - 18 * r), x = 14 * r + ((W - 28 * r) * i) / N, w = (W - 28 * r) / N - 2 * r; g.fillStyle = `hsl(${26 + i * 0.35} ${50 + i}% ${26 + (i / N) * 48}%)`; g.beginPath(); g.roundRect(x, H - pad - h, w, Math.max(1, h), 3 * r); g.fill(); }
  raf = far > 1e-4 ? requestAnimationFrame(step) : 0;
}
for (const b of document.querySelectorAll<HTMLButtonElement>("[data-do]")) b.addEventListener("click", () => { const k = b.dataset.do!; if (k === "reset") return reset(); met = true; if (k === "7") now += 7 * DAY; else m.answer("x", k === "1", now); read(); });
addEventListener("resize", () => { if (!raf) raf = requestAnimationFrame(step); }); reset();

const open = () => { if (location.hash === "#sources") { const d = $<HTMLDetailsElement>("#where"); d.open = true; d.scrollIntoView(); } }; addEventListener("hashchange", open); open();
