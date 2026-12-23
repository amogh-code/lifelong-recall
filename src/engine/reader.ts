/**
 * Reads your own text with counting and rules, nothing learned: split it into sentences, find the words
 * this text keeps leaning on, and take the best sentence and its key phrase from each stretch.
 */
import type { Stop } from "../walks/types";
const STOP = new Set("a about above across actually after again against all almost along already also although always am among an and another any anything are around as at away back be became because become been before began behind being below between both but by called came can cannot come comes could did do does doing done down during each either else end enough even ever every few first for from get gets give given go goes going gone got had has have having he her here hers herself him himself his how however i if in instead into is it its itself just keep kept know last later least less let like little long look made make makes many may maybe me mean means might mine more most much must my myself near need never new next no nor not nothing now of off often old on once one only onto or other others our ours out over own part people per perhaps put quite rather really said same say says see seem seemed seems seen several shall she should since so some someone something soon still such sure take taken than that the their theirs them themselves then there therefore these they thing things this those though through thus till to together too took toward two under until up upon us use used uses using usually very want was way we well went were what when where whether which while who whole whom whose why will with within without would yes yet you your yours yourself strangely mostly simply".split(" "));
const ABBR = /\b(?:Mr|Mrs|Ms|Dr|Prof|St|vs|etc|e\.g|i\.e|No|Fig|approx|Jr|Sr|[A-Z])\.$/;

