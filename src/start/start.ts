import "./start.css";
import { everything } from "../walks/everything";
import { draw } from "../world/glyphs";
import { cut } from "../world/pen";
import { spiral } from "../world/spiral";
import { trailMap } from "../world/trail";
import { Wall } from "../world/wall";

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!, calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x)), ease = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); };

// ---------- who is here ----------
let back = false; try { back = (JSON.parse(localStorage.getItem("lifelong-recall.1") ?? "null")?.upto ?? 0) > 1; } catch { /* storage is off */ }
if (back) $("#skip").textContent = "Welcome back, skip ahead";
addEventListener("keydown", (e) => { if ((e.key === "Enter" && e.target === document.body) || e.key === "Escape") location.href = "play.html"; });
if (!calm) addEventListener("pointermove", (e) => { document.body.style.setProperty("--lx", `${e.clientX}px`); document.body.style.setProperty("--ly", `${e.clientY}px`); }, { passive: true });

// ---------- the guess ----------
for (const b of document.querySelectorAll<HTMLButtonElement>("[data-pick]")) b.addEventListener("click", () => {
  const right = b.dataset.pick === "back"; document.querySelectorAll<HTMLElement>("[data-pick]").forEach((q) => { q.toggleAttribute("data-off", q !== b); q.setAttribute("aria-pressed", String(q === b)); });
  const row = (n: string, v: number, low = false) => `<span>${n}</span><i${low ? ' class="low"' : ""} style="width:${v}%"></i><em>${v}</em>`;
  $(".answer").innerHTML = `<h3>${right ? "Yes. Saying it back wins." : "Only at first. Then it flips."}</h3><h4>Five minutes later</h4><div class="row">${row("Reads again", 81, true)}${row("Says it back", 75)}</div><h4>A week later</h4><div class="row">${row("Reads again", 42, true)}${row("Says it back", 56)}</div><small>Percent remembered. <a href="how.html#sources">Roediger and Karpicke, 2006</a></small>`;
});

