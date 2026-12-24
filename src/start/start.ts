import "./site";
import { calm, clamp, ease, cells, later, Stage, stops, Heavy, type View } from "./stage";
import { everything } from "../walks/everything";

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
let back = false; try { back = (JSON.parse(localStorage.getItem("lifelong-recall.1") ?? "null")?.upto ?? 0) > 1; } catch { /* storage is off */ }
if (back) { $("#start").textContent = "Carry on"; $("#start").setAttribute("href", "play.html#wall"); }

// ---------- the guess ----------
for (const b of document.querySelectorAll<HTMLButtonElement>("[data-pick]")) b.addEventListener("click", () => {
  const right = b.dataset.pick === "back"; document.querySelectorAll<HTMLElement>("[data-pick]").forEach((q) => { q.toggleAttribute("data-off", q !== b); q.setAttribute("aria-pressed", String(q === b)); });
  const row = (n: string, v: number, low = false) => `<span>${n}</span><i${low ? ' class="low"' : ""} style="width:${v}%"></i><em>${v}</em>`;
  $(".answer").innerHTML = `<h3>${right ? "Yes. Saying it back wins." : "Only at first. Then it flips."}</h3><h4>Five minutes later</h4><div class="row">${row("Reads again", 81, true)}${row("Says it back", 75)}</div><h4>A week later</h4><div class="row">${row("Reads again", 42, true)}${row("Says it back", 56)}</div><small>Percent remembered. <a href="made.html#sources">Roediger and Karpicke, 2006</a></small>`;
});

// ---------- the wall behind the sentence: light it and it glows, leave it and it fades ----------
const lit = new Float32Array(49), fade = Float32Array.from(cells, (_, i) => 0.09 + 0.16 * ((i * 0.618) % 1)), now = $(".now"); let said = -1, path = 0, away = 9;
const lx = new Heavy(0, 46, 11), ly = new Heavy(0, 46, 11), tint: [number, number, number] = [1, 0.7, 0.4];
function hero(t: number, dt: number, v: View, s: Stage) {
  const A = v.c.clientWidth / v.c.clientHeight, wide = innerWidth >= 900, z = wide ? Math.max(3.5, 5.6 / A) : 3.15 / A, cx = wide ? -0.23 * A * z : 0, cy = 0, left = wide ? cx - A * z * 0.02 : -9; s.cam(cx, cy, z);
  const inside = (i: number) => cells[i].x - 0.42 > left && Math.abs(cells[i].y - cy) < z / 2 && cells[i].x - 0.4 < cx + (A * z) / 2; const walk = cells.map((_, i) => i).filter(inside);
  let x: number, y: number; away = v.hand ? 0 : away + dt;
  if (away < 1.6 && v.hand) { x = cx + (v.hand.x - 0.5) * A * z; y = cy + (v.hand.y - 0.5) * z; } else { path = (path + dt * 0.62) % walk.length; const k = Math.floor(path), f = ease((path - k) * 1.6 - 0.6), a = cells[walk[k]], b = cells[walk[(k + 1) % walk.length]]; x = a.x + (b.x - a.x) * f; y = a.y + (b.y - a.y) * f + 0.06 * Math.sin(t * 2.1); }
  if (calm) { x = cells[walk[3]].x; y = cells[walk[3]].y; lx.x = x; ly.x = y; } lx.to(x, dt); ly.to(y, dt); let near = -1, best = 0.62;
  for (const i of walk) { const d = Math.hypot(cells[i].x - lx.x, cells[i].y - ly.x); if (d < best) { best = d; near = i; } if (calm) lit[i] = i < walk[6] ? 0.8 : 0.1; else if (d < 0.5) lit[i] = Math.min(1, lit[i] + dt * 2.6); else lit[i] *= Math.exp(-fade[i] * dt); s.st(i, 1, lit[i] ** 1.6 * 0.95); }
  const act = everything.acts.filter((a) => a.from <= Math.max(0, near)).pop()!; act.light.forEach((q, k) => { tint[k] += (q * 0.35 + [1, 0.7, 0.4][k] * 0.65 - tint[k]) * Math.min(1, dt * 2); });
  if (near !== said && near >= 0) { said = near; now.replaceChildren(Object.assign(document.createElement("b"), { textContent: stops[near].title }), stops[near].when); }
  s.lamp(lx.x, ly.x - 0.06, 1.15 * (1 + 0.04 * Math.sin(t * 11.3) * Math.sin(t * 7.1)), tint, 1.9); s.wall.moon = 0.07; if (!calm && Math.random() < dt * 10) s.wall.speck(lx.x, ly.x, 1, { spread: 1.1, speed: 0.03, still: true, size: 0.011, life: 5 });
}

