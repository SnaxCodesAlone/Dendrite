"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import HudPanel from "../ui/HudPanel";
import Reveal from "../ui/Reveal";
import Ticker from "../ui/Ticker";

/* ────────────────────────────────────────────────────────────────────────────
   THE PIPELINE — the scan as a mission flow diagram.

   One SVG rail: six stations on a dashed spine, contract links with marching
   dashes (A1's dashFlow keyframe), a traveling pulse dot per stage (SMIL
   animateMotion, mounted only while its stage is live), and Gardener's
   re-measure loop feeding PLAN back into TRACE. Stations light up in
   sequence when the section scrolls into view — a 420ms cascade driven by
   one IntersectionObserver. Under lg the same data renders as a readable
   HTML rail; reduced motion lights everything instantly, dots stay home.
   ──────────────────────────────────────────────────────────────────────────── */

type Accent = "cyan" | "violet" | "rose" | "lime" | "amber";

const ACCENT_HEX: Record<Accent, string> = {
  cyan: "#22D3EE",
  violet: "#8B5CF6",
  rose: "#F43F5E",
  lime: "#A3E635",
  amber: "#F59E0B",
};

interface Stage {
  id: string;
  micro: string; // STAGE 01 · INGEST
  title: string; // ⟨AGENT⟩ · JOB
  desc: [string, string]; // two pre-wrapped lines for the SVG card
  spec: string; // mono receipts strip
  accent: Accent;
}

const STAGES: Stage[] = [
  {
    id: "ingest",
    micro: "STAGE 01 · INGEST",
    title: "⟨MAESTRO⟩ · SCAN OPENS",
    desc: ["28 students join on phones with code", "DEN-4721 — answers stream in live."],
    spec: "SSE · 8 ITEMS · 5 SKILLS",
    accent: "cyan",
  },
  {
    id: "parse",
    micro: "STAGE 02 · PARSE",
    title: "⟨SCRIBE⟩ · EXACT RATIONALS",
    desc: ["Handwritten work resolved to exact", "values — “2/3 + 1/4” → 3/7, work shown."],
    spec: "195 / 206 EXACT · 11 SECOND-PASS",
    accent: "violet",
  },
  {
    id: "trace",
    micro: "STAGE 03 · TRACE",
    title: "⟨TRACER⟩ · MASTERY POSTERIORS",
    desc: ["Bayesian Knowledge Tracing scores every", "skill, per student — 0.9ms per update."],
    spec: "5 SKILLS · AUC 0.80",
    accent: "cyan",
  },
  {
    id: "diagnose",
    micro: "STAGE 04 · DIAGNOSE",
    title: "⟨PATHOLOGIST⟩ · SIGNATURE MATCH",
    desc: ["Wrong answers matched to 9 documented", "misconceptions — evidence cited verbatim."],
    spec: "11 STORMS · CONFIDENCE ≥ 0.72",
    accent: "rose",
  },
  {
    id: "map",
    micro: "STAGE 05 · MAP",
    title: "⟨CARTOGRAPHER⟩ · LIVE MAP",
    desc: ["Posteriors + clusters fuse into the", "knowledge map — storms glow as clusters."],
    spec: "33 NODES · HALOS = CLUSTERS",
    accent: "lime",
  },
  {
    id: "plan",
    micro: "STAGE 06 · PLAN",
    title: "⟨ARCHITECT⟩ · RETEACH PLAN",
    desc: ["The policy table picks 3 stations per", "storm — every draft lands teacher-editable."],
    spec: "PLAN < 1MS · 3 STATIONS PER STORM",
    accent: "amber",
  },
];

/* rail geometry — deterministic, no client measurement needed */
const SPINE = 56;
const CARD = { x: 100, w: 324, h: 140 };
const CY = [110, 324, 538, 752, 966, 1180];
const VIEW = { w: 500, h: 1280 };
const LOOP_X = 470;
const LOOP_FROM = 5; // PLAN
const LOOP_TO = 2; // TRACE
const LOOP_PATH = `M ${CARD.x + CARD.w} ${CY[LOOP_FROM]} L ${LOOP_X} ${CY[LOOP_FROM]} L ${LOOP_X} ${CY[LOOP_TO]} L ${CARD.x + CARD.w} ${CY[LOOP_TO]}`;

