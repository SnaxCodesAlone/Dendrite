# Changelog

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
