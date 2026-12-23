import { REACH, type V } from "./spiral";

/** The trail between carvings: three pecked marks in every gap. Red is depth, green is how far along the walk. */
export function trailMap(cells: V[]) {
  const c = document.createElement("canvas"), S = (c.width = c.height = 2048), k = S / (REACH * 2 + 1), g = c.getContext("2d")!, mix = (a: number, b: number, t: number) => a + (b - a) * t;
  g.fillStyle = "#000"; g.fillRect(0, 0, S, S); g.globalCompositeOperation = "lighten";
  for (let i = 1; i < cells.length; i++) { const a = cells[i - 1], b = cells[i], G = Math.round((255 * i) / 49); for (const t of [0.43, 0.5, 0.57]) { const x = (mix(a.x, b.x, t) + REACH + 0.5) * k, y = (mix(a.y, b.y, t) + REACH + 0.5) * k; for (const [r, v] of [[9, 0], [5, 60], [4, 150], [3, 255]]) { g.fillStyle = v ? `rgb(${v},0,0)` : `rgb(0,${G},0)`; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } } }
  return c;
}
