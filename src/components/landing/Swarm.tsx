"use client";

import Reveal from "../ui/Reveal";
import Tilt from "../ui/Tilt";
import HudPanel from "../ui/HudPanel";
import { AGENTS } from "@/lib/data/taxonomy";

/* ────────────────────────────────────────────────────────────────────────────
   THE ROSTER — the eight diagnostic agents as a living grid.

   Every agent is a deterministic specialist — rule-based parser, pattern
   engine, Bayesian filter, policy table — with a typed contract, a status
   light, and its receipts printed on the card. Maestro gets the command
   strip; the other seven get Tilt-on-hover HudPanels that stagger in 70ms
   apart. The engine decides with math, not vibes.
   ──────────────────────────────────────────────────────────────────────────── */

type Accent = "cyan" | "violet" | "rose" | "lime" | "amber";

const ACCENT_HEX: Record<Accent, string> = {
  cyan: "#22D3EE",
  violet: "#8B5CF6",
  rose: "#F43F5E",
  lime: "#A3E635",
  amber: "#F59E0B",
};

interface RosterSpec {
  /** how the agent decides — its mechanism, on the record */
  mech: string;
  /** what it does on the scan */
  role: string;
  /** one artifact line, straight from a run */
  sharp: string;
  /** mono receipts strip */
  spec: string;
  accent: Accent;
}

const ROSTER: Record<string, RosterSpec> = {
  scribe: {
    mech: "RULE-BASED PARSER",
    role: "Exact rationals from messy handwriting — every answer, every line of work.",
    sharp: "“2/3 + 1/4” → 3/7 — work shown.",
    spec: "206 parsed · 195 exact · 11 second-pass",
    accent: "cyan",
  },
  tracer: {
    mech: "BAYESIAN FILTER",
    role: "Per-skill mastery posteriors, updated on every answer.",
    sharp: "s5-compare 0.34 → 0.19 — novice band.",
    spec: "5 skills · AUC 0.80 on 500 sim learners",
    accent: "violet",
  },
  pathologist: {
    mech: "PATTERN ENGINE",
    role: "Names the misconception against 9 research-documented signatures.",
    sharp: "“add the tops and the bottoms” → mediant addition ×11.",
    spec: "evidence verbatim · confidence ≥ 0.72",
    accent: "rose",
  },
  cartographer: {
    mech: "GRAPH FUSION",
    role: "Fuses posteriors + clusters into the live knowledge map.",
    sharp: "33 nodes live — storm halos are clusters.",
    spec: "particles = students · halos = storms",
    accent: "lime",
  },
  architect: {
    mech: "POLICY TABLE",
    role: "Deterministic reteach plans — misconception × band × size.",
    sharp: "3 stations per storm, picked in under a millisecond.",
    spec: "plan < 1ms · every draft teacher-editable",
    accent: "amber",
  },
  gardener: {
    mech: "FSRS SCHEDULER",
    role: "Times 2-minute retrieval checks per student, per missed skill.",
    sharp: "Intervals 1d · 2d · 8d — re-measure aware.",
    spec: "the scheduler Anki ships · stability tracked",
    accent: "cyan",
  },
  herald: {
    mech: "READABILITY GATE",
    role: "Drafts the parent note behind a grade-8 reading gate.",
    sharp: "Above FK 8? Rejected — retry once, then template.",
    spec: "gate FK ≤ 8 · strength floor p ≥ 0.6",
    accent: "violet",
  },
  maestro: {
    mech: "EVENT ROUTER",
    role: "Orchestrates the swarm — typed contracts, budgets, retries, loop prevention, live stream.",
    sharp: "Every parse, posterior, storm and plan — routed and logged.",
    spec: "8/8 contracts · SSE feed · loop prevention",
    accent: "cyan",
  },
};

