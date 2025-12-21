"use client";

import { useState, type ReactNode } from "react";
import HudPanel from "../ui/HudPanel";
import Reveal from "../ui/Reveal";
import Ticker from "../ui/Ticker";

/* ────────────────────────────────────────────────────────────────────────────
   THE RECEIPTS — "not just a wrapper", proven with a switch.

   CORE-ONLY MODE: a pure-visual toggle that flips the demo panels between
   FULL ENGINE (narrated storms + plans) and CORE-ONLY (the same panels
   collapsed to raw scores). The swap is GPU-only — opacity + transform on
   two stacked layers, no height animation. The punchline is the point:
   the diagnostic layer is the product.
   ──────────────────────────────────────────────────────────────────────────── */

const STORMS_FULL = [
  { name: "Mediant addition", n: 11, p: 0.81, quote: "add the tops and the bottoms" },
  { name: "Whole-number bias", n: 9, p: 0.77, quote: "11 is bigger than 7" },
  { name: "Gap thinking", n: 6, p: 0.74, quote: "both are one away from the whole" },
];

const STORMS_CORE = [
  "M-MEDIANT   n=11  p=0.81  sig-hits 11/206",
  "M-WNB       n=9   p=0.77  sig-hits  9/206",
  "M-GAP       n=6   p=0.74  sig-hits  6/206",
  "cluster=3 · pattern-engine v2 · evidence=on",
];

const PLAN_FULL = [
  { s: "S1 · SAME-UNIT BARS", d: "both fractions drawn on one unit bar — 3/7 lands outside both" },
  { s: "S2 · CD RESCUE", d: "fold-the-paper routine, then common denominators" },
  { s: "S3 · BENCHMARK", d: "place 1/2, 3/7, 3/11 on the number line" },
];

const PLAN_CORE = [
  "S1=LEN-BAR     grp=11  dur=8m  src=policy",
  "S2=CD-RESCUE   grp=11  dur=8m  src=policy",
  "S3=CF-DRILL    grp=4   dur=6m  src=policy",
  "key = miscon × band × size · table v2.3",
];

/** The raw-scores layer — fades in over the dimmed narration when the core strips it. */
function RawLayer({ core, lines }: { core: boolean; lines: string[] }) {
  return (
    <div
      className="absolute inset-0 flex flex-col justify-center rounded-md border border-lime/15 px-4 py-3"
      style={{
        opacity: core ? 1 : 0,
        transform: core ? "none" : "translateY(8px)",
        pointerEvents: "none",
        background: "linear-gradient(160deg, rgba(10,14,26,.92), rgba(5,7,15,.88))",
        transition: "opacity 260ms var(--ease-out), transform 260ms var(--ease-out)",
      }}
      aria-hidden={!core}
    >
      <p className="font-mono text-[9px] uppercase tracking-[0.22em] text-lime/70">
        core-only output · raw scores
      </p>
      <div className="mt-2 space-y-1.5">
        {lines.map((l) => (
          <p key={l} className="font-mono text-[12px] leading-relaxed text-lime whitespace-pre">
            {l}
          </p>
        ))}
      </div>
    </div>
  );
}

