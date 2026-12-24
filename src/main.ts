import "./style.css";
import fit from "./engine/kinds.json";
import { Memory, Model, type Fit } from "./engine/memory";
import { read } from "./engine/reader";
import * as snd from "./sound";
import { sample } from "./walks/sample";
import { everything } from "./walks/everything";
import type { Stop, Walk } from "./walks/types";
import { draw } from "./world/glyphs";
import { cut, Pen, rng, type P } from "./world/pen";
import { bounds, spiral, type V } from "./world/spiral";
import { Stones, type Room, type Stone } from "./world/stones";
import { trailMap } from "./world/trail";
import { Wall } from "./world/wall";

declare global { interface Window { Amogh?: { tuck(on?: boolean): void }; wall?: unknown } }
type Mode = "open" | "walk" | "dark" | "wall" | "time" | "end" | "own" | "trouble";
const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches, KEY = "lifelong-recall.1", MASK = 96;
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x)), mix = (a: number, b: number, t: number) => a + (b - a) * t;

let mode: Mode = "open";
function trouble(title: string, line: string) { mode = "trouble"; document.body.dataset.mode = "trouble"; $("#trouble h2").textContent = title; $("#trouble p").textContent = line; }
$("#again").addEventListener("click", () => location.reload());

// ---------- the wall ----------
let wall: Wall;
try { wall = new Wall($<HTMLCanvasElement>("#wall"), Math.min(screen.width, screen.height) < 700 ? 384 : 512); }
catch (e) { trouble("This wall can't light up here.", "It needs WebGL 2. Try a newer browser, or turn on graphics acceleration."); throw e; }
const model = new Model(fit as Fit), stones = new Stones(); stones.calm = calm;

let walk: Walk = everything, cells: V[] = [], mem = new Memory(model), at = 0, upto = 0;       // upto: how many carvings are awake
let W = innerWidth, H = innerHeight, tall = false, done = false, prog = 0, busy = 0, seenAct = -1;
const target = { x: 0, y: 0, z: 1.5 }, vel = { x: 0, y: 0, z: 0 }, view = { pow: 0, moon: 0 };
let reveal = new Float32Array(49), glow = new Float32Array(49), flash = new Float32Array(49), want = new Float32Array(49), show = new Float32Array(49);
const weights: (Float32Array | undefined)[] = []; let titleW = new Float32Array(0);
const mask = new Uint8Array(MASK * MASK), pointer = { x: 0, y: 0, sx: 0, sy: 0, down: false, seen: false, touch: false, last: -1e9, speed: 0 }, lampV = { x: 0, y: 0 };
const asks = () => walk.stops.length - (walk.stops[walk.stops.length - 1].id === "you" ? 1 : 0);
const actOf = (i: number) => { let a = 0; walk.acts.forEach((x, k) => { if (x.from <= i) a = k; }); return a; };

const scratch = document.createElement("canvas");
function weigh(c: HTMLCanvasElement) { const s = document.createElement("canvas"); s.width = s.height = MASK; const g = s.getContext("2d", { willReadFrequently: true })!; g.drawImage(c, 0, 0, MASK, MASK); const d = g.getImageData(0, 0, MASK, MASK).data, w = new Float32Array(MASK * MASK); let t = 0; for (let i = 0; i < w.length; i++) t += w[i] = d[i * 4] + 0.12 * d[i * 4 + 2]; for (let i = 0; i < w.length; i++) w[i] /= t || 1; return w; }
function carve(i: number) { if (weights[i]) return; const s = walk.stops[i]; cut(draw(s.id, s.carve), wall.artSize, scratch); wall.setArt(i, scratch); weights[i] = weigh(scratch); }

function hang(w: Walk, from = 0) {
  walk = w; cells = spiral(w.stops.length); weights.length = 0; wall.setCells(cells); mem = new Memory(model); upto = from; seenAct = -1;
  reveal = new Float32Array(49); glow = new Float32Array(49); flash = new Float32Array(49); want = new Float32Array(49); show = new Float32Array(49); for (let i = 0; i < from; i++) reveal[i] = show[i] = 1;
  wall.setPath(trailMap(cells));
}

function openTitle() {
  const pen = new Pen(3, 0.2), c = document.createElement("canvas"); ([["Rub", 20, 33], ["the dark", 50, 25], ["awake.", 80, 29]] as const).forEach(([s, y, z]) => pen.word(s, 50, y, z)); cut(pen, 1024, c); titleW = weigh(c); wall.setTitle(c); wall.title.on = 1;
}

