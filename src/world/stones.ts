/** Stones with weight. Circles with spin, gravity, bounce; the one in your hand hangs from a spring. */
export interface Stone { id: number; x: number; y: number; vx: number; vy: number; r: number; turn: number; spin: number; seed: number; held: boolean; lift: number; alpha: number; glow: number; home?: { x: number; y: number; t: number }; gone?: number; still: number }
export interface Room { left: number; right: number; floor: number; top: number }

export class Stones {
  all: Stone[] = []; hand = { x: 0, y: 0 }; calm = false;
  onKnock: (force: number, x: number, y: number) => void = () => {};
  drop(ids: number[], room: Room, r: number) {
    const gap = (room.right - room.left) / ids.length; this.all = ids.map((id, i) => { const x = room.left + gap * (i + 0.5); return { id, x, y: this.calm ? room.floor - r : room.top - r * (1.5 + i * 1.6), vx: 0, vy: 0, r: r * (0.95 + ((id * 37) % 10) / 90), turn: this.calm ? 0 : ((id * 53) % 10) / 10 - 0.5, spin: 0, seed: (id * 1.37) % 6, held: false, lift: 0, alpha: 1, glow: 0, still: 0 }; });
  }
  at(x: number, y: number, slack = 1.25) { let best: Stone | undefined, d = 1e9; for (const s of this.all) { if (s.home || s.gone) continue; const q = Math.hypot(s.x - x, s.y - y); if (q < s.r * slack && q < d) { best = s; d = q; } } return best; }
  step(dt: number, room: Room) {
    const n = Math.max(1, Math.ceil(dt / 0.005)), h = dt / n; for (let k = 0; k < n; k++) this.tick(h, room);
    this.all = this.all.filter((s) => { if (s.gone) { s.gone += dt; s.alpha = Math.max(0, 1 - s.gone * 2.2); } return s.alpha > 0; });
  }
  private tick(h: number, room: Room) {
    for (const s of this.all) {
      if (s.home) { s.home.t += h; const k = 260, c = 22; s.vx += (k * (s.home.x - s.x) - c * s.vx) * h; s.vy += (k * (s.home.y - s.y) - c * s.vy) * h; s.spin += (-90 * Math.sin(s.turn) - 12 * s.spin) * h; s.lift += (0 - s.lift) * 9 * h; }
      else if (s.held) { const k = 210, c = 17; s.vx += (k * (this.hand.x - s.x) - c * s.vx) * h; s.vy += (k * (this.hand.y - s.y) - c * s.vy + 1.2) * h; s.spin += (-s.vx * 2.2 - 40 * Math.sin(s.turn) - 7 * s.spin) * h; s.lift += (0.32 - s.lift) * 12 * h; }
      else { s.vy += 5.2 * h; s.vx *= 1 - 0.35 * h; s.lift += (0 - s.lift) * 6 * h; if (s.y + s.r >= room.floor - 0.004) { s.spin += (s.vx / s.r - s.spin) * 10 * h; s.vx *= 1 - 1.6 * h; s.spin += -14 * Math.sin(s.turn) * h; } }
      s.x += s.vx * h; s.y += s.vy * h; s.turn += s.spin * h; if (s.home) continue;
      const hit = (v: number) => { if (v > 0.25) this.onKnock(v / 3, s.x, s.y); };
      if (s.y + s.r > room.floor && !s.gone) { s.y = room.floor - s.r; if (s.vy > 0) { hit(s.vy); s.vy *= s.vy > 0.3 ? -0.36 : 0; } }
      if (s.x - s.r < room.left) { s.x = room.left + s.r; if (s.vx < 0) { hit(-s.vx); s.vx *= -0.5; } } if (s.x + s.r > room.right) { s.x = room.right - s.r; if (s.vx > 0) { hit(s.vx); s.vx *= -0.5; } }
    }
    for (let i = 0; i < this.all.length; i++) for (let j = i + 1; j < this.all.length; j++) {
      const a = this.all[i], b = this.all[j]; if (a.home || b.home || a.gone || b.gone) continue; const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-6, o = (a.r + b.r) * 0.98 - d; if (o <= 0) continue;
      const nx = dx / d, ny = dy / d, wa = a.held ? 0.05 : 0.5, wb = b.held ? 0.05 : 0.5; a.x -= nx * o * wa; a.y -= ny * o * wa; b.x += nx * o * wb; b.y += ny * o * wb;
      const v = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny; if (v < 0) { const q = -v * 0.72; a.vx -= nx * q * (a.held ? 0.2 : 1); a.vy -= ny * q * (a.held ? 0.2 : 1); b.vx += nx * q * (b.held ? 0.2 : 1); b.vy += ny * q * (b.held ? 0.2 : 1); if (-v > 0.25) this.onKnock(-v / 3, (a.x + b.x) / 2, (a.y + b.y) / 2); }
    }
  }
}
