import "./start.css";
import "./how.css";
import fit from "../engine/kinds.json";
import { Memory, Model, type Fit } from "../engine/memory";
const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;

// the same numbers as docs/memory-test-*.json
const sets = { mm: [["This wall's engine", 0.539], ["Running average", 0.544], ["FSRS-6", 0.568], ["SBD", 0.58], ["FSRS-7", 0.591]], duo: [["Running average", 0.424], ["SBD", 0.501], ["This wall's engine", 0.508], ["FSRS-7", 0.524], ["FSRS-6", 0.686]] } as const;
for (const [k, rows] of Object.entries(sets)) for (const [n, v] of rows) { const d = document.createElement("div"), a = document.createElement("span"), b = document.createElement("i"), c = document.createElement("em"); a.textContent = n; b.style.width = `${(v / 0.7) * 100}%`; c.textContent = v.toFixed(3); if (n.startsWith("This")) d.className = "us"; const t = document.createElement("div"); t.append(b); d.append(a, t, c); $(`[data-set=${k}]`).append(d); }

// one memory, held as many possible memories
const model = new Model(fit as Fit), DAY = 864e5, cv = $<HTMLCanvasElement>("#spread"), g = cv.getContext("2d")!, N = model.N; let m = new Memory(model), now = 0, shown = new Float32Array(N), goal = new Float32Array(N), raf = 0, met = false; const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
function reset() { m = new Memory(model); now = 0; m.answer("x", true, 0); met = false; read(); }
function read() {
  const f = m.facts.get("x")!, w = m.kinds; goal.fill(0); f.b.forEach((b, k) => b.forEach((p, i) => { goal[i % N] += p * w[k]; })); const p = m.chance("x", now); $(".odds").textContent = `Chance you'd remember it now: ${Math.round(p * 100)} in 100`; $<HTMLButtonElement>("[data-do=reset]").disabled = !met; if (!raf) raf = requestAnimationFrame(step);
}
function step() {
  let far = 0; for (let i = 0; i < N; i++) { const d = goal[i] - shown[i]; shown[i] += calm ? d : d * 0.16; far = Math.max(far, Math.abs(d)); }
  const r = Math.min(2, devicePixelRatio || 1), W = (cv.width = cv.clientWidth * r), H = (cv.height = cv.clientHeight * r), top = Math.max(0.06, ...shown), pad = 34 * r; g.fillStyle = "#f3d9b4"; g.font = `500 ${16 * r}px Alegreya, serif`; g.textAlign = "left"; g.fillText("gone in minutes", 16 * r, H - 11 * r); g.textAlign = "right"; g.fillText("lasts for years", W - 16 * r, H - 11 * r);
  for (let i = 0; i < N; i++) { const h = (shown[i] / top) * (H - pad - 18 * r), x = 14 * r + ((W - 28 * r) * i) / N, w = (W - 28 * r) / N - 2 * r; g.fillStyle = `hsl(${26 + i * 0.35} ${50 + i}% ${26 + (i / N) * 48}%)`; g.beginPath(); g.roundRect(x, H - pad - h, w, Math.max(1, h), 3 * r); g.fill(); }
  raf = far > 1e-4 ? requestAnimationFrame(step) : 0;
}
for (const b of document.querySelectorAll<HTMLButtonElement>("[data-do]")) b.addEventListener("click", () => { const k = b.dataset.do!; if (k === "reset") return reset(); met = true; if (k === "7") now += 7 * DAY; else { m.answer("x", k === "1", now); } read(); });
addEventListener("resize", () => { if (!raf) raf = requestAnimationFrame(step); }); reset();