// ---------- where the camera stands ----------
function frame(snap = false) {
  W = innerWidth; H = innerHeight; tall = H > W * 1.05; wall.resize(W, H, devicePixelRatio || 1); const A = W / H, z = Math.max(1.5, 1.0 / A), c = cells[at] ?? { x: 0, y: 0 };
  if (mode === "open") { const s = Math.min(1.36, z * A * 0.9); wall.title.size = s; Object.assign(target, { x: 0, y: tall ? 0.05 * z : 0.02, z }); }
  else if (mode === "walk") Object.assign(target, { x: c.x, y: c.y + z * (tall ? 0.12 : 0.115), z });
  else if (mode === "dark") { const p = cells[at - 1] ?? c, q = tall ? 1.12 : 1.16; Object.assign(target, { x: c.x + (p.x - c.x) * (tall ? 0.1 : 0.2), y: c.y + (p.y - c.y) * (tall ? 0.08 : 0.06) + z * q * (tall ? 0.07 : 0.08), z: z * q }); }
  else {      // the whole wall, kept clear of the words and buttons under it
    const all = mode === "time" || mode === "end" || upto >= cells.length, b = bounds(all ? cells : cells.slice(0, Math.max(9, upto + 1))), under = (mode === "time" ? 278 : 206) + (!fine && W < 760 ? 150 : W < 760 ? 62 : 0), pad = clamp(under / H, 0.12, 0.6), zz = Math.max((b.h + 0.35) / (1 - pad), (b.w + 0.3) / A);
    Object.assign(target, { x: b.x, y: b.y + (zz * pad) / 2, z: zz });
  }
  if (snap) { Object.assign(wall.cam, target); vel.x = vel.y = vel.z = 0; }
}
const toWorld = (sx: number, sy: number) => ({ x: wall.cam.x + ((sx - W / 2) / H) * wall.cam.z, y: wall.cam.y + ((sy - H / 2) / H) * wall.cam.z });
const toScreen = (x: number, y: number) => ({ x: W / 2 + ((x - wall.cam.x) / wall.cam.z) * H, y: H / 2 + ((y - wall.cam.y) / wall.cam.z) * H });
function room(): Room { const { x, y, z } = target, a = W / H, w = Math.min(z * a, 1.5); return { left: x - w / 2, right: x + w / 2, floor: y + z * (tall ? 0.36 : 0.375), top: y - z / 2 }; }

// ---------- words ----------
const say = $("#say"), verb = $("#verb"), go = $<HTMLButtonElement>("#go");
function tell(s?: { when?: string; title?: string; line?: string }) { say.classList.toggle("up", !!s); if (s) { $("#say .when").textContent = s.when ?? ""; $("#say h2").textContent = s.title ?? ""; $("#say .line").textContent = s.line ?? ""; } }
const hint = (t = "", key = "") => { if (t) { verb.textContent = t; if (key) { const k = document.createElement("small"); k.textContent = key; verb.append(k); } } verb.classList.toggle("up", !!t); };
const lead = (on: boolean) => go.classList.toggle("up", on);
function setMode(m: Mode) { mode = m; document.body.dataset.mode = m; window.Amogh?.tuck(m === "walk" || m === "dark"); if (m !== "dark") { stones.all = []; $("#keys").innerHTML = ""; wall.niche.on = 0; } lead(false); hint(); tell(); frame(); doors(); }

// ---------- saving, on this device only ----------
function save() { if (walk !== everything) return; try { localStorage.setItem(KEY, JSON.stringify({ upto, answers: mem.answers })); } catch { /* storage is off */ } }
function load() { try { const s = JSON.parse(localStorage.getItem(KEY) ?? "null"); if (!s) return; upto = clamp(s.upto | 0, 0, 49); for (const a of s.answers ?? []) if (walk.stops.some((x) => x.id === a.id)) mem.answer(a.id, !!a.ok, +a.at); for (let i = 0; i < upto; i++) reveal[i] = show[i] = 1; } catch { /* old or broken save */ } }
const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
const kept = (now = Date.now()) => walk.stops.map((s, i) => (i < asks() ? mem.chance(s.id, now) : 0));

