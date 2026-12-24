/** What every page shares: the lamp that follows you, the ledge of stones, and Enter to begin. */
import "./start.css";
import { draw } from "../world/glyphs";
import { calm } from "./stage";

if (!calm) addEventListener("pointermove", (e) => { document.body.style.setProperty("--lx", `${e.clientX}px`); document.body.style.setProperty("--ly", `${e.clientY}px`); }, { passive: true });

/** A carving as plain lines, for small stones. */
export function glyph(id: string) {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"); s.setAttribute("viewBox", "0 0 100 100"); s.setAttribute("aria-hidden", "true");
  for (const q of draw(id).strokes) { const p = document.createElementNS("http://www.w3.org/2000/svg", "path"); p.setAttribute("d", "M" + q.p.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L") + (q.closed || q.fill ? "Z" : "")); if (q.fill) p.setAttribute("class", "f"); else p.setAttribute("stroke-width", String(Math.max(4, q.w * 2.1))); s.append(p); }
  return s;
}
for (const a of document.querySelectorAll<HTMLElement>("[data-glyph]")) a.prepend(glyph(a.dataset.glyph!));

// On a phone the ledge sits above the name at the top and bottom of a page, and drops beside the dot in between.
const root = document.documentElement; let soon = 0;
const sit = () => { soon = 0; const room = root.scrollHeight - innerHeight, y = scrollY; root.classList.toggle("deep", room > 160 && y > 60 && y < room - 60); root.classList.toggle("past", y > innerHeight * 0.6); };
addEventListener("scroll", () => { if (!soon) soon = requestAnimationFrame(sit); }, { passive: true }); addEventListener("resize", sit); sit();
addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target === document.body) location.href = "play.html"; });
