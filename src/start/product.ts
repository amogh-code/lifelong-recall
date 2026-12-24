import "./pages.css"; import { glyph } from "./site";
import { calm, cells, clamp, Heavy, idx, later, Stage, stops, type View } from "./stage";
import { everything } from "../walks/everything";
const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;

// ---------- which came first? the older one is named second as often as first ----------
const pairs = [["sapiens", "fire"], ["bird", "flower"], ["dino", "coal"], ["city", "farm"]].map((p) => p.map(idx)), sides = [...document.querySelectorAll<HTMLButtonElement>("[data-side]")], verdict = $(".verdict"), more = $<HTMLButtonElement>("#more"); let round = 0, told = false, got = 0; const views: View[] = [], glow = [0, 0], swell = [new Heavy(0, 120, 12), new Heavy(0, 120, 12)];
const older = () => (stops[pairs[round][0]].ago! > stops[pairs[round][1]].ago! ? 0 : 1);
function deal() { told = false; glow.fill(0); more.hidden = true; verdict.textContent = "Tap the older one."; sides.forEach((b, k) => { const s = stops[pairs[round][k]]; b.querySelector("b")!.textContent = s.title; b.querySelector("span")!.textContent = ""; b.removeAttribute("data-is"); b.setAttribute("aria-disabled", "false"); }); wake(); }
const wake = () => views.forEach((v) => { v.dirty = true; if (calm) stage?.paint(v, 0.001); }); let stage: Stage | undefined;
sides.forEach((b, k) => b.addEventListener("click", () => {
  if (told) return; told = true; const o = older(), ok = o === k; if (ok) got++; glow[o] = 1; swell[o].v = 6; sides.forEach((q, i) => { q.querySelector("span")!.textContent = stops[pairs[round][i]].when; q.dataset.is = i === o ? "older" : "newer"; q.setAttribute("aria-disabled", "true"); });
  const last = round === pairs.length - 1; verdict.textContent = last ? `${got} of ${pairs.length}. The wall holds 49, in order.` : ok ? "Yes." : "The other way round."; more.textContent = last ? "Try again" : "Next pair"; more.hidden = false; wake();
}));
more.addEventListener("click", () => { round = (round + 1) % pairs.length; if (!round) got = 0; deal(); sides[0].focus({ preventScroll: true }); });
const face = (k: number): View["scene"] => (t, dt, v, s) => { const i = pairs[round][k], p = cells[i], h = v.hand, A = v.c.clientWidth / v.c.clientHeight, z = Math.max(1.02, 1.02 / A); s.cam(p.x, p.y, z * (1 - 0.05 * swell[k].to(0, dt))); s.st(i, 1, glow[k] * 0.9); s.lamp(p.x + (h ? (h.x - 0.5) * z * A : -0.16 + 0.1 * Math.sin(t * 0.9 + k * 2)), p.y + (h ? (h.y - 0.5) * z : -0.18 + 0.05 * Math.sin(t * 1.3)), told && k !== older() ? 0.45 : 1.05); };

// ---------- the line: slide, and the lamp walks it ----------
const range = $<HTMLInputElement>(".slide input"), px = new Heavy(+range.value, 34, 10.5); let said = -1; const tint: [number, number, number] = [1, 0.7, 0.4];
const speak = () => { const i = Math.round(+range.value); if (i === said) return; said = i; $(".moment b").textContent = stops[i].title; $(".moment span").textContent = stops[i].when; range.setAttribute("aria-valuetext", `${stops[i].title}, ${stops[i].when}`); };
const along = (_t: number, dt: number, v: View, s: Stage) => {
  const at = clamp(calm ? +range.value : px.to(+range.value, dt), 0, 48), k = Math.min(47, Math.floor(at)), f = at - k, a = cells[k], b = cells[k + 1], x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f, A = v.c.clientWidth / v.c.clientHeight, z = Math.max(1.75, 1.5 / A); s.cam(x, y, z);
  for (let i = 0; i < 49; i++) s.st(i, 1, i <= at + 0.3 ? 0.18 + 0.75 * clamp(1 - Math.abs(i - at) / 1.2) : 0); s.wall.walked = (at + 0.5) / 49; everything.acts.filter((q) => q.from <= at + 0.5).pop()!.light.forEach((q, j) => { tint[j] += (q - tint[j]) * (calm ? 1 : Math.min(1, dt * 4)); });
  const h = v.hand; s.lamp(h ? x + (h.x - 0.5) * z * A : x - 0.14, h ? y + (h.y - 0.5) * z : y - 0.16, 1.1, tint, 1.3); s.wall.moon = 0.1; if (!calm && Math.random() < dt * 8) s.wall.speck(x, y, 1, { spread: 0.8, speed: 0.03, still: true, size: 0.006, life: 4 });
};
range.addEventListener("input", speak); speak();
// drag the picture itself, sideways
{ const c = $<HTMLCanvasElement>("#along"); let from: { x: number; v: number } | null = null; c.addEventListener("pointerdown", (e) => { from = { x: e.clientX, v: +range.value }; c.setPointerCapture(e.pointerId); }); c.addEventListener("pointermove", (e) => { if (from) { range.value = String(from.v - ((e.clientX - from.x) / c.clientWidth) * 6); speak(); } }); for (const k of ["pointerup", "pointercancel"]) c.addEventListener(k, () => { from = null; range.value = String(Math.round(+range.value)); speak(); }); }

/** No graphics card to light the stones: plain lines instead. */
const plain = () => { document.querySelectorAll<HTMLElement>('.two-stones canvas').forEach((c, k) => { c.replaceWith(Object.assign(document.createElement("i"), { className: "lines" })); const put = () => sides[k].querySelector(".lines")!.replaceChildren(glyph(stops[pairs[round][k]].id)); put(); more.addEventListener("click", put); }); };
deal();
later(() => { stage = new Stage(Math.min(screen.width, screen.height) < 700 ? 256 : 384, [...pairs.flat(), 23, 24, 25, 26]); sides.forEach((b, k) => views.push(stage!.add(b.querySelector("canvas")!, face(k)))); const v = stage.add($<HTMLCanvasElement>("#along"), along); if (calm) range.addEventListener("input", () => stage!.paint(v, 0.001)); }, plain);