// ---------- waking a carving ----------
function visit(i: number) {
  at = i; wall.title.on = 0; done = i < upto; prog = 0; mask.fill(0); wall.setMask(mask, MASK); wall.active = i; carve(i); setMode("walk"); const a = actOf(i), s = walk.stops[i];
  if (a !== seenAct && walk.acts[a].name) { seenAct = a; const el = $("#act"); if (!done) { el.textContent = walk.acts[a].name; el.classList.add("up"); setTimeout(() => el.classList.remove("up"), 1500); } }
  if (done) { reveal[i] = show[i] = 1; tell(s); lead(true); } else { reveal[i] = show[i] = 0; const v = walk.acts[a].touch; hint(v === "rub" ? "Rub" : v === "strike" ? (fine ? "Strike the rock" : "Tap to strike") : "Press and hold", fine && i < 2 ? "or press Space" : ""); }
}
function brush(x: number, y: number, r: number, power: number) {
  const box = mode === "open" ? { x: wall.title.x, y: wall.title.y, s: wall.title.size } : { x: cells[at].x, y: cells[at].y, s: 0.82 }, u = (x - box.x) / box.s + 0.5, v = (y - box.y) / box.s + 0.5, R = r / box.s, w = mode === "open" ? titleW : weights[at]!; let gain = 0;
  for (let j = Math.max(0, Math.floor((v - R) * MASK)); j < Math.min(MASK, (v + R) * MASK); j++) for (let i = Math.max(0, Math.floor((u - R) * MASK)); i < Math.min(MASK, (u + R) * MASK); i++) {
    const d = Math.hypot((i + 0.5) / MASK - u, (j + 0.5) / MASK - v) / R; if (d > 1) continue; const k = j * MASK + i, n = Math.min(255, mask[k] + power * 255 * (1 - d * d) * (0.55 + 0.9 * (((k * 2654435761) >>> 0) / 4294967296))); gain += ((n - mask[k]) / 255) * w[k]; mask[k] = n;
  }
  if (gain > 0) { prog += gain; wall.setMask(mask, MASK); } return gain;
}
function awake() {
  done = true; const s = walk.stops[at], c = cells[at]; upto = Math.max(upto, at + 1); reveal[at] = 1; flash[at] = 1.1; snd.bloom(at); snd.rub(0); snd.hum(0); hint(); tell(s); save();
  wall.speck(c.x, c.y, calm ? 20 : 130, { spread: 0.36, speed: 0.24, size: 0.009, life: 1.6 }); if (navigator.vibrate && pointer.touch) navigator.vibrate(18); setTimeout(() => { if (mode === "walk" && done) lead(true); }, 900);
}
function touchWall(x: number, y: number, moved: number, dt: number) {
  if (mode === "open") { if (wall.title.on < 1) return; const g = brush(x, y, 0.15, pointer.down ? 0.55 : 0.34); if (g > 1e-4) wall.speck(x, y, 2, { spread: 0.07, speed: 0.12 }); if (prog > 0.5) begin(); return; }
  if (mode !== "walk" || done) return; const how = walk.acts[actOf(at)].touch;
  if (how === "rub" || (how === "strike" && pointer.down && moved > 0.012)) { prog += (pointer.down ? 0.05 : 0.025) * moved; const g = brush(x, y, how === "rub" ? 0.11 : 0.1, (pointer.down ? 0.6 : 0.36) * clamp(moved * 40, 0.15, 1)); if (g > 1e-5) wall.speck(x, y, 1 + Math.floor(Math.min(4, g * 500)), { spread: 0.05, speed: 0.1, hot: how === "strike" }); }
  if (prog > (how === "strike" ? 0.55 : 0.5)) awake(); void dt;
}
function strike(x: number, y: number) { if (mode !== "walk" || done || walk.acts[actOf(at)].touch !== "strike") return; brush(x, y, 0.22, 1.1); prog += 0.05; snd.strike(); view.pow = 2.4; wall.speck(x, y, calm ? 8 : 34, { spread: 0.01, speed: 1.1, hot: true, size: 0.006, life: 0.8 }); if (navigator.vibrate) navigator.vibrate(12); if (prog > 0.55) awake(); }

function begin() {
  wall.title.on = 0.999; snd.settle(); snd.bloom(0); wall.speck(0, 0, calm ? 30 : 420, { spread: wall.title.size * 0.45, speed: 0.4, size: 0.012, life: 1.9 });
  setTimeout(() => { mask.fill(0); if (upto > 1) { at = Math.min(upto, walk.stops.length - 1); overview(); } else visit(0); }, calm ? 100 : 1000);
}

