"use client";

/**
 * HowItWorks — the scan as three connected stations (LAUNCH → ANSWER →
 * DIAGNOSE). Numbered HUD chips ride an SVG rail that draws itself on
 * scroll-into-view (stroke-dashoffset transition) and then carries a flowing
 * signal dash. A fourth micro-panel runs the one-class-period lifecycle
 * bar. Reduced motion: the rail renders fully drawn, no flow.
 */
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import GlowCard, { type GlowAccent } from "../ui/GlowCard";
import HudPanel from "../ui/HudPanel";
import Reveal from "../ui/Reveal";

/* ── thin-line glyph set (stroke-only, currentColor) ───────────────────── */

function Glyph({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="block h-6 w-6">
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {children}
      </g>
    </svg>
  );
}

/** station 01 — radar sweep: the room goes live */
const GlyphLaunch = (
  <Glyph>
    <circle cx="12" cy="12" r="9" opacity="0.4" />
    <circle cx="12" cy="12" r="4.75" opacity="0.8" />
    <path d="M12 12l6.4-4.4" />
    <circle cx="12" cy="12" r="0.9" fill="currentColor" stroke="none" />
  </Glyph>
);

/** station 02 — a phone mid-answer, reasoning being typed */
const GlyphAnswer = (
  <Glyph>
    <rect x="7.25" y="3" width="9.5" height="18" rx="2.4" />
    <path d="M10.4 17.75h3.2" />
    <path d="M10.2 9.6h.01M12 9.6h.01M13.8 9.6h.01" strokeWidth="2.4" />
  </Glyph>
);

/** station 03 — the pulse readout: diagnosis in the waveform */
const GlyphDiagnose = (
  <Glyph>
    <path d="M2.5 12h3.6l2.1-5.4 3.5 11 2.5-7 1.5 1.4h5.3" />
  </Glyph>
);

/* ── the three stations ─────────────────────────────────────────────────── */

type Step = {
  n: string;
  title: string;
  time: string;
  body: string;
  tag: string;
  accent: GlowAccent;
  hex: string;
  icon: ReactNode;
};

const STEPS: Step[] = [
  {
    n: "01",
    title: "LAUNCH",
    time: "T+0 · 20 SECONDS",
    body: "Open a room from the console and put the code on the board — DEN-4721. No app, no accounts: anything with a browser joins.",
    tag: "⟨maestro⟩ opens the channel",
    accent: "cyan",
    hex: "#22D3EE",
    icon: GlyphLaunch,
  },
  {
    n: "02",
    title: "ANSWER",
    time: "T+0:20 → T+3:00",
    body: "Students join on their phones and type their reasoning — not just the answer — through 8 fraction items. The words carry the diagnosis.",
    tag: "⟨scribe⟩ · ⟨tracer⟩",
    accent: "violet",
    hex: "#A78BFA",
    icon: GlyphAnswer,
  },
  {
    n: "03",
    title: "DIAGNOSE",
    time: "WHILE THEY TYPE",
    body: "The console names the misconception in each student's own words, clusters the shared ones into storms, and hands you a 3-station reteach plan — before the bell.",
    tag: "⟨pathologist⟩ · ⟨cartographer⟩ · ⟨architect⟩",
    accent: "lime",
    hex: "#A3E635",
    icon: GlyphDiagnose,
  },
];

/* ── the room lifecycle bar (micro-panel 04) ───────────────────────────── */

const SEGS = [
  { label: "OPEN", grow: 1, fill: "rgba(34, 211, 238, 0.8)" },
  { label: "ANSWER", grow: 5, fill: "rgba(139, 92, 246, 0.8)" },
  { label: "DIAGNOSE", grow: 2, fill: "rgba(244, 63, 94, 0.85)" },
  { label: "RETEACH", grow: 4, fill: "rgba(163, 230, 53, 0.85)" },
  { label: "LIVE TIL BELL", grow: 8, fill: "rgba(125, 145, 255, 0.18)" },
];

const RAIL_LEN = 800; // viewBox units: x 200 → 1000 of 1200 (station chip centers)

