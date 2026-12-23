# Lifelong Recall

**Rub the dark awake:** https://amogh-code.github.io/lifelong-recall/

![A carved hand by lamplight](public/shots/hand.jpg)

A dark rock wall holds 13.8 billion years. Rub it and carvings wake. Every few carvings the lamp goes out and you rebuild them from memory, dropping the right stone into the hole. Then drag time and watch what you would forget. You can carve your own text too.

How it works, with sources and limits: https://amogh-code.github.io/lifelong-recall/how.html

Built by Amogh Sai Krishnan. [All my cool projects](https://amogh-code.github.io/)

## Run it

```
npm install
npm run dev
npm test
```

## How it works

| Part | Where |
| --- | --- |
| 49 carvings, drawn as strokes and cut into depth maps | `src/world/glyphs.ts`, `pen.ts` |
| Rock, lamp, shadows, stones and dust in WebGL 2 | `src/world/shaders.ts`, `wall.ts` |
| Stones with weight | `src/world/stones.ts` |
| The memory engine | `src/engine/memory.ts` |
| Reading your own text | `src/engine/reader.ts` |
| Start page and How it works page | `index.html`, `how.html`, `src/start/` |
| Fitting and testing the memory engine | `training/memory/` |

There are no photos, recordings, language models or outside services. Your text and progress stay on your device. The only thing the page loads from elsewhere is the shared signature script on my home page.

## The memory engine, tested on real people

It was fitted on histories simulated from [published fits of 9,291 people](https://github.com/open-spaced-repetition/srs-benchmark). It was then tested on real answers it had never seen. Lower is better (log loss). The other models ran at their published default settings, starting cold. Ours also starts cold, but learns about each person as it goes.

| | MaiMemo (674 people, 137,417 reviews) | Duolingo (3,152 people, 166,196 reviews) |
| --- | --- | --- |
| This engine | **0.539** | 0.508 |
| This engine, not learning about the person | 0.570 | 0.514 |
| Running average of the person so far | 0.544 | **0.424** |
| FSRS-6 defaults | 0.568 | 0.686 |
| FSRS-7 defaults | 0.591 | 0.524 |
| SBD defaults | 0.580 | 0.501 |

So it wins on one set and loses on the other. Full numbers are in `docs/`. Both data sets are CC BY-NC. They were used for testing only and are not included here.

## Limits

- Nobody has checked the forecast against people who walked this wall.
- Many dates are best estimates that scientists still argue over.
- Reading your own text works best in English.
- Tried in Chrome only so far, at laptop and phone sizes.

Code: MIT. Typeface: Alegreya, SIL Open Font License.