// ---------- the lamp goes out ----------
let queue: number[] = [], pos = 0, tries = 0, after: () => void = () => {}; let firsts: boolean[] = [];
/** Small groups inside each act, so the dark comes every four or five carvings. */
function groups() { const out: number[][] = [], n = asks(); walk.acts.forEach((a, k) => { const end = Math.min(n, walk.acts[k + 1]?.from ?? n), len = end - a.from, parts = Math.max(1, Math.round(len / 4.6)); let from = a.from; for (let p = 0; p < parts; p++) { const to = a.from + Math.round((len * (p + 1)) / parts); if (to > from) out.push(Array.from({ length: to - from }, (_, i) => from + i)); from = to; } }); return out; }
function next() {
  if (mode !== "walk") return; const g = groups().find((q) => q[q.length - 1] === at); snd.knock(0.5);
  if (g && at + 1 === upto && !g.every((i) => mem.facts.has(walk.stops[i].id))) {
    // bring back one older carving too: the one the memory model thinks you are likeliest to lose
    const old = Array.from({ length: g[0] }, (_, i) => i).filter((i) => i < g[0] - 1).sort((a, b) => mem.chance(walk.stops[a].id) - mem.chance(walk.stops[b].id))[0];
    dark(old === undefined ? g : [...g, old], () => (at + 1 < walk.stops.length && upto < walk.stops.length ? visit(upto) : finish())); return;
  }
  if (at + 1 < walk.stops.length) visit(at + 1); else finish();
}
function dark(q: number[], then: () => void) { queue = q; pos = 0; after = then; firsts = []; snd.out_(); view.pow = Math.min(view.pow, 0.5); for (const i of q) { want[i] = 0; carve(i); } ask(); }
function ask() {
  at = queue[pos]; tries = 0; done = false; setMode("dark"); document.body.classList.remove("placed"); wall.active = -1; reveal[at] = 0; const prev = at - 1, c = cells[at];
  const own = walk.stops[at].carve; if (own) tell({ title: "What's missing?", line: walk.stops[at].line.replace(own, "_____") }); else tell({ title: at === 0 ? "What came first?" : "What came next?", when: at === 0 ? "" : `After: ${walk.stops[prev].title}` });
  const near = Array.from({ length: Math.min(upto, asks()) }, (_, i) => i).filter((i) => i !== at && i !== prev), r = rng((Date.now() ^ (at * 7919)) >>> 0), pick: number[] = [at];
  near.sort((a, b) => Math.abs(a - at) + 5 * r() - Math.abs(b - at) - 5 * r()); pick.push(...near.slice(0, 2)); pick.sort(() => r() - 0.5); pick.forEach(carve);
  busy = calm ? 0.05 : 0.45; Object.assign(wall.niche, { x: c.x, y: c.y }); const R = room(); stones.drop(pick, R, Math.min(0.17, (R.right - R.left) / 7)); keys(pick);
}
function keys(pick: number[]) { $("#keys").innerHTML = ""; pick.forEach((i, n) => { const b = document.createElement("button"); b.dataset.n = String(n + 1); b.textContent = walk.stops[i].title; b.dataset.i = String(i); b.addEventListener("click", () => { const s = stones.all.find((q) => q.id === i); if (s) offer(s); }); b.addEventListener("focus", () => name(i)); $("#keys").append(b); }); }
const name = (i: number) => hint(walk.stops[i].title);
function offer(s: Stone) {
  if (mode !== "dark" || done || busy > 0) return; const c = cells[at]; s.held = false; hint();
  if (s.id === at) {
    done = true; s.home = { x: c.x, y: c.y, t: 0 }; stones.all.forEach((q) => { if (q !== s) q.gone = 0.001; }); $("#keys").innerHTML = ""; const ok = tries === 0; firsts.push(ok); mem.answer(walk.stops[at].id, ok); save();
    setTimeout(() => { if (mode !== "dark") return; snd.settle(); snd.bloom(at); if (navigator.vibrate) navigator.vibrate(ok ? 25 : 12); reveal[at] = 1; flash[at] = 1.2; want[at] = ok ? 1 : 0.35; wall.niche.on = 0; document.body.classList.add("placed"); s.gone = 0.001; wall.speck(c.x, c.y, calm ? 10 : 90, { spread: 0.3, speed: 0.5, hot: ok, life: 1.1 }); tell(walk.stops[at]); }, calm ? 60 : 330);
    setTimeout(() => { if (mode !== "dark") return; if (++pos < queue.length) ask(); else after(); }, 1750);
  } else { tries++; const dx = s.x - c.x, dy = s.y - c.y, d = Math.hypot(dx, dy) || 1; s.vx = (dx / d) * 1.5 + (Math.random() - 0.5); s.vy = Math.abs(dy / d) * 0.8 + 0.7; s.spin = 9 * (Math.random() - 0.5); s.lift = 0.2; snd.knock(1); wall.speck((s.x + c.x) / 2, (s.y + c.y) / 2, 26, { speed: 0.5 }); if (navigator.vibrate) navigator.vibrate([10, 40, 10]); if (tries > 1) stones.all.forEach((q) => { q.glow = q.id === at ? 0.8 : q.glow; }); }
}
/** A tapped stone flies up by itself. */
function toss(s: Stone) { const c = cells[at]; s.held = true; stones.hand = { x: c.x, y: c.y }; setTimeout(() => { if (mode === "dark" && !done) offer(s); }, calm ? 30 : 360); }

// ---------- the whole wall ----------
function overview() { setMode("wall"); wall.active = -1; for (let i = 0; i < upto; i++) reveal[i] = 1; const k = kept(); k.forEach((p, i) => { want[i] = mem.facts.has(walk.stops[i].id) ? 0.12 + 0.88 * p ** 2 : 0; }); if (!upto) tell({ title: "Nothing is awake yet.", when: "Press Start, and rub." }); }
function finish() { overview(); setMode("end"); snd.bloom(4); setTimeout(() => snd.bloom(7), 350); setTimeout(() => snd.bloom(9), 700); }
function doors() {
  const d = $("#doors"); d.innerHTML = ""; const add = (t: string, f: () => void, main = false) => { const b = document.createElement("button"); b.className = "slab" + (main ? " main" : ""); b.textContent = t; b.addEventListener("click", () => { snd.wake(); snd.knock(0.6); f(); }); d.append(b); };
  if (mode === "wall" || mode === "end") {
    const n = walk.stops.length; if (upto < n) add(upto ? "Walk on" : "Start", () => visit(upto), true); else add("All of it, in the dark", () => dark(Array.from({ length: asks() }, (_, i) => i), finish), true);
    add("Drag time", timeIn, false); add("Carve your own", () => setMode("own")); if (walk !== everything) add("Back to everything", () => { hang(everything); load(); at = 0; overview(); }); if (mode === "end") add("The wall", overview); add("How it's made", () => { location.href = "made.html"; });
  } else if (mode === "time") add("Back to the wall", overview);
}

