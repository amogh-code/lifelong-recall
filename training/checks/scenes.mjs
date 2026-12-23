// usage: play.mjs script.mjs W H [touch]; drives the page with its own loop stopped
import { createRequire } from "module"; const require = createRequire("/opt/node22/lib/node_modules/"); const { chromium } = require("playwright"); import fs from "fs";
const [,, script, w="1280", h="760", touch=""] = process.argv;
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"] });
const c = await b.newContext({ viewport: { width: +w, height: +h }, hasTouch: !!touch, isMobile: !!touch, deviceScaleFactor: 1 });
await c.route("https://amogh-code.github.io/signature.js", r => r.fulfill({ contentType: "text/javascript", body: fs.readFileSync("/tmp/signature.js", "utf8") }));
await c.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window); window.__hold = false; window.requestAnimationFrame = f => raf(t => { if (window.__hold && f.name === "loop") return; f(t); }); });
const p = await c.newPage(); p.on("console", m => ["error","warning"].includes(m.type()) && !/GPU stall|GL Driver/.test(m.text()) && console.log("[page]", m.text())); p.on("pageerror", e => console.log("[err]", e.message, e.stack?.split("\n")[1]));
await p.goto(process.env.URL || "http://localhost:5199/lifelong-recall/"); await p.waitForFunction(() => window.wall); await p.waitForTimeout(600);
await p.evaluate(() => { window.__hold = true; }); 
const S = s => p.evaluate(s => window.wall.step(s), s), shot = n => p.screenshot({ path: `/tmp/w-${n}.jpg`, type: "jpeg", quality: 85 }), E = (f, a) => p.evaluate(f, a);
await (await import(script)).default({ p, S, shot, E }); await b.close();
