# DENDRITE — Devpost submission

**Event:** ForgeHacks, December 2026
**Track:** AI + Education
**Team:** CookieFilled × SnaxCodes (Sanskar Kumar)
**Demo:** https://dendrite-forgehacks-tcc8.zai-ai.site

## Short description

Live class diagnostics: students write their fraction reasoning; deterministic agents name the misconception; the map shows the storms.

## Inspiration

Teachers work 53-hour weeks (RAND, 2023), and the most valuable hour — figuring out *why* each student is wrong — happens at 11pm, beyond contract hours, from memory, across 100+ written answers. Gradebooks record the score. Nobody at classroom scale records the *why*.

The why is documented. Nine named, researched misconceptions account for most wrong fraction answers (Ni & Zhou 2005; Stigler, Givvin & Thompson 2010), and the cures are published too (Siegler et al., IES Practice Guide 2010). What was missing was the instrument. So we built it: not a tutor, not another quiz app — a diagnostician.

## What it does

The teacher builds a room at mission control — name the class, pick a curated kit or write their own items with labeled expected wrong answers — and puts a join code + QR on the board. Students join from any device, no accounts, and answer open-response fraction items, writing their reasoning. A pipeline of eight rule-based agents then:

1. **Parses** the written answers into exact rational numbers ("3/7 because you add the tops and the bottoms" → 3/7, plus the reasoning) with a dependency-free recursive-descent parser. Scoring is cross-multiplied fraction equality — never floating point.
2. **Tracks mastery** with real Bayesian Knowledge Tracing (Corbett & Anderson 1995), extended with soft evidence for partial credit.
3. **Diagnoses** every wrong answer by matching it to the nine-entry research taxonomy — the numeric signature confirmed by the student's own words — then clusters shared wrong mental models into class-wide storms on a live 3D knowledge map.
4. **Treats**: a three-station reteach plan per storm from a fixed policy table, an FSRS spaced-retrieval schedule per student, and a parent-note draft behind a grade-8 readability gate. The teacher reviews, edits, ships.
5. **Re-measures** a week later: the second wave runs the same pipeline, storms shrink, and the map shows the class healing.

A CORE-ONLY MODE switch in the console strips the diagnostic layer — storms, plans, schedules, notes — down to raw scores, then re-materializes it from the collected evidence. One click shows exactly what the diagnostic layer is worth.

At the end of class, one button typesets the whole mission into a printable PDF report — metrics, per-skill mastery, every storm with its verbatim evidence, the reteach plans, the roster, the retrieval queue — generated entirely in the browser. And for teachers who want an extra layer, an optional augment panel accepts their own Gemini or OpenAI key (stored in their browser, called peer-to-peer, never sent to our servers) to add clearly-labeled AI deep-reads to dossiers and the report. The deterministic engine runs fully without it — that is the point.

## How we built it

Determinism was the design rule from day one. The analytical core is pure, rule-based TypeScript: a recursive-descent rational parser (mixed numbers, decimals, number words, conclusion-first writing, self-corrections), a rubric that scores by cross-multiplied equality over exact rationals, a BKT filter per skill, signature-based misconception matching over a nine-entry cited taxonomy, agglomerative storm clustering, a policy table for reteach plans, the FSRS scheduler for retrieval timing, and a Flesch-formula readability gate on every parent note.

Maestro, the orchestrator, runs the eight agents over a typed event bus with per-agent timing and contract checks, streaming every event to the teacher's console over server-sent events. The console is Next.js 14 with a three.js WebGL knowledge map (instanced student particles, storm halos, orbit controls) plus a command palette, projector mode, and a per-student inspector; the student join flow is a simple responsive form. The map renders through an engine ladder — a frame-time governor sheds decoration tiers on weak GPUs, and software-rasterized machines drop to a zero-dependency canvas-2D engine with the same interaction contract — so it stays smooth on classroom hardware. The report is typeset client-side with jsPDF. The whole suite is 121 Vitest tests, including a BKT predictive-validity test (AUC > 0.75 over 500 simulated learners, ~3,500 predictions), a full-cohort ablation run that must produce zero diagnostic outputs, and a regression test holding seeded answers to 100% agreement with intended diagnoses.

## Challenges

- **Written-reasoning parsing.** Kids write "3 over 7", "two and a half", "so 11/12", "not 3/11, its 3/7". We built a recursive-descent parser over exact rationals with a conclusion-marker heuristic and a negation-aware matcher, so self-corrections parse to the student's final answer and negations ("I did not add the tops") stop producing false positives.
- **Real-time SSE.** A full room streams hundreds of events. The feed pauses, filters by agent and severity, and holds its place at the pause point, so a full-class scan stays readable at speed. Reconnects replay cleanly.
- **Honest limits.** The easy route is force-fitting every wrong answer to a taxonomy entry. We label unmatched errors `undetected-error`, keep a strength floor so no struggling student is called strong, and reject parent-note drafts above the readability gate.

## Accomplishments

- The full loop — scan, diagnose, treat, re-measure — runs on pure code with zero configuration.
- The ablation switch: the diagnostic layer's value is demonstrable, not asserted.
- 121 green tests; evidence-linked diagnoses with verbatim student quotes; a live class map a teacher can read from the back of the room; a take-home PDF report.
- The map holds ~55fps on the software-rendered machines that actually sit in classrooms.

## What we learned

- Diagnosis at classroom scale is an information-extraction problem, and exact rational arithmetic beats clever statistics here.
- Research taxonomies are code-shaped: every documented misconception is a signature — a wrong answer plus the words that produce it.
- A live feed needs editorial judgment as much as throughput.

## Built with

Next.js 14, TypeScript, three.js, jsPDF, Tailwind CSS, WebAudio, server-sent events, Bun, Vitest.

## Links

- Live demo: https://dendrite-forgehacks-tcc8.zai-ai.site
- Repository: <add repo URL before submitting>
- Video: <add the 3-minute demo URL before submitting>