// ---------- dragging time ----------
let visits: number[] = [], future: (d: number) => number[] = () => [], bare: (d: number) => number[] = () => [], day = 0, moonX = 0, moonV = 0;
const slider = $<HTMLInputElement>("#time input"), LONG = 730, toDay = (v: number) => LONG * ((Math.exp((v / 1000) * 6.2) - 1) / (Math.exp(6.2) - 1)), toV = (d: number) => (1000 / 6.2) * Math.log(1 + (d / LONG) * (Math.exp(6.2) - 1));
const span = (d: number) => { if (d < 0.02) return "Right now"; if (d < 1) return `In ${Math.max(1, Math.round(d * 24))} hour${Math.round(d * 24) > 1 ? "s" : ""}`; const [n, u] = d < 14 ? [d, "day"] : d < 60 ? [d / 7, "week"] : d < 700 ? [d / 30.44, "month"] : [d / 365.25, "year"]; const k = Math.round(n); return `In ${k} ${u}${k === 1 ? "" : "s"}`; };
function timeIn() { overview(); setMode("time"); visits = []; bare = mem.future(walk.stops.slice(0, asks()).map((s) => s.id), []); for (let i = 0; i < walk.stops.length; i++) { carve(i); reveal[i] = 1; } slider.value = "0"; plan(); }
function plan() { future = visits.length ? mem.future(walk.stops.slice(0, asks()).map((s) => s.id), visits) : bare; $(".fires").innerHTML = ""; visits.forEach((v) => { const i = document.createElement("i"); i.style.left = `${toV(v) / 10}%`; $(".fires").append(i); }); drift(); }
function drift() {
  day = toDay(+slider.value); const p = future(day), n = p.reduce((a, b) => a + b, 0), m = bare(day).reduce((a, b) => a + b, 0); p.forEach((x, i) => { want[i] = x ** 2.2; });
  $(".count b").textContent = `${Math.round(n)} of ${asks()} still lit`; $(".count span").textContent = span(day) + (visits.length && Math.round(m) < Math.round(n) ? `. Without coming back: ${Math.round(m)}.` : mem.facts.size < 5 && day < 0.02 ? ". A typical memory." : ""); slider.setAttribute("aria-valuetext", `${span(day)}, ${Math.round(n)} of ${asks()} still remembered`); $<HTMLButtonElement>("#fire").disabled = false;
}
slider.addEventListener("input", drift);
$("#fire").addEventListener("click", () => { snd.wake(); if (day < 0.02) { slider.value = String(toV(3)); drift(); } if (visits.length >= 6) visits.shift(); visits = visits.filter((v) => Math.abs(toV(v) - toV(day)) > 14); visits.push(day); visits.sort((a, b) => a - b); plan(); for (let i = 0; i < asks(); i++) flash[i] = 0.5; snd.bloom(visits.length + 3); });

// ---------- your own words ----------
const box = $<HTMLTextAreaElement>("#text"), oops = $(".oops");
$("#own").addEventListener("submit", (e) => { e.preventDefault(); snd.wake(); const stops: Stop[] = read(box.value); if (stops.length < 4) { oops.textContent = "That's too short to carve. Try a few more sentences."; return; } oops.textContent = ""; hang({ id: "own", title: "Yours", stops, acts: [{ name: "", from: 0, light: [1, 0.72, 0.42], touch: "rub" }] }); snd.settle(); frame(); visit(0); });
const fill = () => { $<HTMLButtonElement>("#own .main").disabled = box.value.trim().length < 20; oops.textContent = ""; }; box.addEventListener("input", fill); fill();
$("#sample").addEventListener("click", () => { box.value = sample; fill(); }); $("#shut").addEventListener("click", () => overview());
const take = async (f?: File) => { if (!f) return; if (f.size > 3e6) { oops.textContent = "That file is too big. Up to 3 MB of plain text works."; return; } try { box.value = await f.text(); } catch { oops.textContent = "That file could not be read."; return; } fill(); if (box.value.includes("\u0000")) { box.value = ""; fill(); oops.textContent = "That isn't plain text. Try a .txt, .md or subtitle file."; } };
$("#open").addEventListener("click", () => $("#file").click()); $<HTMLInputElement>("#file").addEventListener("change", (e) => void take((e.target as HTMLInputElement).files?.[0]));
addEventListener("dragover", (e) => e.preventDefault()); addEventListener("drop", (e) => { e.preventDefault(); if (mode !== "open") { setMode("own"); void take(e.dataTransfer?.files[0]); } });