export default function HowItWorks() {
  const [drawn, setDrawn] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    if (
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      typeof IntersectionObserver === "undefined"
    ) {
      setDrawn(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            setDrawn(true);
            io.disconnect();
          }
        }
      },
      { threshold: 0.25 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const railStyle: CSSProperties = {
    strokeDasharray: RAIL_LEN,
    strokeDashoffset: drawn ? 0 : RAIL_LEN,
    transition: "stroke-dashoffset 1300ms cubic-bezier(.16,1,.3,1)",
  };

  const flowStyle = {
    "--dash-len": "20px",
    opacity: drawn ? 1 : 0,
    transition: "opacity 500ms ease 1100ms",
  } as CSSProperties;

  return (
    <section id="how" className="relative overflow-hidden">
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(ellipse 70% 60% at 50% 0%, rgba(110,123,242,0.05), transparent 70%)",
        }}
      />
      <div className="relative max-w-[1200px] mx-auto px-6 sm:px-8 py-20 sm:py-28">
        <Reveal>
          <p className="section-index mb-4">[02] · THE OPERATION</p>
          <h2 className="font-display font-semibold text-[32px] sm:text-[48px] leading-[1.1] tracking-[-0.02em]">
            Launch. Answer. <span className="grad-text">Diagnose.</span>
          </h2>
          <p className="mt-5 text-dim max-w-[60ch] leading-relaxed">
            Three moves, one class period. The teacher runs the room; eight diagnostic
            agents read every written word and hand back the reteach plan before the
            bell.
          </p>
        </Reveal>

        <div ref={wrapRef} className="relative mt-12 sm:mt-14">
          {/* connector rail — draws through the station chips on scroll-into-view */}
          <svg
            aria-hidden="true"
            viewBox="0 0 1200 36"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-x-0 top-0 hidden h-9 w-full lg:block"
          >
            <line
              x1="200"
              y1="18"
              x2="1000"
              y2="18"
              stroke="rgba(125, 145, 255, 0.45)"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
              style={railStyle}
            />
            <line
              x1="200"
              y1="18"
              x2="1000"
              y2="18"
              stroke="rgba(34, 211, 238, 0.6)"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
              strokeDasharray="5 15"
              className="animate-dashFlow"
              style={flowStyle}
            />
          </svg>

          {/* station chips — centered over their cards at lg, stacked below */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-5">
            {STEPS.map((s, i) => (
              <Reveal key={s.n} delay={i * 70} className="flex">
                <span className="inline-flex h-9 items-center gap-2.5 rounded-full border border-strongline bg-space-panel px-4 shadow-[0_0_18px_rgba(34,211,238,0.08)]">
                  <span
                    className="mono text-[11px] font-semibold tracking-[0.08em]"
                    style={{ color: s.hex }}
                  >
                    {s.n}
                  </span>
                  <span className="h-3 w-px bg-strongline/70" />
                  <span className="hud-label-sm">{s.title}</span>
                </span>
              </Reveal>
            ))}
          </div>

          {/* the station cards */}
          <div className="mt-6 grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-3">
            {STEPS.map((s, i) => (
              <Reveal key={s.n} delay={i * 90 + 120} className="h-full">
                <GlowCard accent={s.accent} className="flex h-full flex-col p-6">
                  <div className="mb-5 flex items-start justify-between">
                    <span style={{ color: s.hex }}>{s.icon}</span>
                    <span className="hud-label-sm">{s.time}</span>
                  </div>
                  <h3 className="font-display font-semibold text-2xl leading-[1.2] tracking-[-0.01em]">
                    {s.title}
                  </h3>
                  <p className="mt-3 flex-1 text-sm leading-relaxed text-dim">
                    {s.body}
                  </p>
                  <p className="mono mt-5 border-t border-subline pt-4 text-[11px] text-faint">
                    {s.tag}
                  </p>
                </GlowCard>
              </Reveal>
            ))}
          </div>
        </div>

        {/* micro-panel 04 — the room lifecycle bar */}
        <Reveal delay={140}>
          <HudPanel label="ROOM LIFECYCLE" accent="amber" className="mt-4 sm:mt-5">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:gap-10">
              <div className="shrink-0 lg:max-w-[340px]">
                <h3 className="font-display font-semibold text-lg tracking-[-0.01em]">
                  The room lives for one class period.
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-dim">
                  Open at T+0, closed by the bell. Launch, answer, diagnosis, and the
                  reteach plan all land while the class is still in the room.
                </p>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-4">
                  <span className="hud-label-sm">T+0 · ROOM OPENS</span>
                  <span className="hud-label-sm flex items-center gap-2">
                    T+45:00 · ROOM EXPIRES
                    <span className="status-dot text-amber-500" />
                  </span>
                </div>
                <div
                  className="mt-2 flex h-2.5 gap-px overflow-hidden rounded-full border border-subline bg-space-inset"
                  role="img"
                  aria-label="Timeline: room opens, three-minute answer scan, diagnosis while typing, reteach plan, then live until the bell."
                >
                  {SEGS.map((g) => (
                    <div
                      key={g.label}
                      className="h-full"
                      style={{ flexGrow: g.grow, flexBasis: 0, background: g.fill }}
                    />
                  ))}
                </div>
                <div className="mt-2 hidden gap-px lg:flex">
                  {SEGS.map((g) => (
                    <div
                      key={g.label}
                      className="flex min-w-0 justify-center"
                      style={{ flexGrow: g.grow, flexBasis: 0 }}
                    >
                      <span className="mono whitespace-nowrap text-[9px] uppercase tracking-[0.14em] text-faint">
                        {g.label}
                      </span>
                    </div>
                  ))}
                </div>
                <p className="mono mt-2 text-[9px] uppercase tracking-[0.14em] text-faint">
                  scale approximate · diagnosis runs while they type
                </p>
              </div>
            </div>
          </HudPanel>
        </Reveal>
      </div>
    </section>
  );
}