export function clean(raw: string) {
  let t = raw.replace(/\r/g, "").replace(/^\uFEFF/, "");
  if (/-->/.test(t)) { const seen: string[] = []; for (const l of t.split("\n")) { const s = l.replace(/<[^>]+>/g, "").trim(); if (!s || /-->|^\d+$|^WEBVTT|^(NOTE|Kind:|Language:)/.test(s) || seen[seen.length - 1] === s) continue; seen.push(s); } t = seen.join(" "); }     // subtitles
  return t.replace(/```[\s\S]*?```/g, " ").replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/https?:\/\/\S+/g, "").replace(/^\s*(?:#+|[-*+>]|\d+[.)])\s+/gm, "").replace(/[*_`~]{1,3}/g, "").replace(/\[\d+\]/g, "").replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[ \t]+/g, " ").trim();
}
export function sentences(t: string) {
  const out: string[] = []; for (const para of t.split(/\n\s*\n|\n(?=[A-Z0-9"])/)) { let cur = ""; for (const bit of para.replace(/\n/g, " ").split(/(?<=[.!?]["')\]]?)\s+/)) { cur = cur ? `${cur} ${bit}` : bit; if (ABBR.test(cur)) continue; out.push(cur.trim()); cur = ""; } if (cur.trim()) out.push(cur.trim()); }
  return out.filter((s) => /\p{L}{2}/u.test(s));
}
/** Little words that give a verb away: "it carries", "guards her". A phrase that starts or ends on one makes a poor carving. */
const BEFORE = /\b(?:it|they|he|she|we|you|i|who|which|that|to|can|could|will|would|may|might|must|should|and|don't|doesn't|not)\s+$/i, AFTER = /^\s+(?:it|its|them|her|his|him|their|the|a|an|only|through|away|up|out|open|to|that|into|onto|down|off|over)\b/i;
const words = (s: string) => s.match(/[\p{L}\p{N}][\p{L}\p{N}'’.,%-]*[\p{L}\p{N}%]|[\p{L}\p{N}]/gu) ?? [];
const stem = (w: string) => w.toLowerCase().replace(/'s$/, "").replace(/(?<=\w{3})(?:ies)$/, "y").replace(/(?<=\w{3})(?:es|s)$/, "");

export function read(raw: string, most = 24): Stop[] {
  const list = sentences(clean(raw)), usable = list.map((s, i) => ({ s, i, w: words(s) })).filter((x) => x.w.length >= 4 && x.w.length <= 60); if (!usable.length) return [];
  const tf = new Map<string, number>(), df = new Map<string, number>(); for (const x of usable) { const own = new Set<string>(); for (const w of x.w) if (!STOP.has(w.toLowerCase())) { const k = stem(w); tf.set(k, (tf.get(k) ?? 0) + 1); own.add(k); } own.forEach((k) => df.set(k, (df.get(k) ?? 0) + 1)); }
  const N = usable.length, weight = (w: string) => { const k = stem(w), f = tf.get(k) ?? 0; return (1 + Math.log(1 + f)) * (0.4 + Math.log((N + 1) / (df.get(k) ?? 1))) * Math.min(1.5, 0.5 + w.length / 9); };
  const phrases = (x: { s: string; w: string[] }) => {
    const out: { p: string; v: number }[] = []; let run: string[] = []; const flush = () => { for (let a = 0; a < run.length; a++) for (let b = a + 1; b <= Math.min(run.length, a + 3); b++) { const p = run.slice(a, b), text = p.join(" "); if (text.length > 24 || text.length < 3 || !x.s.includes(text)) continue; let v = p.reduce((q, w) => q + weight(w), 0) / p.length ** 0.72; if (/\d/.test(text)) v *= p.length > 1 || /\d{3}|%/.test(text) ? 1.35 : 0.5; if (p.every((w) => /^\p{Lu}/u.test(w)) && x.s.indexOf(text) > 0) v *= 1.45; if (/ly$|ing$|ed$/.test(p[p.length - 1])) v *= 0.6; if (/ly$|ing$/.test(p[0]) && p.length > 1) v *= 0.6; if (BEFORE.test(x.s.slice(0, x.s.indexOf(text)))) v *= 0.45; if (AFTER.test(x.s.slice(x.s.indexOf(text) + text.length))) v *= 0.45; out.push({ p: text, v }); } run = []; };
    let from = 0; for (const w of x.w) { const k = x.s.indexOf(w, from), gap = x.s.slice(from, k); if (/[^\s]/.test(gap)) flush(); from = k + w.length; if (STOP.has(w.toLowerCase())) flush(); else run.push(w); } flush(); return out.sort((a, b) => b.v - a.v);
  };
  const scored = usable.map((x) => { const ps = phrases(x), body = x.w.filter((w) => !STOP.has(w.toLowerCase())).reduce((a, w) => a + weight(w), 0) / Math.sqrt(x.w.length + 6); return { ...x, ps, v: body + (ps[0]?.v ?? -9) * 0.6 - (/^(And|But|So|It|He|She|They|This|That)\b/.test(x.s) ? 0.5 : 0) - (/\?$/.test(x.s) ? 1.5 : 0) }; }).filter((x) => x.ps.length);
  const n = Math.min(most, scored.length), used = new Set<string>(), out: Stop[] = [];
  for (let k = 0; k < n; k++) {
    const part = scored.slice(Math.floor((k * scored.length) / n), Math.floor(((k + 1) * scored.length) / n)).sort((a, b) => b.v - a.v); let hit: { p: string } | undefined, x = part[0]; for (const q of part) { hit = q.ps.find((p) => ![...used].some((u) => u === stem(p.p) || u.includes(stem(p.p)) || stem(p.p).includes(u))); if (hit) { x = q; break; } } if (!hit) continue; used.add(stem(hit.p));
    out.push({ id: `own${out.length}`, when: "", title: hit.p, carve: hit.p, line: trim(x.s, hit.p) });
  }
  return out;
}
/** One line at most: keep the clause around the key phrase. */
function trim(s: string, key: string) {
  const w = s.split(" "); if (w.length <= 24) return s; const at = s.slice(0, s.indexOf(key)).split(" ").length - 1; const a = Math.max(0, Math.min(at - 10, w.length - 22)), b = Math.min(w.length, a + 22); return (a ? "… " : "") + w.slice(a, b).join(" ") + (b < w.length ? " …" : "");
}