// ---------- hands ----------
const cv = $<HTMLCanvasElement>("#wall"); let gripped: Stone | undefined, press = { x: 0, y: 0, t: 0, done: false }, trail: { x: number; y: number; t: number }[] = [];
function over() { const p = toWorld(pointer.sx, pointer.sy), i = cells.findIndex((c) => Math.abs(c.x - p.x) < 0.48 && Math.abs(c.y - p.y) < 0.48); return i; }
function moveTo(e: PointerEvent) { pointer.sx = e.clientX; pointer.sy = e.clientY; pointer.touch = e.pointerType !== "mouse"; pointer.seen = true; pointer.last = performance.now(); const p = toWorld(e.clientX, e.clientY); pointer.x = p.x; pointer.y = p.y; }
cv.addEventListener("pointerdown", (e) => {
  snd.wake(); cv.setPointerCapture(e.pointerId); moveTo(e); pointer.down = true; press = { x: e.clientX, y: e.clientY, t: performance.now(), done }; trail = [];
  if (mode === "dark" && !done) { gripped = stones.at(pointer.x, pointer.y); if (gripped) { gripped.held = true; stones.hand = { x: pointer.x, y: pointer.y }; name(gripped.id); snd.knock(0.25); } } else if (mode === "walk") strike(pointer.x, pointer.y);
});
let lastP = { x: 0, y: 0 };
cv.addEventListener("pointermove", (e) => {
  for (const q of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) { moveTo(q); const m = Math.hypot(pointer.x - lastP.x, pointer.y - lastP.y); if (m < 3) { pointer.speed = mix(pointer.speed, m * 60, 0.3); const n = Math.max(1, Math.ceil(m / 0.04)); if (m > 0.001 && (!pointer.touch || pointer.down)) for (let k = 1; k <= n; k++) touchWall(mix(lastP.x, pointer.x, k / n), mix(lastP.y, pointer.y, k / n), m / n, 0); } lastP = { x: pointer.x, y: pointer.y }; }
  if (gripped) { stones.hand = { x: pointer.x, y: pointer.y }; trail.push({ x: pointer.x, y: pointer.y, t: performance.now() }); if (trail.length > 6) trail.shift(); }
  if (mode === "dark" && !gripped && !pointer.touch) { const s = stones.at(pointer.x, pointer.y); hint(s && !done ? walk.stops[s.id].title : ""); }
  if (mode === "wall" && !pointer.touch) { const i = over(); tell(i >= 0 && i < upto ? { title: walk.stops[i].title, when: walk.stops[i].when } : undefined); cv.style.cursor = i >= 0 ? "pointer" : "default"; } else cv.style.cursor = "";
});
function release() {
  pointer.down = false; const quick = performance.now() - press.t < 260 && Math.hypot(pointer.sx - press.x, pointer.sy - press.y) < 9;
  if (gripped) { const s = gripped; gripped = undefined; s.held = false; hint(); const c = cells[at], d = Math.hypot(s.x - c.x, s.y - c.y); if (quick) toss(s); else if (d < 0.32) offer(s); else if (trail.length > 1) { const a = trail[0], b = trail[trail.length - 1], dt = Math.max(0.016, (b.t - a.t) / 1000); s.vx = clamp((b.x - a.x) / dt, -5, 5); s.vy = clamp((b.y - a.y) / dt, -5, 5); } }
  else if (mode === "walk" && done && press.done && pointer.touch && Math.abs(pointer.sx - press.x) > 56 && Math.abs(pointer.sx - press.x) > 1.4 * Math.abs(pointer.sy - press.y)) { if (pointer.sx < press.x) next(); else if (at > 0) visit(at - 1); }     // swipe
  else if (quick && mode === "walk" && done && press.done) next(); else if (quick && mode === "wall") { const i = over(); if (i >= 0) { if (i <= upto) visit(i); else if (walk.stops[i]) { flash[i] = 0.4; snd.knock(0.4); } } }
}
cv.addEventListener("pointerup", release); cv.addEventListener("pointercancel", () => { pointer.down = false; if (gripped) { gripped.held = false; gripped = undefined; } });
go.addEventListener("click", () => { snd.wake(); next(); }); $("#see").addEventListener("click", () => { snd.wake(); snd.knock(0.4); if (mode === "wall") visit(Math.min(at, upto, walk.stops.length - 1)); else overview(); });
const ear = $("#ear"); ear.setAttribute("aria-pressed", String(snd.on)); ear.addEventListener("click", () => ear.setAttribute("aria-pressed", String(snd.toggle())));
addEventListener("keydown", (e) => {
  if ((e.target as HTMLElement).matches("textarea, input, summary, a")) return; const onButton = (e.target as HTMLElement).matches("button"); snd.wake();
  if (e.key === "Escape" && mode !== "open") overview();
  else if ((e.key === " " || e.key === "Enter" || e.key === "ArrowRight") && !(onButton && e.key !== "ArrowRight")) { e.preventDefault(); if (mode === "open") { if (wall.title.on === 1) begin(); } else if (mode === "walk") { if (done) next(); else awake(); } }
  else if (e.key === "ArrowLeft" && mode === "walk" && at > 0) visit(at - 1); else if (mode === "dark" && "123".includes(e.key)) { const b = $("#keys").children[+e.key - 1] as HTMLElement | undefined; b?.click(); }
});
stones.onKnock = (f, x, y) => { snd.knock(f); if (f > 0.3) wall.speck(x, y + 0.1, Math.min(14, Math.round(f * 12)), { speed: 0.25 }); };
wall.canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); trouble("The lamp went out.", "Your browser took the graphics back. Everything you woke is saved."); });
addEventListener("resize", () => frame()); document.addEventListener("visibilitychange", () => { last = performance.now(); });