const PIPE_CSS = `
.pipe-svg{display:block;width:100%;height:auto;user-select:none}
.pipe-svg text{font-family:var(--font-mono)}
.pipe-note{font-size:10px;letter-spacing:1.8px;fill:#5B6485}
.pipe-card{fill:rgba(13,19,34,.62);stroke:rgba(125,145,255,.12);stroke-width:1;transition:stroke 500ms var(--ease-reveal)}
.pipe-station.on .pipe-card{stroke:var(--st);stroke-opacity:.4}
.pipe-bracket{fill:none;stroke:var(--st);stroke-width:1.4;opacity:0;transition:opacity 500ms var(--ease-reveal)}
.pipe-station.on .pipe-bracket{opacity:.9}
.pipe-micro{font-size:10px;font-weight:500;letter-spacing:2px;fill:var(--st);opacity:.4;transition:opacity 500ms var(--ease-reveal)}
.pipe-station.on .pipe-micro{opacity:1}
.pipe-title{font-size:14px;font-weight:600;letter-spacing:.4px;fill:#3D4670;transition:fill 500ms var(--ease-reveal)}
.pipe-station.on .pipe-title{fill:#EDF1FD}
.pipe-desc{font-size:11px;fill:#39415F;transition:fill 500ms var(--ease-reveal)}
.pipe-station.on .pipe-desc{fill:#97A3C4}
.pipe-spec{font-size:9.5px;letter-spacing:1.4px;fill:#4A5478;transition:fill 500ms var(--ease-reveal)}
.pipe-station.on .pipe-spec{fill:#8A94B8}
.pipe-idx{font-size:10px;letter-spacing:1px;fill:#4A5478;transition:fill 500ms var(--ease-reveal)}
.pipe-station.on .pipe-idx{fill:#97A3C4}
.pipe-node-ring{fill:#0A0E1A;stroke:#232B47;stroke-width:1.2;transition:stroke 500ms var(--ease-reveal)}
.pipe-station.on .pipe-node-ring{stroke:var(--st)}
.pipe-node-core{fill:var(--st);opacity:0;transition:opacity 500ms var(--ease-reveal)}
.pipe-station.on .pipe-node-core{opacity:1}
.pipe-tick{stroke:#232B47;stroke-width:1;transition:stroke 500ms var(--ease-reveal)}
.pipe-station.on .pipe-tick{stroke:var(--st);stroke-opacity:.45}
.pipe-link{fill:none;stroke:rgba(125,145,255,.14);stroke-width:1;stroke-dasharray:3 7;transition:stroke 500ms var(--ease-reveal)}
.pipe-link.on{stroke:var(--st);stroke-opacity:.55;animation:dashFlow 1.1s linear infinite}
.pipe-pulse{filter:drop-shadow(0 0 4px currentColor)}
.pipe-loop{fill:none;stroke:rgba(163,230,53,.16);stroke-width:1;stroke-dasharray:3 7;transition:stroke 500ms var(--ease-reveal)}
.pipe-loop.on{stroke:#A3E635;stroke-opacity:.5;animation:dashFlow 1.1s linear infinite}
.pipe-loop-arrow{fill:rgba(163,230,53,.18);transition:fill 500ms var(--ease-reveal)}
.pipe-loop.on .pipe-loop-arrow{fill:#A3E635}
.pipe-loop-label{font-size:9.5px;letter-spacing:2.2px;fill:#A3E635;opacity:.4;transition:opacity 500ms var(--ease-reveal)}
.pipe-loop.on .pipe-loop-label{opacity:.85}
@media (prefers-reduced-motion: reduce){
  .pipe-link,.pipe-loop{animation:none}
}
`;