// ---------- three small pictures, lit by the same engine as the real wall ----------
type Scene = (t: number, dt: number) => void; const cells = spiral(49), HAND = 27, FIRE = 25, BEFORE = 24, SIZE = 256;
const views = [...document.querySelectorAll<HTMLCanvasElement>("canvas[data-scene]")].map((c) => ({ c, g: c.getContext("2d")!, name: c.dataset.scene!, seen: false, drawn: false }));
function light() {
  const gl = document.createElement("canvas"), wall = new Wall(gl, SIZE), scratch = document.createElement("canvas"), M = 96, mask = new Uint8Array(M * M), cx = (i: number) => cells[i];
  wall.setCells(cells); wall.setPath(trailMap(cells)); wall.walked = 1; const ready = new Set<number>(), carve = (i: number) => { if (ready.has(i)) return; ready.add(i); const s = everything.stops[i]; cut(draw(s.id), SIZE, scratch); wall.setArt(i, scratch); }; [HAND, FIRE, BEFORE, 23, 26].forEach(carve);
  const st = (i: number, r: number, g = 0, f = 0) => { wall.state[i * 4] = r; wall.state[i * 4 + 1] = g; wall.state[i * 4 + 2] = f; }; let lastWake = -1;
  const lamp = (x: number, y: number, pow: number, color: [number, number, number], far = 1) => Object.assign(wall.lamp, { x, y, pow, color, far, flame: far > 2 ? 0.3 : 1 });
  const scenes: Record<string, Scene> = {
    wake(time) {
      const T = 7, t = time % T, p = cx(HAND), k = clamp(t / 3.4), y = (k - 0.5) * 0.74, x = 0.33 * Math.cos(k * Math.PI * 9); wall.state.fill(0); if (t < lastWake) mask.fill(0); lastWake = t; Object.assign(wall.cam, { x: p.x, y: p.y, z: 1.0 });
      if (t < 3.4) { const u = x / 0.82 + 0.5, v = y / 0.82 + 0.5; for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const d = Math.hypot(i / M - u, j / M - v) / 0.15; if (d < 1) mask[j * M + i] = Math.min(255, mask[j * M + i] + 120 * (1 - d * d)); } if (Math.random() < 0.6) wall.speck(p.x + x, p.y + y, 2, { spread: 0.05, speed: 0.12 }); }
      wall.setMask(mask, M); wall.active = HAND; wall.hint = 0.16; const done = t > 3.4; st(HAND, done ? 1 : 0, 0, done ? clamp(1.1 - (t - 3.4) * 0.8) ** 2 : 0); const out = clamp((T - t) / 0.5); lamp(p.x + (done ? 0.16 * Math.sin(t) : x), p.y + (done ? -0.12 : y), 1.05 * out, [1, 0.66, 0.34]); wall.moon = 0.05; wall.niche.on = 0; wall.floor = 1e5; wall.stones = [];
    },
    dark(time) {
      const T = 6, t = time % T, p = cx(FIRE), q = cx(BEFORE), dx = q.x - p.x, dy = q.y - p.y; wall.state.fill(0); wall.active = -1; wall.hint = 0; Object.assign(wall.cam, { x: p.x + dx * 0.36, y: p.y + dy * 0.3 + 0.16, z: 1.62 }); st(BEFORE, 1, 0.7);
      const floor = wall.cam.y + 0.66, lift = ease((t - 0.9) / 1.0), over = Math.sin(clamp((t - 1.9) / 0.5) * Math.PI) * 0.03, put = t > 2.3, r = 0.165, bx = wall.cam.x + 0.5; wall.floor = floor; const w = ease((t - 2.3) / 0.35), end = clamp((T - t) / 0.4);
      const stone = (art: number, x: number, y: number, alpha: number, lifted = 0) => ({ x, y, r: r * (1 + lifted * 0.2), turn: 0.12 * Math.sin(art), art, seed: art % 6, lift: lifted * 0.3, alpha, glow: lifted * 0.35, show: 1 }), drop = (d: number) => floor - r - 0.9 * Math.max(0, 1 - t / 0.35 + d) ** 2;
      wall.stones = [stone(23, bx - 0.86, drop(0.1), 1 - w), stone(26, bx, drop(0.3), 1 - w), stone(FIRE, bx - 0.43 + (p.x - bx + 0.43) * lift, drop(0) + (p.y - floor + r) * lift - over, 1 - w, put ? 0 : clamp(lift * 3) * (1 - w))];
      Object.assign(wall.niche, { x: p.x, y: p.y, on: (1 - w) * clamp(t * 3) }); st(FIRE, put ? clamp((t - 2.3) * 1.6) : 0, put ? 0.95 * end : 0, put ? clamp(1.1 - (t - 2.4) * 0.9) ** 2 : 0); lamp(wall.stones[2].x - 0.1, wall.stones[2].y - 0.1, 0.24, [1, 0.7, 0.4]); wall.moon = 0.55;
    },
    time(time) {
      const T = 9, t = time % T, a = clamp(t / 4.6), b = clamp((t - 5.4) / 3.2), back2 = t > 5.0; wall.active = -1; wall.hint = 0; wall.niche.on = 0; wall.floor = 1e5; wall.stones = []; Object.assign(wall.cam, { x: 0, y: 0, z: 7.6 });
      for (let i = 0; i < 49; i++) { if (ready.has(i)) st(i, 1, 0); const half = 0.35 + 1.5 * ((i * 0.618) % 1), f = back2 ? Math.exp(-b / (half * 5)) : Math.exp(-(a * 1.9) / half); wall.state[i * 4 + 1] = i === 48 ? 0 : f ** 1.6 * (back2 ? clamp((t - 5) * 2.5) + (1 - clamp((t - 5) * 2.5)) * Math.exp(-1.9 / half) ** 1.6 : 1); wall.state[i * 4 + 2] = back2 ? 0.5 * clamp(1 - (t - 5) * 1.6) ** 2 : 0; } lamp(3.4 * Math.sin(t * 0.7), 2, 0.3, [1, 0.74, 0.46], 24); wall.moon = 0.22;
    },
  };
  let turn = 0, next = 0, clock = 0, last = 0, slow = 0, res = 1; const io = new IntersectionObserver((es) => es.forEach((e) => { const v = views.find((q) => q.c === e.target); if (v) v.seen = e.isIntersecting; }), { threshold: 0.25 }); views.forEach((v) => io.observe(v.c));
  const paint = (v: (typeof views)[number], t: number, dt: number) => { const w = Math.round(v.c.clientWidth * Math.min(1.5, devicePixelRatio || 1) * res), h = Math.round(v.c.clientHeight * Math.min(1.5, devicePixelRatio || 1) * res); if (!w || !h) return; if (v.c.width !== w || v.c.height !== h) { v.c.width = w; v.c.height = h; } if (gl.width !== w || gl.height !== h) { gl.width = w; gl.height = h; } const keep = wall.specks; if (v.name !== "wake") wall.specks = []; scenes[v.name](t, dt); wall.draw(v.name === "wake" ? dt : 0); wall.specks = keep; v.g.drawImage(gl, 0, 0); v.drawn = true; };
  const loop = (now: number) => {
    requestAnimationFrame(loop); const raw = (now - last) / 1000; last = now; if (document.hidden) return; const dt = clamp(raw, 0.001, 0.05); clock += dt; if (next < 49) { if (Math.round(now / 16) % 3 === 0) carve(next++); } else if (raw < 0.3) { slow += (raw - slow) * 0.05; if (slow > 0.021 && res > 0.55) { res *= 0.85; slow = 0.016; } }
    turn++; const on = views.filter((v) => v.seen), share = res < 0.75 ? on.length : 1;      // on a slow machine the pictures take turns
    for (const [k, v] of on.entries()) if ((share === 1 || turn % share === k) && (v.name !== "time" || next >= 49)) paint(v, clock + (v.name === "dark" ? 2.2 : 0), dt * share);
  };
  if (calm) { while (next < 49) carve(next++); const still = () => views.forEach((v) => { if (v.name === "wake") { for (let t = 0; t < 4.6; t += 0.05) scenes.wake(t, 0.05); wall.specks = []; } paint(v, v.name === "wake" ? 4.8 : v.name === "dark" ? 4 : 2.2, 0.001); }); still(); addEventListener("resize", still); } else requestAnimationFrame((t) => { last = t; loop(t); });
  if (import.meta.env.DEV) (window as unknown as { start: unknown }).start = { wall, scenes, paint, views, carve, gl, at: cx };
}
// The page is whole before this runs: each picture already has a still behind it, and keeps it if the browser can't draw.
const go = () => { try { light(); } catch { /* the stills stay */ } }; if ("requestIdleCallback" in window) requestIdleCallback(go, { timeout: 600 }); else setTimeout(go, 200);
