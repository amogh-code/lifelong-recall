/** Where each carving sits: a square spiral from the middle of the wall outwards. 49 cells fill a 7 by 7 wall. */
export type V = { x: number; y: number };
export const REACH = 4;                                  // cells either side of the middle that the lookup covers
export function spiral(n: number): V[] {
  const out: V[] = [{ x: 0, y: 0 }]; let x = 0, y = 0, dx = 1, dy = 0, run = 1;
  while (out.length < n) {
    for (let twice = 0; twice < 2; twice++) {
      for (let k = 0; k < run && out.length < n; k++) { x += dx; y += dy; out.push({ x, y }); }
      [dx, dy] = [dy, -dx];                              // turn left
    }
    run++;
  }
  return out;
}
/** Middle and size of the box around the first n cells. */
export function bounds(cells: V[]) {
  const xs = cells.map((c) => c.x), ys = cells.map((c) => c.y), a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...ys), d = Math.max(...ys);
  return { x: (a + b) / 2, y: (c + d) / 2, w: b - a + 1, h: d - c + 1 };
}
