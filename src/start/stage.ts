/** One wall, lit by the same engine as the tool, copied into as many pictures as a page needs. */
import { everything } from "../walks/everything";
import { draw } from "../world/glyphs";
import { cut } from "../world/pen";
import { spiral } from "../world/spiral";
import { trailMap } from "../world/trail";
import { Wall } from "../world/wall";

export const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x)), ease = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); };
export const cells = spiral(49), stops = everything.stops, idx = (id: string) => stops.findIndex((s) => s.id === id);

export interface View {
  c: HTMLCanvasElement; g: CanvasRenderingContext2D; seen: boolean; t: number;
  /** Where a finger or mouse is over this picture, 0 to 1 each way. Null when nobody is there. */
  hand: { x: number; y: number } | null;
  scene: (t: number, dt: number, v: View, s: Stage) => void;
  /** A picture that only needs drawing when `dirty` is set. */
  still: boolean; dirty: boolean; all: boolean; at: number; after?: (ms: number) => void;
}

export class Stage {
  gl = document.createElement("canvas"); wall: Wall; ready = new Set<number>(); views: View[] = [];
  private scratch = document.createElement("canvas"); private next = 0; private res = 1; private slow = 0; private turn = 0; private last = 0; private n = 0;
  private io = new IntersectionObserver((es) => es.forEach((e) => { const v = this.views.find((q) => q.c === e.target); if (v) { v.seen = e.isIntersecting; v.dirty = true; } }), { threshold: 0.05 });
  constructor(public size: number, first: number[] = []) {
    this.wall = new Wall(this.gl, size); this.wall.setCells(cells); this.wall.setPath(trailMap(cells)); first.forEach((i) => this.carve(i));
    if (calm) for (let i = 0; i < 49; i++) this.carve(i);
    addEventListener("resize", () => this.views.forEach((v) => { v.dirty = true; if (calm) this.paint(v, 0.001); }));
    requestAnimationFrame((t) => { this.last = t; this.loop(t); });
  }
  carve(i: number) { if (this.ready.has(i)) return; this.ready.add(i); cut(draw(stops[i].id), this.size, this.scratch); this.wall.setArt(i, this.scratch); }
  st(i: number, r: number, g = 0, f = 0) { const s = this.wall.state; s[i * 4] = this.ready.has(i) ? r : 0; s[i * 4 + 1] = g; s[i * 4 + 2] = f; }
  /** Everything a scene doesn't set goes back to plain dark rock. */
  clear() { const w = this.wall; w.state.fill(0); w.active = -1; w.hint = 0; w.niche.on = 0; w.floor = 1e5; w.stones = []; w.moon = 0.05; w.walked = 0; }
  lamp(x: number, y: number, pow: number, color: [number, number, number] = [1, 0.68, 0.36], far = 1) { Object.assign(this.wall.lamp, { x, y, pow, color, far, flame: far > 2 ? 0.3 : 1 }); }
  cam(x: number, y: number, z: number) { Object.assign(this.wall.cam, { x, y, z }); }
  add(c: HTMLCanvasElement, scene: View["scene"], o: { still?: boolean; all?: boolean; at?: number; after?: View["after"] } = {}) {
    const v: View = { c, g: c.getContext("2d")!, seen: false, t: o.at ?? 0, hand: null, scene, still: !!o.still, dirty: true, all: !!o.all, at: o.at ?? 0, after: o.after }; this.views.push(v); this.io.observe(c);
    const put = (e: PointerEvent) => { const b = c.getBoundingClientRect(); v.hand = { x: clamp((e.clientX - b.left) / b.width), y: clamp((e.clientY - b.top) / b.height) }; v.dirty = true; if (calm) this.paint(v, 0.001); };
    c.addEventListener("pointermove", put, { passive: true }); c.addEventListener("pointerdown", put, { passive: true }); for (const k of ["pointerleave", "pointercancel"] as const) c.addEventListener(k, () => { v.hand = null; v.dirty = true; });
    if (calm) this.paint(v, 0.001); return v;
  }
  paint(v: View, dt: number) {
    const r = Math.min(1.5, devicePixelRatio || 1) * this.res, w = Math.round(v.c.clientWidth * r), h = Math.round(v.c.clientHeight * r); if (!w || !h) return; if (v.c.width !== w || v.c.height !== h) { v.c.width = w; v.c.height = h; } if (this.gl.width !== w || this.gl.height !== h) { this.gl.width = w; this.gl.height = h; }
    const time = !!v.after && this.n++ % 30 === 0, a = time ? performance.now() : 0; this.clear(); v.scene(v.t, dt, v, this); this.wall.draw(dt);
    if (time) { this.wall.gl.readPixels(0, 0, 1, 1, this.wall.gl.RGBA, this.wall.gl.UNSIGNED_BYTE, new Uint8Array(4)); v.after!(performance.now() - a); }      // waits until the picture is really finished
    v.g.drawImage(this.gl, 0, 0); v.dirty = false;
  }
  private loop(now: number) {
    if (calm) return; requestAnimationFrame((t) => this.loop(t)); const raw = (now - this.last) / 1000; this.last = now; if (document.hidden) return; const dt = clamp(raw, 0.001, 0.05);
    const on = this.views.filter((v) => v.seen); if (!on.length) return;
    if (this.next < 49) { if (Math.round(now / 16) % 3 === 0) { this.carve(this.next++); on.forEach((v) => (v.dirty = true)); } } else if (raw < 0.3) { this.slow += (raw - this.slow) * 0.05; if (this.slow > 0.021 && this.res > 0.55) { this.res *= 0.85; this.slow = 0.016; } }
    const go = on.filter((v) => (!v.all || this.next >= 49) && (!v.still || v.dirty)), share = this.res < 0.75 ? Math.max(1, go.length) : 1; this.turn++;                // on a slow machine the pictures take turns
    go.forEach((v, k) => { if (share === 1 || this.turn % share === k) { v.t += dt * share; this.paint(v, dt * share); } });
  }
}
/** Pages are whole before this runs. If the browser can't light a wall, the still pictures stay. */
export const later = (f: () => void, instead?: () => void) => { const go = () => { try { f(); } catch (e) { document.documentElement.classList.add("unlit"); instead?.(); if (import.meta.env.DEV) console.warn(e); } }; if ("requestIdleCallback" in window) requestIdleCallback(go, { timeout: 500 }); else setTimeout(go, 150); };
/** Something heavy following something light. */
export class Heavy { v = 0; constructor(public x: number, private k = 60, private c = 11) {} to(goal: number, dt: number) { this.v += (this.k * (goal - this.x) - this.c * this.v) * dt; return (this.x += this.v * dt); } }
