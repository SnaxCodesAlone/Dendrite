# Changelog

## v1.1 — deploy hardening, the Workers pipeline (Dec 2026)

The Cloudflare build pipeline runs a bare `npx wrangler deploy` with no
separate build step — the repo now carries the whole deploy in `wrangler.toml`.

### The deploy
- `wrangler.toml` converted from a Pages config to a Workers config: `[build]` runs the adapter inside wrangler, `main` is the bundled worker, `[assets]` serves the static half off the edge.
- `scripts/bundle-worker.mjs`: next-on-pages emits a directory-of-modules worker whose route handlers are resolved at runtime through computed `import()` calls — Pages uploads that tree, `wrangler deploy` can't bundle it. The step registers every module behind lazy loaders, rewrites the two computed import sites, and bundles to a single ~740 KB-gzipped worker. Asserts every patch: an adapter update breaks the build, not the deploy.
- `__dendriteStore` pinned as a shared global across the adapter's per-route isolation, so the create route hands rooms to the read routes (they were invisible to each other before — a teacher room 404'd from the console that created it).
- `build:pages` used to run `next build` twice; it's `build:worker` now, and `preview:worker` (`wrangler dev`) previews the actual deployable bundle.

### Serverless-proofing the demo
- The seeded replay left its `setTimeout` chain behind: serverless isolates cancel timers the moment the request that scheduled them completes, which froze the demo at whatever request happened to seed it. The cohort now streams in on a deterministic wall-clock ladder (`pumpReplay`): every API read is a heartbeat, an open SSE stream ticks it once a second, and a small interval driver keeps long-lived node processes moving. Idempotent by cursor — concurrent pumps can't double-ingest.
- The console polls immediately when the stream drops (no 20-second blind boot), and the console/join paths retry transient 404s a few times before calling a room dead — isolate sharding made fresh rooms flicker.

### Testing
- 136 tests (was 121): +7 replay-pump cases (deadline ladders, wall-clock advance, resume, finalize) and +8 deploy-config guards (the worker entrypoint, assets binding, build step, and the bundle script's patch sites can't be quietly reverted).

## v1.0 — ForgeHacks build (Dec 2025)

The full loop — scan, diagnose, treat, re-measure — with everything below landing during the hackathon window.

### The engine ladder (performance)
- Map renders through a three-tier engine: WebGL 3D by default, a frame-time quality governor that sheds decoration tiers on weak GPUs (live FPS + tier on the engine badge), and a zero-dependency canvas-2D engine for software-rasterized machines.
- SwiftShader-class rasterizers are detected at boot and handed the 2D engine directly; the page drops its backdrop blurs (`perf-deck`).
- The 2D map pre-bakes storm halos and skill labels into offscreen canvases — one blit per node per frame instead of hundreds of sprite draws. Software-rendered machines went from ~5fps to ~55fps on the seeded cohort.
- 3D map: pointer raycasts ride the frame loop instead of every pointermove; MSAA skipped above a 1× device ratio; a tier-2 rebuild keeps shed decorations hidden.

### Report export
- ⬒ REPORT PDF: the full mission typeset in-browser — at-a-glance metrics, per-skill mastery bars, every storm with verbatim evidence, reteach plans with stations, the roster, the retrieval queue. `dendrite-report-sample.pdf` is a rendered fixture.

### Augment layer (optional, bring-your-own-key)
- ✦ AUGMENT panel: a teacher's own Gemini or OpenAI key, stored in localStorage, called browser → provider. The app's servers never see it.
- With a key: an AI deep-read per storm in the dossier and an executive read in the PDF — clearly labeled, cached per storm.
- Without a key: the deterministic engine is the whole product, unchanged.

### Testing
- 121 tests (was 74): +21 report cases (WinAnsi gate, filename hygiene, model marshalling, PDF bytes), +26 augment cases (dispatch, parsing, prompts, cache, SSR guards).

## v0.1 — the core (Dec 21–24)

- Deterministic pipeline: rational parser, rubric, BKT, pathologist, storms, reteach plans, FSRS, readability gate.
- Room lifecycle API + live SSE stream; core-only ablation switch.
- Landing, mission-control console, student join flow, WebAudio deck.
