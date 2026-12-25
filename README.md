# DENDRITE

Live class diagnostics for written fraction reasoning: scan the room, watch the misconception storms form, walk out with tomorrow's reteach plan.

## What it is

DENDRITE is a diagnostic instrument for the classroom. A teacher launches a scan room; students join with a code from any device — no accounts — and answer open-response fraction items, writing their reasoning in their own words. Eight deterministic agents read those answers live. A recursive-descent parser turns messy student writing into exact rational numbers; a rubric scores them by cross-multiplied fraction equality, never floating point; a Bayesian Knowledge Tracing filter updates per-skill mastery posteriors; and every wrong answer is matched to a documented misconception from a nine-entry research taxonomy.

When several students share the same wrong mental model, a storm forms — visible in real time on a 3D knowledge map of the class. Every storm opens into a dossier: verbatim student quotes as evidence, the research citation, a three-station reteach plan drawn from a fixed policy table, a spaced-retrieval schedule per student, and a parent-note draft behind a grade-8 readability gate. A CORE-ONLY MODE switch on the console strips the diagnostic layer down to raw scores and back — the ablation that shows exactly what that layer is worth. The whole engine is rule-based code: 136 tests, zero configuration, no external services.

## Live demo

<https://dendrite-forgehacks-tcc8.zai-ai.site> — open the console at `/app`, build a room, join it from your phone. Self-hosting on Cloudflare Workers is one repo-connect away (below) — the deployed worker URL gets the same app.

## Quickstart