export default function AntiWrapper() {
  const [core, setCore] = useState(false);

  return (
    <section id="receipts" className="relative overflow-hidden border-t border-subline bg-raised dotted-bg">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(800px 440px at 84% 0%, rgba(245,158,11,.06), transparent 62%)",
        }}
      />
      <div className="relative max-w-[1200px] mx-auto px-6 sm:px-8 py-20 sm:py-28">
        <Reveal>
          <p className="section-index mb-4">[04] · THE RECEIPTS</p>
          <h2 className="font-display font-semibold text-[32px] sm:text-[48px] leading-[1.1] tracking-[-0.02em] max-w-[26ch]">
            &ldquo;Not just a wrapper&rdquo; is a{" "}
            <span className="serif-accent">toggle</span>, not a claim.
          </h2>
          <p className="mt-5 text-dim max-w-[62ch] leading-relaxed">
            The analytical core — rational parser, rubric, Bayesian Knowledge
            Tracing, signature clustering, FSRS scheduling, readability gates —
            is deterministic, tested code. Narration is polish, never
            load-bearing. Switch it off and the diagnosis still happens:
          </p>
        </Reveal>

        {/* CORE-ONLY MODE demo panel */}
        <Reveal delay={120}>
          <div className="mt-12">
            <HudPanel accent={core ? "amber" : "cyan"} label="CORE-ONLY MODE · DEMO">
              {/* switch row */}
              <div className="flex flex-wrap items-center justify-between gap-4">
                <span
                  className={`mono text-[10.5px] px-2 py-1 rounded border transition-colors duration-200 ${
                    core
                      ? "bg-amber/15 text-amber border-amber/30"
                      : "bg-cyan/15 text-cyan border-cyan/30"
                  }`}
                >
                  {core ? "CORE-ONLY — RAW SCORES" : "FULL ENGINE — NARRATED"}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={core}
                  aria-label="toggle core-only mode"
                  onClick={() => setCore(!core)}
                  className={`relative h-[30px] w-[56px] rounded-full border transition-colors duration-200 ${
                    core ? "border-amber/50 bg-amber/15" : "border-cyan/50 bg-cyan/15"
                  }`}
                >
                  <span
                    className={`absolute top-[3px] left-[3px] h-[22px] w-[22px] rounded-full transition-transform duration-200 ease-spring ${
                      core ? "translate-x-[26px] bg-amber" : "translate-x-0 bg-cyan"
                    }`}
                    style={{
                      boxShadow: core
                        ? "0 0 10px rgba(245,158,11,.55)"
                        : "0 0 10px rgba(34,211,238,.55)",
                    }}
                  />
                </button>
              </div>

              {/* the two panels — storms + plan, both collapse to raw scores */}
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <HudPanel accent="rose" dense label="STORMS · ⟨PATHOLOGIST⟩">
                  <div className="relative min-h-[236px]">
                    <div
                      style={{
                        opacity: core ? 0.12 : 1,
                        transform: core ? "scale(0.985)" : "none",
                        transition:
                          "opacity 260ms var(--ease-out), transform 260ms var(--ease-out)",
                      }}
                    >
                      <div className="space-y-3">
                        {STORMS_FULL.map((s) => (
                          <div key={s.name} className="inset p-3.5">
                            <div className="flex items-baseline justify-between gap-3">
                              <p className="text-[13.5px] font-medium text-ink">
                                {s.name}{" "}
                                <span className="font-mono text-[11px] text-faint">×{s.n}</span>
                              </p>
                              <p className="mono text-[11px] tabular text-rose">
                                p={s.p.toFixed(2)}
                              </p>
                            </div>
                            <p className="mt-1 text-[12px] text-dim">
                              &ldquo;{s.quote}&rdquo; — verbatim evidence
                            </p>
                            <div className="mt-2.5 h-1 rounded bg-rose/15">
                              <div
                                className="storm-pulse h-full rounded bg-rose"
                                style={{ width: `${Math.round(s.p * 100)}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                    <RawLayer core={core} lines={STORMS_CORE} />
                  </div>
                </HudPanel>

                <HudPanel accent="amber" dense label="RETEACH PLAN · ⟨ARCHITECT⟩">
                  <div className="relative min-h-[236px]">
                    <div
                      style={{
                        opacity: core ? 0.12 : 1,
                        transform: core ? "scale(0.985)" : "none",
                        transition:
                          "opacity 260ms var(--ease-out), transform 260ms var(--ease-out)",
                      }}
                    >
                      <div className="space-y-3">
                        {PLAN_FULL.map((p) => (
                          <div key={p.s} className="inset p-3.5">
                            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-amber/90">
                              {p.s}
                            </p>
                            <p className="mt-1.5 text-[12.5px] text-dim leading-relaxed">{p.d}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                    <RawLayer core={core} lines={PLAN_CORE} />
                  </div>
                </HudPanel>
              </div>

              {/* status chips */}
              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">
                {["storms stay", "plans stay", "feed keeps streaming"].map((c) => (
                  <span
                    key={c}
                    className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-faint"
                  >
                    <span
                      className="status-dot"
                      style={{ width: 6, height: 6, background: "#A3E635", color: "#A3E635" }}
                    />
                    {c}
                  </span>
                ))}
                <span className="ml-auto text-[12px] text-faint">
                  In the live console this switch is real — it flips the running
                  session mid-scan.
                </span>
              </div>
            </HudPanel>
          </div>
        </Reveal>

        {/* punchline */}
        <Reveal delay={100}>
          <div className="mt-12 text-center">
            <p className="font-display font-semibold text-[24px] sm:text-[32px] leading-[1.2] tracking-[-0.02em] text-ink max-w-[34ch] mx-auto">
              Flip the mode mid-scan: the storms stay, the plans stay, the scores
              keep streaming. <span className="grad-text">The diagnostic layer is the product.</span>
            </p>
          </div>
        </Reveal>

        {/* receipts grid */}
        <div className="mt-12 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[
            {
              k: (
                <>
                  <Ticker value={71} /> <span className="text-faint">/ 71</span>
                </>
              ),
              v: "engine unit tests green — parser, rubric, BKT, clustering, FSRS, gates. Deterministic, every one.",
              accent: "cyan" as const,
            },
            {
              k: (
                <>
                  AUC <Ticker value={0.8} decimals={2} />
                </>
              ),
              v: "BKT filter on 500 simulated learners — predictive-validity and miscalibration checks run in CI.",
              accent: "violet" as const,
            },
            {
              k: (
                <>
                  <Ticker value={11} /> storms
                </>
              ),
              v: "surfaced on the seeded 28-student cohort — each carrying verbatim evidence quotes.",
              accent: "rose" as const,
            },
            {
              k: "1d · 2d · 8d",
              v: "real FSRS intervals scheduled per student, per missed skill.",
              accent: "lime" as const,
            },
            {
              k: "FK ≤ 8",
              v: "readability gate every parent note must pass before it ships.",
              accent: "amber" as const,
            },
            {
              k: <Ticker value={0} />,
              v: "opaque calls inside the diagnostic core — flip the switch above and watch it run bare.",
              accent: "cyan" as const,
            },
          ].map((r, i) => (
            <Reveal key={i} delay={i * 60} className="h-full">
              <HudPanel accent={r.accent} dense className="h-full">
                <p className="font-display font-semibold text-[26px] tabular text-ink">{r.k}</p>
                <p className="mt-2 text-[12.5px] text-dim leading-relaxed">{r.v}</p>
              </HudPanel>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