// ---------- three small pictures of the three things you do ----------
const HAND = 27, FIRE = 25, BEFORE = 24, M = 96, mask = new Uint8Array(M * M); let lastWake = -1;
const scenes: Record<string, View["scene"]> = {
  wake(time, _dt, _v, s) {
    const w = s.wall, T = 7, t = time % T, p = cells[HAND], k = clamp(t / 3.4), y = (k - 0.5) * 0.74, x = 0.33 * Math.cos(k * Math.PI * 9); if (t < lastWake) mask.fill(0); lastWake = t; s.cam(p.x, p.y, 1);
    if (t < 3.4) { const u = x / 0.82 + 0.5, v = y / 0.82 + 0.5; for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const d = Math.hypot(i / M - u, j / M - v) / 0.15; if (d < 1) mask[j * M + i] = Math.min(255, mask[j * M + i] + 120 * (1 - d * d)); } if (Math.random() < 0.6) w.speck(p.x + x, p.y + y, 2, { spread: 0.05, speed: 0.12 }); }
    w.setMask(mask, M); w.active = HAND; w.hint = 0.16; const done = t > 3.4; s.st(HAND, done ? 1 : 0, 0, done ? clamp(1.1 - (t - 3.4) * 0.8) ** 2 : 0); s.lamp(p.x + (done ? 0.16 * Math.sin(t) : x), p.y + (done ? -0.12 : y), 1.05 * clamp((T - t) / 0.5), [1, 0.66, 0.34]);
  },
  dark(time, _dt, _v, s) {
    const w = s.wall, T = 6, t = time % T, p = cells[FIRE], q = cells[BEFORE], dx = q.x - p.x, dy = q.y - p.y; s.cam(p.x + dx * 0.36, p.y + dy * 0.3 + 0.16, 1.62); s.st(BEFORE, 1, 0.7);
    const floor = w.cam.y + 0.66, lift = ease((t - 0.9) / 1.0), over = Math.sin(clamp((t - 1.9) / 0.5) * Math.PI) * 0.03, put = t > 2.3, r = 0.165, bx = w.cam.x + 0.5; w.floor = floor; const k = ease((t - 2.3) / 0.35), end = clamp((T - t) / 0.4);
    const stone = (art: number, x: number, y: number, alpha: number, lifted = 0) => ({ x, y, r: r * (1 + lifted * 0.2), turn: 0.12 * Math.sin(art), art, seed: art % 6, lift: lifted * 0.3, alpha, glow: lifted * 0.35, show: 1 }), drop = (d: number) => floor - r - 0.9 * Math.max(0, 1 - t / 0.35 + d) ** 2;
    w.stones = [stone(23, bx - 0.86, drop(0.1), 1 - k), stone(26, bx, drop(0.3), 1 - k), stone(FIRE, bx - 0.43 + (p.x - bx + 0.43) * lift, drop(0) + (p.y - floor + r) * lift - over, 1 - k, put ? 0 : clamp(lift * 3) * (1 - k))];
    Object.assign(w.niche, { x: p.x, y: p.y, on: (1 - k) * clamp(t * 3) }); s.st(FIRE, put ? clamp((t - 2.3) * 1.6) : 0, put ? 0.95 * end : 0, put ? clamp(1.1 - (t - 2.4) * 0.9) ** 2 : 0); s.lamp(w.stones[2].x - 0.1, w.stones[2].y - 0.1, 0.24, [1, 0.7, 0.4]); w.moon = 0.55;
  },
  time(time, _dt, _v, s) {
    const T = 9, t = time % T, a = clamp(t / 4.6), b = clamp((t - 5.4) / 3.2), back2 = t > 5.0; s.cam(0, 0, 7.6); s.wall.walked = 1;
    for (let i = 0; i < 49; i++) { const half = 0.35 + 1.5 * ((i * 0.618) % 1), f = back2 ? Math.exp(-b / (half * 5)) : Math.exp(-(a * 1.9) / half); s.st(i, 1, i === 48 ? 0 : f ** 1.6 * (back2 ? clamp((t - 5) * 2.5) + (1 - clamp((t - 5) * 2.5)) * Math.exp(-1.9 / half) ** 1.6 : 1), back2 ? 0.5 * clamp(1 - (t - 5) * 1.6) ** 2 : 0); } s.lamp(3.4 * Math.sin(t * 0.7), 2, 0.3, [1, 0.74, 0.46], 24); s.wall.moon = 0.22;
  },
};
later(() => {
  const s = new Stage(Math.min(screen.width, screen.height) < 700 ? 256 : 384, [0, 1, 2, 3, 4, 5, 6, 7, 8, 23, 24, 25, 26, 27]); if (calm) for (let t = 0; t < 4.6; t += 0.05) scenes.wake(t, 0.05, null as never, s); s.wall.specks = [];
  s.add($<HTMLCanvasElement>("#hero"), hero); const at: Record<string, number> = calm ? { wake: 4.8, dark: 4, time: 2.2 } : { wake: 0, dark: 2.2, time: 0 };
  document.querySelectorAll<HTMLCanvasElement>("canvas[data-scene]").forEach((c) => s.add(c, scenes[c.dataset.scene!], { at: at[c.dataset.scene!], all: c.dataset.scene === "time" })); document.documentElement.classList.add("lit");
  if (import.meta.env.DEV) (window as unknown as { stage: unknown }).stage = s;
});
