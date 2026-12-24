// Takes the site's screenshots from the real tool, at laptop and phone size.
// usage: npm run dev, then: node tools/pictures.mjs [name...]   (needs playwright, and ImageMagick or cwebp on the path)
import { createRequire } from "node:module"; import { execFileSync } from "node:child_process"; import { rmSync } from "node:fs";
const { chromium } = createRequire(process.env.NODE_PLACES ?? import.meta.url)("playwright"), url = process.env.URL ?? "http://localhost:5173/lifelong-recall/play.html", only = process.argv.slice(2);
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
import { readFileSync } from "node:fs"; const ids = [...readFileSync("src/walks/everything.ts", "utf8").matchAll(/id: "(\w+)", ago/g)].map((m) => m[1]).filter((id) => id !== "you");      // everything rebuilt, some missed, some seen twice
// each picture is one place in the tool, reached with the tool's own functions
const places = {
  "p-open": async (p) => p.evaluate(() => wall.step(2)),
  "p-walk": async (p) => p.evaluate(() => { wall.wall.title.on = 0; wall.upto = 28; wall.visit(27); wall.step(3); }),
  "p-dark": async (p) => p.evaluate(() => { wall.wall.title.on = 0; wall.upto = 28; wall.dark([25, 26, 27], () => {}); wall.step(4); }),
  "p-wall": async (p) => p.evaluate(() => { remember(); wall.overview(); wall.step(4); }),
  "p-time": async (p) => p.evaluate(() => { remember(); wall.timeIn(); const r = document.querySelector("#time input"); r.value = "700"; r.dispatchEvent(new Event("input")); wall.step(4); }),
  "p-own": async (p) => { await p.evaluate(() => { wall.wall.title.on = 0; wall.overview(); wall.setMode("own"); wall.step(2); }); await p.click("#sample"); },
};
await Promise.all([["", { viewport: { width: 1280, height: 800 } }], ["-p", { viewport: { width: 390, height: 640 }, deviceScaleFactor: 1.6, isMobile: true, hasTouch: true }]].map(async ([tail, o]) => {
  const c = await b.newContext(o); await c.route("**/signature.js", (r) => r.abort());
  for (const [name, go] of Object.entries(places)) {
    if (only.length && !only.includes(name)) continue; const p = await c.newPage(); await p.goto(url); await p.waitForFunction(() => window.wall && document.body.classList.contains("lit")); await p.evaluate(() => { wall.wall.scale = 1; }); await p.evaluate((ids) => { window.remember = () => { wall.wall.title.on = 0; wall.upto = 49; for (const [i, id] of ids.entries()) { wall.mem.answer(id, i % 5 !== 3); if (i % 3 === 0) wall.mem.answer(id, true); } }; }, ids); await p.waitForTimeout(5200); await go(p); await p.waitForTimeout(900);
    const png = `/tmp/${name}${tail}.png`; await p.screenshot({ path: png }); execFileSync(process.env.CWEBP ?? "cwebp", ["-quiet", "-q", "80", png, "-o", `public/start/${name}${tail}.webp`]); rmSync(png); await p.close();
  }
})); await b.close();