Requires [Bun](https://bun.sh).

```bash
bun install
bun run dev     # http://localhost:3000 — mission control at /app
bun run test    # 136 tests
```

The suite covers the rational parser, rubric signatures, BKT math, storm clustering, FSRS intervals, the readability gate, room lifecycle, custom kits, and full-pipeline runs. It includes a BKT predictive-validity test (AUC > 0.75 over 500 simulated learners, ~3,500 predictions), a full-cohort ablation run, and a cohort-level regression test at 100% agreement.

## The eight agents

One pipeline, eight rule-based components. Every output is reproducible: same inputs, same storms, same plans.

| Agent | Role | How it works |
|---|---|---|
| **Scribe** | Reads written answers | Recursive-descent parser over exact rationals. Handles mixed numbers, decimals, number words ("two and a half", "eleven twelfths"), conclusion-first writing, and self-corrections ("not 3/11, its 3/7"). Unreadable answers land in an honest `uninterpretable` bucket. |
| **Tracer** | Tracks mastery per skill | Bayesian Knowledge Tracing (Corbett & Anderson, 1995): a two-state filter per skill, soft evidence for partial credit. |
| **Pathologist** | Names the misconception | Signature matching: the wrong answer equals the characteristic wrong value for a taxonomy entry (confidence 0.72), confirmed by the student's own words (0.95). Agglomerative clustering then finds class-wide storms. |
| **Cartographer** | Draws the live map | Fuses mastery posteriors and storm clusters into the 3D knowledge map: skill nodes, student particles, red storm halos. |
| **Architect** | Plans the reteach | Fixed policy table: misconception × mastery band × cluster size → three stations (reteach / practice / extend). |
| **Gardener** | Schedules retrieval | FSRS spaced-repetition scheduler ([ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs)) times two-minute retrieval checks per student. |
| **Herald** | Drafts parent notes | Template drafts behind a grade-8 readability gate (Flesch formula). A draft above the threshold is rejected, not published. |
| **Maestro** | Orchestrates | Typed event bus, per-agent timing, contract checks, and the SSE feed the teacher watches live. |

The taxonomy behind the Pathologist — each entry documented in mathematics-education research (Ni & Zhou 2005; Stigler, Givvin & Thompson 2010):

| Misconception | Sounds like |
|---|---|
| Mediant addition | 2/3 + 1/4 = 3/7 — "you add the tops and the bottoms" |
| Whole-number bias | "11 is bigger than 7, so 3/11 beats 3/7" |
| Gap thinking | "3/4 and 2/3 are both one away from the whole, so equal" |
| Unit confusion | "thirds are bigger than fourths, so 2/3 > 3/4" |
| Operation confusion | adds on a multiplication item |
| Cross-multiplication overextension | multiplies diagonally everywhere |
| Inverted flip | 3 ÷ 1/2 = 1/6 — flipped the wrong number |
| Subtractive reduction | 4/6 = 2/4 — "took 2 off the top and bottom" |
| Numerator-only addition | 2/3 + 1/4 = 3/3 — adds tops, keeps one bottom |

A wrong answer that matches no signature is labeled `undetected-error` and flagged for the teacher — never force-fit.

## How a scan flows

**Teacher — 60 seconds.** Open mission control (`/app`), build a room: name the class, pick a kit, get a join code + QR, put it on the board. Kits: *Fractions — full diagnostic* (8 items, 5 skills), *Fractions — quick pulse* (4-item exit ticket), *Integer operations* (6 signed-arithmetic items), or *build your own* — 2 to 10 items, each with an exact answer (`11/12`, `-6`, `3 1/2`, `0.75` all parse) and up to four labeled expected wrong answers, which become kit-scoped signatures the same matcher runs on. `P` opens projector mode for the classroom big screen.

**Student — 2 to 3 minutes.** Type the code on any device, answer the open-response items, write the reasoning, submit. No accounts. Every submission is validated server-side (zod); join requests are throttled per IP; unknown item ids are dropped — never a crash.

**Console.** Every submission runs the full pipeline live: the agent feed streams over SSE, the map updates, storms bloom where the class shares one wrong model. Click a storm — the dossier opens with verbatim evidence, the citation, the three-station plan (one-click copy), the retrieval queue, and the parent-note draft. `⌘K` opens the command palette; a particle click opens the student inspector; *re-measure* runs a second wave a week later and the map shows the class healing. The seeded demo room replays a 28-student, research-grounded cohort through the same pipeline a live student hits.

**CORE-ONLY MODE.** The console switch suppresses storms, plans, narratives, and tips; raw per-student scores keep flowing. Flip it back and the whole diagnostic layer re-materializes from the evidence the pipeline kept collecting. One click, same data — the ablation that proves the layer's value.

**Report export.** The ⬒ REPORT PDF button typesets the whole mission into a printable teacher report — at-a-glance metrics, per-skill mastery bars, every storm with its verbatim evidence, the reteach plans with their stations, the roster, and the retrieval queue — generated entirely in the browser. A sample: `dendrite-sample-report.pdf` in the repo root.

**Augment (optional, bring-your-own-key).** The engine is deterministic and runs fully offline — that is the product. The ✦ AUGMENT panel lets a teacher who *wants* an extra layer paste their own Gemini or OpenAI API key: it lives in that browser's localStorage, calls go straight from the browser to the provider, and the app's server never sees it. With a key, dossiers gain an AI deep-read per storm and the PDF gains an executive read — clearly labeled as generated, always optional, and the deterministic engine never depends on it.

## Performance

The knowledge map renders through an engine ladder so it stays smooth on whatever hardware a classroom has:

- **WebGL 3D** (default on a real GPU) — instanced particles, one rAF loop that sleeps off-screen, staged scene build, DPR capped at 1.5.
- **Adaptive quality** — a frame-time governor watches render cost and sheds decoration tiers (far-field nebulae → beams and traffic → pixel ratio) before anything readable is lost; the engine badge reports live FPS and the current tier.
- **Canvas 2D fallback** — software rasterizers (SwiftShader-class machines, blocked drivers) and machines still slow after shedding tiers get the zero-dependency 2D engine: the same scene with pre-baked storm halos and labels, one blit per node, and the page drops its backdrop blurs. On the slowest machine we test, the same scan runs at ~55fps instead of ~5.

The 2D engine is also the reduced-motion and no-WebGL path, and it shares the exact interaction contract of the 3D map.

## Architecture

```
src/
  app/                Next.js App Router (edge runtime on the API routes)
    page.tsx            landing
    app/                teacher console — mission control, room builder, live room
    join/               student join flow
    api/scan/           rooms: create · [code] snapshot · stream (SSE) · join · close · remeasure · ablate
  components/
    console/            feed, storm cards, dossier, projector mode, student inspector, command palette, augment panel
    dashboard/          the knowledge map — Map3D (WebGL), KnowledgeMap (canvas-2D), the loader
    landing/            hero, architecture, stats, the ablation panel
    ui/                 shared primitives — ablation switch, HUD panels, progress rings
  lib/
    engine/             the deterministic core — rational, parser, rubric, bkt, pathologist, advisors, maestro
    augment/            the optional byo-key layer — provider call, prompts, cached reads
    report/             the in-browser pdf report builder
    perf/               software-rasterizer detection for the engine ladder
    data/               taxonomy, item banks, kits, the seeded cohort
    store.ts            in-memory room lifecycle (create → join → close)
    sfx.ts              WebAudio feedback
  test/                the Vitest suite
```

Key files: `src/lib/engine/parser.ts` (the rational parser), `src/lib/engine/bkt.ts` (BKT + simulation/AUC), `src/lib/engine/rubric.ts` (signature evidence fusion), `src/lib/engine/pathologist.ts` (storm clustering), `src/lib/engine/advisors.ts` (policy table, FSRS, readability gate), `src/lib/engine/maestro.ts` (the orchestrator), `src/lib/store.ts` (room lifecycle), `src/lib/data/taxonomy.ts` (the cited taxonomy), `src/lib/report/analysisPdf.ts` (the in-browser report), `src/lib/augment/call.ts` (the byo-key provider layer), `src/components/dashboard/Map3D.tsx` + `KnowledgeMap.tsx` (the two engines and the ladder between them).

## Deployment

### Cloudflare Workers

1. Push the repo to GitHub.
2. Cloudflare dashboard → Workers & Pages → Create → Import a repository → select the repo (it creates the `dendrite` worker).
3. Leave the deploy command at its default (`npx wrangler deploy`) — the checked-in `wrangler.toml` carries the whole pipeline: the next-on-pages adapter build, the single-file worker entrypoint, and the static assets.
4. Nothing else: no build command to fill in, no environment variables, no keys.

Full deployment notes — why the adapter output needs the single-file bundle step, the local worker preview, and how isolate sharding behaves — are in [docs/DEPLOY.md](docs/DEPLOY.md). The seeded demo room replays the same cohort on every cold start, so a fresh deployment always has a full scan to explore; live rooms live in the worker isolate's memory.

### Self-host

```bash
bun run build
bun start        # one Node process serves the app
```

## Limitations

- **In-memory store.** Rooms live in a single process (`src/lib/store.ts`); a restart clears them, and two server instances never see each other's sessions. Fine for one classroom at a time. The engine (`src/lib/engine/*`) is pure, store-free, and portable.
- **Isolates on Workers.** Each Cloudflare isolate keeps its own memory, so a teacher room survives while requests keep hitting the same isolate. The demo room re-seeds itself anywhere, the replay timeline survives isolate churn, and the console/join paths retry transient 404s from isolate misses — but multi-class hosting still wants Durable Objects.
- **Scale caps.** Seats: 10–60 per scan. Event log: 4,000 entries, oldest trimmed. Live rooms per server: 12.

## License

MIT — see [LICENSE](LICENSE). Copyright 2026 Sanskar Kumar / CookieFilled × SnaxCodes.

---

*Built by CookieFilled × SnaxCodes for ForgeHacks, December 2026.*