export default function Architecture() {
  const [lit, setLit] = useState(0);
  const [reduced, setReduced] = useState(false);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => {
      setReduced(mq.matches);
      if (mq.matches) setLit(STAGES.length);
    };
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  const clearTimers = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };

  const sequence = () => {
    clearTimers();
    setLit(0);
    STAGES.forEach((_, i) => {
      timers.current.push(window.setTimeout(() => setLit(i + 1), 320 + i * 420));
    });
  };

  useEffect(() => {
    const el = document.getElementById("architecture");
    if (!el || reduced) return;
    const io = new IntersectionObserver(
      (entries) => {
        const e = entries[0];
        if (e?.isIntersecting) {
          io.disconnect();
          sequence();
        }
      },
      { threshold: 0.12 }
    );
    io.observe(el);
    return () => {
      io.disconnect();
      clearTimers();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduced]);

  const loopOn = lit >= STAGES.length;

  return (
    <section id="architecture" className="relative overflow-hidden border-t border-subline bg-void dotted-bg">
      {/* ambient indigo glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(720px 460px at 78% 12%, rgba(99,102,241,.10), transparent 65%), radial-gradient(640px 420px at 8% 88%, rgba(139,92,246,.07), transparent 65%)",
        }}
      />
      <style dangerouslySetInnerHTML={{ __html: PIPE_CSS }} />

      <div className="relative max-w-[1200px] mx-auto px-6 sm:px-8 py-20 sm:py-28">
        <Reveal>
          <p className="section-index mb-4">[03] · THE PIPELINE</p>
          <h2 className="font-display font-semibold text-[32px] sm:text-[48px] leading-[1.1] tracking-[-0.02em] max-w-[26ch]">
            The scan is a <span className="grad-text">straight line.</span>
          </h2>
          <p className="mt-5 text-dim max-w-[62ch] leading-relaxed">
            No black box, no vibes — a fixed pipeline of deterministic diagnostic
            agents. Every stage is a named component with a typed contract, and
            the whole run streams to the teacher&apos;s console as it happens.
            Watch the stations come online.
          </p>
        </Reveal>

        <div className="mt-14 grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,540px)] lg:gap-16 items-start">
          {/* left column — mission log + receipts */}
          <div>
            <Reveal delay={100}>
              <HudPanel accent="cyan" label="MISSION LOG · SCAN DEN-4721" scan>
                <div className="space-y-2.5 font-mono text-[12.5px] leading-relaxed">
                  {[
                    { c: "#22D3EE", t: "⟨maestro⟩ scan DEN-4721 opened — 8 items · 5 skills" },
                    { c: "#22D3EE", t: "⟨scribe⟩ parsed 206 answers · 195 exact rationals" },
                    { c: "#8B5CF6", t: "⟨tracer⟩ s5-compare 0.34 → 0.19 (novice)" },
                    { c: "#F43F5E", t: "⟨pathologist⟩ storm: whole-number bias × 11 — “11 is bigger than 7”" },
                    { c: "#F59E0B", t: "⟨architect⟩ plan ready — 3 stations · policy table" },
                    { c: "#A3E635", t: "⟨gardener⟩ 69 retrieval tasks scheduled" },
                  ].map((row) => (
                    <div key={row.t} className="flex items-start gap-2.5">
                      <span
                        className="status-dot mt-[5px] shrink-0"
                        style={{ width: 6, height: 6, background: row.c, color: row.c }}
                      />
                      <span className="text-dim">{row.t}</span>
                    </div>
                  ))}
                </div>
              </HudPanel>
            </Reveal>

            <Reveal delay={180}>
              <div className="mt-4 grid grid-cols-3 gap-4">
                {[
                  { v: <Ticker value={38} />, u: "ms", d: "full pipeline pass" },
                  { v: <Ticker value={0.9} decimals={1} />, u: "ms", d: "per posterior update" },
                  { v: <Ticker value={3} />, u: "min", d: "reteach loop, per storm" },
                ].map((s, i) => (
                  <HudPanel key={i} dense accent="violet">
                    <p className="font-display font-semibold text-[22px] tabular text-ink">
                      {s.v}
                      <span className="ml-1 text-[13px] text-faint">{s.u}</span>
                    </p>
                    <p className="mt-1.5 font-mono text-[9.5px] uppercase tracking-[0.16em] text-faint">{s.d}</p>
                  </HudPanel>
                ))}
              </div>
            </Reveal>

            <Reveal delay={220}>
              <HudPanel accent="lime" dense label="GUARDRAILS · ALWAYS ON" className="mt-4">
                <div className="grid gap-2.5">
                  {[
                    ["TYPED CONTRACTS", "every inter-agent message validated against a schema"],
                    ["BUDGETS + RETRIES", "each agent gets a millisecond budget and one retry"],
                    ["LOOP PREVENTION", "the router kills cycles before they burn the scan"],
                    ["HUMAN GATES", "review, edit, ship — nothing sends without a click"],
                  ].map(([k, d]) => (
                    <div key={k} className="flex items-baseline gap-3">
                      <span
                        className="status-dot shrink-0"
                        style={{ width: 5, height: 5, background: "#A3E635", color: "#A3E635" }}
                      />
                      <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-faint">
                        {k}
                        <span className="ml-2 normal-case tracking-normal font-sans text-[12px] text-dim">
                          {d}
                        </span>
                      </p>
                    </div>
                  ))}
                </div>
              </HudPanel>
            </Reveal>

            {/* compact rail for < lg — same stations, readable sizes */}
            <div className="lg:hidden mt-10 relative">
              <div
                aria-hidden="true"
                className="absolute left-[7px] top-2 bottom-2 w-px"
                style={{
                  backgroundImage:
                    "repeating-linear-gradient(to bottom, rgba(125,145,255,.35) 0 3px, transparent 3px 10px)",
                }}
              />
              {STAGES.map((s, i) => {
                const on = i < lit;
                const hex = ACCENT_HEX[s.accent];
                return (
                  <div key={s.id} className="relative pl-9 pb-6 last:pb-0">
                    <span
                      className="absolute left-0 top-1 h-[15px] w-[15px] rounded-full border"
                      style={{
                        borderColor: on ? hex : "#232B47",
                        background: on ? hex : "#0A0E1A",
                        boxShadow: on ? `0 0 10px ${hex}55` : undefined,
                        transition: "background 500ms var(--ease-reveal), border-color 500ms var(--ease-reveal), box-shadow 500ms var(--ease-reveal)",
                      }}
                    />
                    <div
                      className="inset p-4"
                      style={{
                        borderColor: on ? `${hex}44` : undefined,
                        transition: "border-color 500ms var(--ease-reveal)",
                      }}
                    >
                      <p className="font-mono text-[9.5px] uppercase tracking-[0.2em]" style={{ color: on ? hex : "#4A5478" }}>
                        {s.micro}
                      </p>
                      <p className="mt-1.5 font-display font-semibold text-[15px] text-ink">{s.title}</p>
                      <p className="mt-1.5 text-[13px] text-dim leading-relaxed">{s.desc.join(" ")}</p>
                      <p className="mt-2.5 font-mono text-[9.5px] uppercase tracking-[0.14em] text-faint">{s.spec}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* right column — the flow rail (lg+) */}
          <Reveal delay={160}>
            <div>
              <svg
                className="pipe-svg"
                viewBox={`0 0 ${VIEW.w} ${VIEW.h}`}
                role="img"
                aria-label="Six-station diagnostic pipeline: ingest, parse, trace, diagnose, map, plan — with a re-measure loop back to trace."
              >
                {/* frame annotations — clear of the first/last cards */}
                <text x={8} y={22} className="pipe-note">
                  SCAN DEN-4721 · SIX STATIONS
                </text>
                <text x={8} y={VIEW.h - 12} className="pipe-note">
                  TYPED CONTRACTS · BUDGETS · RETRIES
                </text>

                {/* spine contract links + traveling pulses */}
                {CY.slice(0, -1).map((y, i) => {
                  const seg = `M ${SPINE} ${y + 16} L ${SPINE} ${CY[i + 1] - 16}`;
                  const on = lit > i + 1;
                  const st = STAGES[i + 1];
                  return (
                    <g key={`link-${i}`}>
                      <path
                        d={seg}
                        className={`pipe-link ${on ? "on" : ""}`}
                        style={{ "--st": ACCENT_HEX[st.accent], "--dash-len": 10 } as CSSProperties}
                      />
                      {on && !reduced && (
                        <circle r={3} fill={ACCENT_HEX[st.accent]} className="pipe-pulse" style={{ color: ACCENT_HEX[st.accent] }}>
                          <animateMotion dur="1.5s" repeatCount="indefinite" begin={`${-(i * 0.42).toFixed(2)}s`} path={seg} />
                        </circle>
                      )}
                    </g>
                  );
                })}

                {/* re-measure loop: PLAN → TRACE */}
                <g className={`pipe-loop ${loopOn ? "on" : ""}`}>
                  <path d={LOOP_PATH} style={{ "--dash-len": 10 } as CSSProperties} />
                  <path
                    className="pipe-loop-arrow"
                    d={`M ${CARD.x + CARD.w} ${CY[LOOP_TO]} l 9 -4.5 v 9 z`}
                  />
                  <text
                    transform={`rotate(-90 ${LOOP_X + 16} ${(CY[LOOP_FROM] + CY[LOOP_TO]) / 2})`}
                    x={LOOP_X + 16}
                    y={(CY[LOOP_FROM] + CY[LOOP_TO]) / 2}
                    textAnchor="middle"
                    className="pipe-loop-label"
                  >
                    RE-MEASURE · ⟨GARDENER⟩ · FSRS 1d / 2d / 8d
                  </text>
                  {loopOn && !reduced && (
                    <circle r={3} fill="#A3E635" className="pipe-pulse" style={{ color: "#A3E635" }}>
                      <animateMotion dur="3.4s" repeatCount="indefinite" path={LOOP_PATH} />
                    </circle>
                  )}
                </g>

                {/* stations */}
                {STAGES.map((s, i) => {
                  const cy = CY[i];
                  const on = i < lit;
                  const x = CARD.x;
                  const y = cy - CARD.h / 2;
                  return (
                    <g
                      key={s.id}
                      className={`pipe-station ${on ? "on" : ""}`}
                      style={{ "--st": ACCENT_HEX[s.accent] } as CSSProperties}
                    >
                      {/* card + corner brackets */}
                      <rect className="pipe-card" x={x} y={y} width={CARD.w} height={CARD.h} rx={10} />
                      <path className="pipe-bracket" d={`M ${x} ${y + 12} L ${x} ${y} L ${x + 12} ${y}`} />
                      <path
                        className="pipe-bracket"
                        d={`M ${x + CARD.w - 12} ${y + CARD.h} L ${x + CARD.w} ${y + CARD.h} L ${x + CARD.w} ${y + CARD.h - 12}`}
                      />
                      <text className="pipe-micro" x={x + 18} y={cy - 42}>
                        {s.micro}
                      </text>
                      <text className="pipe-title" x={x + 18} y={cy - 14}>
                        {s.title}
                      </text>
                      <text className="pipe-desc" x={x + 18} y={cy + 10}>
                        {s.desc[0]}
                      </text>
                      <text className="pipe-desc" x={x + 18} y={cy + 28}>
                        {s.desc[1]}
                      </text>
                      <text className="pipe-spec" x={x + 18} y={cy + 54}>
                        {s.spec}
                      </text>

                      {/* spine node + tick */}
                      <circle className="pipe-node-ring" cx={SPINE} cy={cy} r={16} />
                      <circle className="pipe-node-core" cx={SPINE} cy={cy} r={5} />
                      <text className="pipe-idx" x={SPINE} y={cy - 26} textAnchor="middle">
                        {`0${i + 1}`}
                      </text>
                      <line className="pipe-tick" x1={SPINE + 16} y1={cy} x2={x} y2={cy} />
                    </g>
                  );
                })}
              </svg>

              {/* legend + rerun */}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <p className="hud-label">
                  <span className="text-signal">●</span> station live · ⋯ contract ·{" "}
                  <span className="text-signal">↻</span> re-measure loop
                </p>
                <button
                  type="button"
                  onClick={sequence}
                  className="font-mono text-[10px] uppercase tracking-[0.2em] text-faint border border-subline rounded px-3 py-1.5 transition-colors hover:text-cyan hover:border-cyan/40"
                >
                  rerun sequence
                </button>
              </div>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