export default function Swarm() {
  const maestro = AGENTS.find((a) => a.id === "maestro");
  const rest = AGENTS.filter((a) => a.id !== "maestro");

  return (
    <section id="command" className="relative overflow-hidden border-t border-subline bg-void dotted-bg">
      {/* ambient glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(760px 460px at 12% 8%, rgba(34,211,238,.07), transparent 62%), radial-gradient(700px 460px at 88% 92%, rgba(139,92,246,.08), transparent 62%)",
        }}
      />

      <div className="relative max-w-[1200px] mx-auto px-6 sm:px-8 py-20 sm:py-28">
        <Reveal>
          <p className="section-index mb-4">[05] · THE ROSTER</p>
          <h2 className="font-display font-semibold text-[32px] sm:text-[48px] leading-[1.1] tracking-[-0.02em] max-w-[24ch]">
            Eight diagnostic agents.{" "}
            <span className="grad-text">Every one shows its work.</span>
          </h2>
          <p className="mt-5 text-dim max-w-[62ch] leading-relaxed">
            Deterministic specialists with named jobs and typed contracts — a
            rule-based parser, a pattern engine, a Bayesian filter, a policy
            table. The engine decides with <span className="text-ink">math, not
            vibes</span>, and every decision lands in a feed the teacher can
            audit while it happens.
          </p>
        </Reveal>

        {/* maestro command strip */}
        {maestro && (
          <Reveal delay={120}>
            <HudPanel
              accent={ROSTER.maestro.accent}
              label={`⟨${maestro.name.toUpperCase()}⟩ · ${ROSTER.maestro.mech}`}
              scan
              className="mt-12"
            >
              <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
                <p className="text-[14.5px] text-dim leading-relaxed max-w-[56ch]">
                  {ROSTER.maestro.role}
                </p>
                <p className="ml-auto font-mono text-[10px] uppercase tracking-[0.18em] text-faint">
                  {ROSTER.maestro.spec}
                </p>
              </div>
            </HudPanel>
          </Reveal>
        )}

        {/* the seven specialists — stagger in 70ms apart */}
        <Reveal staggerMs={70} className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {rest.map((a) => {
            const r = ROSTER[a.id];
            if (!r) return null;
            const hex = ACCENT_HEX[r.accent];
            return (
              <Tilt key={a.id} max={6} className="h-full">
                <HudPanel accent={r.accent} label={a.name.toUpperCase()} dense className="h-full">
                  <p className="text-[13.5px] font-medium text-ink leading-snug">{r.role}</p>
                  <p
                    className="mt-2.5 font-mono text-[9.5px] uppercase tracking-[0.18em]"
                    style={{ color: hex, opacity: 0.85 }}
                  >
                    {a.glyph} {r.mech}
                  </p>
                  <div className="mt-3 border-l pl-3" style={{ borderColor: `${hex}44` }}>
                    <p className="text-[12px] text-dim leading-relaxed">{r.sharp}</p>
                  </div>
                  <p className="mt-3 font-mono text-[9.5px] uppercase tracking-[0.14em] text-faint">
                    {r.spec}
                  </p>
                </HudPanel>
              </Tilt>
            );
          })}
        </Reveal>

        {/* 3-gate review strip */}
        <Reveal delay={100}>
          <HudPanel accent="lime" dense label="3-GATE REVIEW · HUMAN IN COMMAND" className="mt-5">
            <div className="grid gap-4 sm:grid-cols-3">
              {[
                ["01", "REVIEW", "every draft lands with the student's evidence attached, verbatim"],
                ["02", "EDIT", "any station, tip, or sentence can be changed inline"],
                ["03", "SHIP", "nothing reaches a student or parent until a teacher clicks"],
              ].map(([n, t, d]) => (
                <div key={n} className="flex gap-3">
                  <p className="font-mono text-[11px] font-medium text-lime pt-0.5">{n}</p>
                  <div>
                    <p className="font-display font-semibold text-[14px] text-ink">{t}</p>
                    <p className="text-[12px] text-dim mt-1 leading-relaxed">{d}</p>
                  </div>
                </div>
              ))}
            </div>
          </HudPanel>
        </Reveal>

        <Reveal delay={60}>
          <p className="mt-8 hud-label">
            deterministic core · rule-based · pattern engine — the math decides,
            the teacher disposes
          </p>
        </Reveal>
      </div>
    </section>
  );
}
