# DENDRITE — Judging packet

**Event:** ForgeHacks, December 2026 · **Track:** AI + Education
**Team:** CookieFilled × SnaxCodes
**Demo:** https://dendrite-forgehacks-tcc8.zai-ai.site
**Test suite:** `bun run test` — 121 tests.

## The 3-minute demo script

**[0:00–0:20] Mission control.** Open `https://dendrite-forgehacks-tcc8.zai-ai.site/app`. Build a room: "4th period", *Fractions — full diagnostic*, 30 seats. The room opens with a join code and QR.

**[0:20–0:50] Join on a phone.** Scan the QR (or type the code) to open the join page. Answer item 1 like a 7th grader: "3/7 because you add the tops and the bottoms". Submit the scan. The console feed reacts before the phone goes back in the pocket.

**[0:50–1:40] Storms forming.** In the console: the feed streams — Scribe parses the answer, Tracer updates the posteriors, Pathologist fires the signature with the student's own quote. Open the map: the new particle lands next to the seeded 28-student cohort already clustering into storms. Click a storm card — the dossier opens: verbatim quotes, the research citation, the three-station reteach plan (one-click copy), the FSRS retrieval queue, the parent-note draft with the readability gate marked PASSED.

**[1:40–2:20] The ablation flip.** Hit CORE-ONLY MODE. Storms, plans, notes, schedules — gone; raw per-student scores keep flowing. Flip it back: the full diagnostic layer re-materializes from the evidence the pipeline kept collecting. That contrast is the product.

**[2:20–2:45] Re-measure.** Run *re-measure*: the second wave streams, storms shrink, particles drift toward mastery.

**[2:45–3:00] The take-home.** Hit ⬒ REPORT PDF — the whole mission typesets itself into a printable teacher report in the browser. Close with the one-liner: scan, diagnose, treat, re-measure, hand them the paper.

## What to look for

- **Exact rational math.** Answers like `11/12` and `0.9166` are compared by cross-multiplied equality — no floating point anywhere in scoring.
- **Evidence-linked diagnoses.** Every storm cites the students' own words plus published research (Ni & Zhou 2005; Stigler, Givvin & Thompson 2010).
- **Honest labels.** Wrong answers that match no signature are marked `undetected-error` — surfaced to the teacher, never force-fit.
- **Determinism.** Same input, same output, every run: the test suite includes the ablation run, the BKT predictive-validity test (AUC > 0.75 over 500 simulated learners), and a cohort regression at 100% agreement.
- **Runs on anything.** The map renders through an engine ladder — WebGL with a frame-time quality governor, down to a zero-dependency 2D engine for software-rasterized machines — with live FPS on the engine badge.
- **A report a teacher can actually file.** The PDF export is typeset in-browser: metrics, mastery bars, every storm's verbatim evidence, the reteach plans, the roster, the retrieval queue.
- **Zero configuration.** No keys, no env vars, no external services — `bun install && bun run dev` is the whole setup. (An optional ✦ AUGMENT panel accepts a teacher's own Gemini/OpenAI key — stored in their browser, called peer-to-peer — for labeled AI deep-reads; the deterministic engine never depends on it.)

## FAQ

**Is anything probabilistic?** The mastery filter is Bayesian Knowledge Tracing — a published, interpretable model with fitted parameters. Everything else is rules, tables, and exact arithmetic. Same inputs, same outputs, every run.

**Where does the misconception list come from?** Mathematics-education research: nine documented fraction misconceptions, each with its citation in `src/lib/data/taxonomy.ts`. Teacher-built kits extend the same matcher with their own labeled wrong answers.

**What if a student's wrong answer matches nothing?** It is labeled `undetected-error` and surfaced to the teacher. The system never invents a diagnosis.

**How many students per room?** Up to 60 seats; the demo room replays a seeded 28-student cohort through the same pipeline a live student hits.

**What devices does it need?** Any modern browser. Students need no accounts; the teacher needs one.

**What happens to student data?** Rooms live in memory and vanish on reset — nothing is written to disk, and there are no accounts or profiles.

**Why fractions?** The most thoroughly documented misconception research — every taxonomy entry is cited. The integer-operations kit and the custom-kit builder show the engine generalizes.

**What is CORE-ONLY MODE for?** The ablation. It strips the diagnostic layer — storms, plans, schedules, notes — to raw scores, proving what the layer adds. It is also a department tool: run both modes and compare the console output side by side.

**What does the AI actually do?** Nothing, by default — the diagnosis pipeline is deterministic and runs with no keys and no network. The optional AUGMENT layer is bring-your-own-key: a teacher's Gemini or OpenAI key stays in their browser's localStorage, calls go browser → provider, and the results (storm deep-reads, a report executive read) are labeled as generated. Pull the key and everything still works.

**Why does the map switch engines?** Every classroom has different hardware. A frame-time governor sheds decoration tiers on weak GPUs, and software-rasterized machines drop to the 2D engine automatically — the read never changes, only the cost.

**What is the stack?** Next.js 14 (App Router, edge API routes), TypeScript, three.js, server-sent events, WebAudio, Bun, Vitest. Deploy target: Cloudflare Workers — no environment variables..
