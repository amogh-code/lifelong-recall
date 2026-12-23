import { describe, expect, it } from "vitest";
import fit from "../src/engine/kinds.json";
import { DAY, Memory, Model, type Fit } from "../src/engine/memory";
import { clean, read, sentences } from "../src/engine/reader";
import { everything } from "../src/walks/everything";
import { sample } from "../src/walks/sample";
import { glyphs } from "../src/world/glyphs";
import { spiral } from "../src/world/spiral";
import parity from "./parity.json";

const model = new Model(fit as Fit);
describe("memory", () => {
  it("gives the same answers as the code it was fitted with", () => {
    let worst = 0; for (const h of parity) for (let k = 0; k < model.fit.kinds.length; k++) { let b = model.first(k, !!h.first); h.days.forEach((t, i) => { const r = model.after(k, b, t, h.ok[i] as 0 | 1); worst = Math.max(worst, Math.abs(r.p - h.p[i][k])); b = r.b; }); }
    expect(worst).toBeLessThan(1e-4);
  });
  it("keeps a full spread, and forgets with time", () => {
    const b = model.after(0, model.first(0, true), 3, 1).b; expect(b.reduce((a, x) => a + x, 0)).toBeCloseTo(1, 6); let last = 2; for (const t of [0, 1, 10, 100, 1000]) { const p = model.chance(0, b, t); expect(p).toBeLessThan(last); last = p; }
  });
  it("splits a visit nobody has answered yet into both futures, without losing any", () => {
    const b = model.first(1, true), t = 5, p = model.after(1, b, t).p, mixd = model.after(1, b, t).b, yes = model.after(1, b, t, 1).b, no = model.after(1, b, t, 0).b; mixd.forEach((x, i) => expect(x).toBeCloseTo(p * yes[i] + (1 - p) * no[i], 9));
  });
  it("coming back leaves more lit later", () => { const m = new Memory(model), ids = ["a", "b", "c"], now = 1e12; ids.forEach((id) => m.answer(id, true, now)); const sum = (x: number[]) => x.reduce((a, y) => a + y, 0); expect(sum(m.future(ids, [3, 14], now)(200))).toBeGreaterThan(sum(m.future(ids, [], now)(200)) + 0.2); });
  it("misses lower the forecast and tell us about the person", () => { const a = new Memory(model), b = new Memory(model); for (let i = 0; i < 8; i++) { a.answer("x" + i, true, 0); b.answer("x" + i, true, 0); a.answer("x" + i, true, 2 * DAY); b.answer("x" + i, false, 2 * DAY); } expect(a.chance("x0", 9 * DAY)).toBeGreaterThan(b.chance("x0", 9 * DAY)); expect(a.kinds.reduce((s, x) => s + x, 0)).toBeCloseTo(1); expect(a.kinds).not.toEqual(b.kinds); });
});
describe("reader", () => {
  it("carves the sample", () => { const s = read(sample); expect(s.length).toBeGreaterThan(8); for (const x of s) expect(x.line).toContain(x.carve); expect(new Set(s.map((x) => x.title)).size).toBe(s.length); });
  it("strips subtitles and markdown", () => { expect(clean("1\n00:00:01,000 --> 00:00:02,000\n<i>Whales sing.</i>\n\n2\n00:00:03,000 --> 00:00:04,000\nThey travel far.")).toBe("Whales sing. They travel far."); expect(clean("# Title\n- **bold** [link](http://x.y)")).toBe("Title\nbold link"); });
  it("does not split on titles and initials", () => { expect(sentences("Dr. Rao met J. Smith. They spoke.")).toEqual(["Dr. Rao met J. Smith.", "They spoke."]); });
  it("survives odd input", () => { for (const t of ["", "...", "one", "?!?!", "a b c", "こんにちは。世界。", "x ".repeat(5000), "(((((( [[[ $^ .* \\"]) expect(Array.isArray(read(t))).toBe(true); });
  it("handles a long text and keeps to one short line", () => { const t = Array.from({ length: 900 }, (_, i) => `Traveller ${i} crossed the frozen river near Kestrel${i} while the wind carried smoke from village number ${i} across the plain and over the hills towards the distant mountains at dusk.`).join(" "), s = read(t); expect(s.length).toBeLessThanOrEqual(24); for (const x of s) expect(x.line.split(" ").length).toBeLessThanOrEqual(25); });
});
describe("the wall", () => {
  it("has a drawing and one short line for every moment, in order", () => { expect(everything.stops.length).toBe(49); everything.stops.forEach((s, i, a) => { expect(glyphs[s.id], s.id).toBeTypeOf("function"); expect(s.line.split(" ").length).toBeLessThanOrEqual(14); if (i) expect(s.ago!).toBeLessThan(a[i - 1].ago!); }); });
  it("winds 49 neighbours into a 7 by 7 square", () => { const c = spiral(49); expect(new Set(c.map((p) => `${p.x},${p.y}`)).size).toBe(49); expect(Math.max(...c.map((p) => Math.max(Math.abs(p.x), Math.abs(p.y))))).toBe(3); c.forEach((p, i) => i && expect(Math.abs(p.x - c[i - 1].x) + Math.abs(p.y - c[i - 1].y)).toBe(1)); });
});