// ---------- one tick ----------
let last = performance.now(), clock = 0, ready = 0, lazy = 0; const light: P & number[] = [1, 0.72, 0.42] as never;
function tick(dt: number) {
  clock += dt; busy = Math.max(0, busy - dt); const e = (k: number) => 1 - Math.exp(-k * dt);
  // camera: a heavy thing on a spring
  for (const k of ["x", "y", "z"] as const) { if (calm) { wall.cam[k] += (target[k] - wall.cam[k]) * e(14); continue; } const s = 26, c = 9.4; vel[k] += (s * (target[k] - wall.cam[k]) - c * vel[k]) * dt; wall.cam[k] += vel[k] * dt; }
  // the lamp hangs from your hand
  const z = wall.cam.z, far = (z / 1.5) ** 2, idle = !pointer.seen || performance.now() - pointer.last > (pointer.touch && !pointer.down ? 900 : 3500), big = mode === "wall" || mode === "time" || mode === "end" || mode === "own"; let tx = pointer.x, ty = pointer.y;
  if (pointer.seen) { const p = toWorld(pointer.sx, pointer.sy); tx = p.x; ty = p.y - (pointer.touch ? 0.05 * z : 0); pointer.x = p.x; pointer.y = p.y; }
  if (idle || (pointer.touch && !pointer.down)) { const c = mode === "open" ? { x: 0, y: 0 } : big ? target : cells[at] ?? target, w = calm ? 0 : 1; tx = c.x + z * (0.10 * Math.sin(clock * 0.7) * w - 0.06); ty = c.y + z * (0.055 * Math.sin(clock * 1.13) * w - 0.06); }
  if (mode === "dark" && !done && gripped === undefined && idle) ty += 0.1 * z;
  lampV.x += (90 * (tx - wall.lamp.x) - 13 * lampV.x) * dt; lampV.y += (90 * (ty - wall.lamp.y) - 13 * lampV.y) * dt; wall.lamp.x += lampV.x * dt; wall.lamp.y += lampV.y * dt; wall.lamp.far = far;
  const flick = calm ? 1 : 1 + 0.045 * Math.sin(clock * 11.3) * Math.sin(clock * 7.1) + 0.03 * Math.sin(clock * 23.7); const goal = mode === "dark" ? 0.17 : mode === "open" ? 1.15 : mode === "time" ? 0.3 : big ? 0.75 : 1; view.pow += (goal - view.pow) * e(view.pow > goal ? 5 : 2.2); wall.lamp.pow = view.pow * flick; view.moon += ((mode === "dark" ? 0.5 : big ? 0.2 : 0.06) - view.moon) * e(3); wall.moon = view.moon; wall.lamp.flame = big ? 0.35 : 1;
  const L = big ? [1, 0.74, 0.46] : walk.acts[actOf(at)].light; L.forEach((v, i) => { light[i] += ((mode === "open" ? [1, 0.7, 0.4][i] : v) - light[i]) * e(1.6); }); wall.lamp.color = [light[0], light[1], light[2]];
  // press and hold: current runs through the grooves
  if (mode === "walk" && !done && walk.acts[actOf(at)].touch === "hold") { show[at] = clamp(show[at] + (pointer.down ? dt / 1.5 : -dt * 0.8), 0, 1); snd.hum(pointer.down ? 0.3 + show[at] : 0); glow[at] = show[at] * 0.7; if (pointer.down) { view.pow = mix(view.pow, 1.5, 0.05); if (Math.random() < 0.5) wall.speck(pointer.x, pointer.y, 1, { spread: 0.05, speed: 0.7, hot: true, life: 0.4, size: 0.005 }); } if (show[at] >= 1) awake(); }
  if (!pointer.down || idle) pointer.speed *= 1 - e(9); snd.rub(mode === "open" || (mode === "walk" && !done && walk.acts[actOf(at)].touch === "rub") ? pointer.speed : 0);
  wall.hint += ((mode === "walk" && !done ? 0.26 + (calm ? 0 : 0.07 * Math.sin(clock * 2)) + 0.3 * Math.min(1, prog) : 0) - wall.hint) * e(1.8);
  if (wall.title.on < 1 && wall.title.on > 0) wall.title.on = Math.max(0, wall.title.on - dt * 1.15);
  const n = walk.stops.length; for (let i = 0; i < n; i++) {
    if (!(mode === "walk" && i === at && !done)) show[i] += clamp(reveal[i] - show[i], -dt * 1.6, dt * (mode === "dark" ? 2.4 : 1.25)); flash[i] = Math.max(0, flash[i] - dt * 0.75); const near = mode === "dark" && i === at - 1 ? Math.max(0.55, want[i]) : mode === "walk" ? want[i] * 0.42 : want[i]; if (!(mode === "walk" && i === at && !done)) glow[i] += (near - glow[i]) * e(mode === "time" ? 9 : 3.4);
    const veil = mode === "dark" && i !== at - 1 && !(i === at && done) ? 0 : 1; wall.state[i * 4] = mode === "dark" && !veil ? Math.min(show[i], Math.max(0, wall.state[i * 4] - dt * 1.4)) : show[i]; wall.state[i * 4 + 1] = glow[i] * veil; wall.state[i * 4 + 2] = flash[i] ** 2;
  }
  wall.walked += (((mode === "open" ? 0 : mode === "dark" ? at : upto) + 0.5) / 49 - wall.walked) * e(2.2);
  if (mode === "dark") { if (busy <= 0 && !done) wall.niche.on += (1 - wall.niche.on) * e(6); const R = room(); wall.floor = R.floor; stones.step(dt, R); if (!done && !gripped) for (const s of stones.all) if (!s.held && !s.home && !s.gone && s.vy < 0.4 && Math.hypot(s.x - cells[at].x, s.y - cells[at].y) < 0.17) { offer(s); break; } }
  else { wall.floor = 1e5; stones.step(dt, room()); }
  wall.stones = stones.all.map((s) => ({ x: s.x, y: s.y - s.lift * 0.05, r: s.r * (1 + s.lift * 0.25), turn: s.turn, art: s.id, seed: s.seed, lift: s.lift, alpha: s.alpha, glow: s.glow + (s.held ? 0.35 : 0), show: 1 }));
  for (const b of $("#keys").children as unknown as HTMLElement[]) { const s = stones.all.find((q) => q.id === +b.dataset.i!); if (s) { const p = toScreen(s.x, s.y), d = (s.r * 2 * H) / z; b.style.cssText = `left:${p.x}px;top:${p.y}px;width:${d}px;height:${d}px`; } }
  if (!calm && Math.random() < dt * 16) wall.speck(wall.lamp.x, wall.lamp.y, 1, { spread: 0.36 * z, speed: 0.03, still: true, size: 0.0032 * z, life: 5 });
  if (mode === "time") { const w = slider.clientWidth, x = (+slider.value / 1000) * w; if (calm) moonX = x; else { moonV += (190 * (x - moonX) - 17 * moonV) * dt; moonX += moonV * dt; } $(".moon").style.transform = `translateX(${moonX}px) rotate(${moonX / 27}rad)`; }
  if (ready < n) { if (clock > 0.6 && ++lazy % 3 === 0) carve(ready++); } else if (ready !== n) ready = n;
}
/** True when only the flame flickers and dust drifts: nobody is touching, nothing is waking, the camera is home. */
const resting = (now: number) => !pointer.down && now - pointer.last > 1200 && Math.abs(vel.x) + Math.abs(vel.y) + Math.abs(vel.z) < 0.004 && !flash.some((f) => f > 0) && wall.title.on !== 0.999 && (mode !== "dark" || stones.all.every((q) => Math.abs(q.vx) + Math.abs(q.vy) < 0.05 && !q.held && !q.home)) && (mode !== "time" || Math.abs(moonV) < 1);
let odd = false, covered = 0;
function loop(now: number) {
  requestAnimationFrame(loop); if (mode === "trouble") return;
  covered = mode === "own" ? covered + 1 : 0; if (covered > 50) { last = now; return; }                         // the paper hides the wall
  if (ready >= walk.stops.length && resting(now)) { odd = !odd; if (odd) return; }                              // at rest, every other frame is enough
  const raw = (now - last) / 1000; last = now; const dt = Math.min(0.05, Math.max(0.001, raw)); tick(dt); wall.draw(dt);
  if (clock > 1 && raw < 0.4 && !resting(now)) { wall.slow = mix(wall.slow, raw, 0.09); if (wall.slow > 0.0225 && wall.scale > 0.45) { wall.scale *= 0.82; wall.slow = 0.0165; frame(); } }
}

hang(everything); load(); if (upto) for (const [i, p] of kept().entries()) want[i] = mem.facts.has(walk.stops[i].id) ? p ** 2 : 0; frame(true); wall.lamp.x = -0.3; wall.lamp.y = -0.2;
const start = () => { const to = location.hash.slice(1); if (to === "wall" || to === "time" || to === "own") { overview(); if (to === "time") timeIn(); if (to === "own") setMode("own"); frame(true); } else { openTitle(); setMode("open"); frame(true); } document.body.classList.add("lit"); requestAnimationFrame((t) => { last = t; loop(t); }); };
Promise.race([document.fonts.load('700 40px "Alegreya SC"', "Rub the dark awake."), new Promise((r) => setTimeout(r, 2500))]).then(start, start);
if (import.meta.env.DEV) window.wall = { tick, wall, visit, dark, overview, finish, timeIn, awake, next, stones, setMode, get mem() { return mem; }, get state() { return { mode, at, upto, done, prog }; }, pointer, set upto(n: number) { upto = n; for (let i = 0; i < n; i++) reveal[i] = show[i] = 1; }, step(s: number) { for (let t = 0; t < s; t += 1 / 60) tick(1 / 60); wall.draw(1 / 60); } };
