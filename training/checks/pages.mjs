// Opens every page at six sizes and checks: nothing off the side, Start in sight, every link and button really clickable and big enough, the name's corner clear, every picture loaded.
// usage: npm run dev, then: node training/checks/pages.mjs [WxH...]
import { createRequire } from "node:module";
const { chromium } = createRequire(process.env.NODE_PLACES ?? import.meta.url)("playwright"), root = process.env.URL ?? "http://localhost:5173/lifelong-recall/", want = process.argv.slice(2);
const sizes = [[1440, 900], [1280, 680], [820, 1180, 1], [390, 844, 1], [360, 640, 1], [320, 568, 1], [844, 390, 1]].filter(([w, h]) => !want.length || want.includes(`${w}x${h}`)), b = await chromium.launch({ executablePath: process.env.CHROME, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }); let bad = 0;
await Promise.all(sizes.map(async ([w, h, touch]) => {
  const c = await b.newContext({ viewport: { width: w, height: h }, isMobile: !!touch, hasTouch: !!touch, reducedMotion: "reduce" }); await c.route("**/signature.js", (r) => r.abort());
  for (const page of ["", "product.html", "about.html", "made.html"]) {
    const p = await c.newPage(), say = (t) => { bad++; console.log(`${w}x${h} ${page || "home"}: ${t}`); }; p.on("pageerror", (e) => say("error " + e.message)); await p.goto(root + page); await p.waitForTimeout(700);
    for (const t of await p.evaluate(([w, touch]) => {
      const out = [], de = document.documentElement; if (de.scrollWidth > w || innerWidth > w) out.push(`too wide: ${de.scrollWidth}, ${innerWidth}`); document.querySelectorAll("details").forEach((d) => (d.open = true));
      const start = [...document.querySelectorAll('a[href^="play.html"]')].find((a) => { const r = a.getBoundingClientRect(); return r.width && r.top >= 0 && r.bottom <= innerHeight; }); if (!start) out.push("no Start in sight");
      for (const q of document.querySelectorAll("h1,h2,h3,p,a,button,li,small,b,span")) { const r = q.getBoundingClientRect(); if (r.width && !q.closest(".rail,.quiet") && (r.right > w + 1 || r.left < -1)) out.push(`off the side: ${q.textContent.trim().slice(0, 30)}`); if ((!touch || q.closest(".first,.first-of,.shed")) && r.width && r.left < 230 && r.bottom > innerHeight - 60 && r.top < innerHeight && q.matches("a,button,h1,small,.verdict,.facts,.speed") && getComputedStyle(q).visibility !== "hidden") out.push(`in the corner: ${q.textContent.trim().slice(0, 30)}`); }
      for (const q of document.querySelectorAll("a,button,input,summary")) {
        if (q.disabled || !q.getClientRects().length || getComputedStyle(q).visibility === "hidden" || (q.closest(".rail") && 0)) continue; if (!q.closest(".ledge")) q.scrollIntoView({ block: "center", behavior: "instant" }); const r = q.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (!hit || !(q.contains(hit) || hit.contains(q))) out.push(`covered: ${q.textContent.trim().slice(0, 30)} by ${hit?.className || hit?.tagName}`); if (touch && !q.closest("small,p") && (r.height < 44 || r.width < 44)) out.push(`small: ${q.textContent.trim().slice(0, 30)} ${Math.round(r.width)}x${Math.round(r.height)}`);
      }
      return out;
    }, [w, touch])) say(t);
    await p.waitForTimeout(500); for (const t of await p.evaluate(() => [...document.images].filter((i) => !i.complete || !i.naturalWidth).map((i) => i.currentSrc || i.src))) say("picture missing: " + t); await p.close();
  }
})); console.log(bad ? `${bad} problems` : "all pages fine"); await b.close();
