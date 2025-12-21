"use client";

/* ============================================================================
 * Hero — the landing first paint.
 *
 * Left/center stage: the synapse field (Hero3D, canvas 2D) breathing behind a
 * kinetic headline — words stagger up with rise+fade, the key word carrying
 * the drifting cyan→violet gradient. Under it: two CTAs, a live room-code
 * chip typed out in mono, and three count-up mini-stats. The telemetry
 * marquee at the bottom edge is exported — the page footer reuses it.
 * ========================================================================== */

import Link from "next/link";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import Magnetic from "../ui/Magnetic";
import TypeLine from "../ui/TypeLine";
import CountUp from "../ui/Ticker";

/** the synapse field — signal pulses crossing a living node graph (canvas 2D) */
const Hero3D = dynamic(() => import("./Hero3D"), { ssr: false });

const ROOM_CODE = "DEN-7G4K";

/** the kinetic headline — [line][word]; `grad` rides the drifting gradient */
const HEADLINE: { w: string; grad?: boolean }[][] = [
  [{ w: "Scan" }, { w: "the" }, { w: "room." }],
  [
    { w: "Find" },
    { w: "the" },
    { w: "storm", grad: true },
    { w: "before" },
    { w: "it" },
    { w: "sticks." },
  ],
];

const STATS: {
  value: number;
  label: string;
  prefix?: string;
  suffix?: string;
  valueClass: string;
}[] = [
  { value: 8, label: "diagnostic agents", valueClass: "text-cyan-300" },
  { value: 9, label: "documented misconceptions", valueClass: "text-violet-300" },
  { value: 10, label: "scan to reteach plan", prefix: "<", suffix: " min", valueClass: "text-lime-300" },
];

export default function Hero() {
  const [inView, setInView] = useState(false); // mount reveal — drives every entrance below
  const [rm, setRm] = useState(false);

  useEffect(() => {
    setRm(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    // double rAF — the initial hidden styles commit before the reveal starts
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setInView(true));
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, []);

  const shown = inView || rm;

  // entrance helper — rise + fade (+ blur settle) on the reveal curve
  const T = (dur: number, delay = 0) =>
    rm
      ? "none"
      : `opacity ${dur}ms var(--ease-reveal) ${delay}ms, transform ${dur}ms var(--ease-reveal) ${delay}ms, filter ${dur}ms var(--ease-reveal) ${delay}ms`;
  const rise = (delay: number, dur = 650) => ({
    opacity: shown ? 1 : 0,
    transform: shown ? "none" : "translateY(24px)",
    transition: T(dur, delay),
  });

  let wordIndex = 0; // global stagger across both lines

  return (
    <header className="relative min-h-[100svh] flex flex-col overflow-hidden">
      {/* the synapse field — pulses firing along the node graph, z-0 under scrims/content */}
      <div className="absolute inset-0 z-0">
        <Hero3D />
      </div>
      {/* vignette + scrim — the scrim quiets the field under the type */}
      <div className="absolute inset-0 z-[1] bg-[radial-gradient(ellipse_80%_60%_at_50%_0%,rgba(110,123,242,0.10),transparent_60%)]" />
      <div className="absolute inset-0 z-[1] bg-[radial-gradient(ellipse_46%_42%_at_50%_48%,rgba(5,7,15,0.42),transparent_66%)]" />

      <div className="relative z-[2] flex-1 flex flex-col items-center justify-center px-6 sm:px-8 pt-24 sm:pt-28 pb-14 text-center">
        <div className="w-full max-w-4xl flex flex-col items-center">
          {/* eyebrow */}
          <div className="flex items-center justify-center gap-2.5 hud-label" style={rise(0, 550)}>
            <span
              className="status-dot text-lime-400"
              style={{ width: 7, height: 7 }}
              aria-hidden="true"
            />
            <span className="text-lime-400/90">LIVE CLASS DIAGNOSTICS</span>
            <span className="text-faint">·</span>
            <span>FORGEHACKS 2026</span>
          </div>

          {/* the kinetic headline — word-by-word rise, the storm word drifting */}
          <h1
            aria-label="Scan the room. Find the storm before it sticks."
            className="mt-6 font-display font-bold tracking-[-0.03em] leading-[1.06] text-[42px] sm:text-[62px] lg:text-[72px]"
          >
            {HEADLINE.map((line, li) => (
              <span key={li} className="block">
                {line.map(({ w, grad }) => {
                  const i = wordIndex++;
                  return (
                    <span
                      key={i}
                      className={`inline-block mr-[0.26em] ${
                        grad ? "grad-text animate-gradShift" : "text-ink"
                      }`}
                      style={{
                        opacity: shown ? 1 : 0,
                        transform: shown ? "none" : "translateY(26px)",
                        filter: shown ? "blur(0)" : "blur(6px)",
                        transition: T(650, 140 + i * 70),
                      }}
                    >
                      {w}
                    </span>
                  );
                })}
              </span>
            ))}
          </h1>

          {/* the sub-line */}
          <p
            className="mt-6 max-w-[56ch] text-dim text-[17px] sm:text-[19px] leading-relaxed"
            style={rise(820)}
          >
            Students answer on any device. Eight diagnostic agents read every line of{" "}
            <span className="text-ink">written reasoning</span>, name the exact
            misconception — live — and hand you tomorrow&apos;s reteach plan.
          </p>

          {/* CTAs */}
          <div
            className="mt-9 flex flex-wrap items-center justify-center gap-4"
            style={rise(980)}
          >
            <Magnetic strength={7} radius={110}>
              <Link href="/app/new" className="btn-primary group">
                Launch a scan
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  className="transition-transform duration-200 group-hover:translate-x-0.5"
                  aria-hidden="true"
                >
                  <path
                    d="M5 12h14m0 0l-6-6m6 6l-6 6"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </Link>
            </Magnetic>
            <Link href="/join" className="btn-ghost">
              Join as student
            </Link>
          </div>

          {/* the live room chip — the code types itself in, tick dot pulsing */}
          <div
            className="mt-9 flex flex-col items-center gap-2"
            style={rise(1120)}
          >
            <div className="glass hud-corners inline-flex items-center gap-3 rounded-md px-4 py-2.5">
              <span
                className="h-1.5 w-1.5 rounded-full bg-lime-400 animate-tick shadow-[0_0_8px_rgba(163,230,53,0.8)]"
                aria-hidden="true"
              />
              <span className="hud-label-sm">LIVE ROOM</span>
              <span className="mono text-[14px] font-medium tracking-[0.32em] text-ink">
                {shown && <TypeLine text={ROOM_CODE} speed={70} startDelay={260} />}
              </span>
            </div>
            <span className="mono text-[10px] tracking-[0.18em] uppercase text-faint">
              students enter this code at /join
            </span>
          </div>

          {/* the three mini-stats */}
          <div
            className="mt-10 flex flex-wrap items-start justify-center gap-x-6 sm:gap-x-0 gap-y-6"
            style={rise(1260)}
          >
            {STATS.map((s, i) => (
              <div
                key={s.label}
                className={`${
                  i > 0 ? "sm:border-l sm:border-subline sm:pl-8" : ""
                } ${i < STATS.length - 1 ? "sm:pr-8" : ""}`}
              >
                <div
                  className={`font-display font-semibold tabular text-[30px] sm:text-[34px] leading-none ${s.valueClass}`}
                >
                  <CountUp value={s.value} prefix={s.prefix} suffix={s.suffix} />
                </div>
                <div className="hud-label-sm mt-2">{s.label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* scroll hint + the telemetry marquee */}
      <div className="relative z-[2] hidden sm:flex flex-col items-center gap-1.5 pb-3" style={rise(1450, 700)}>
        <span className="hud-label">mission briefing continues</span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className="text-faint scroll-hint" aria-hidden="true">
          <path d="M12 5v14m0 0l-6-6m6 6l6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
      <Ticker />
    </header>
  );
}

/** Wrap numbers in lime spans — the ticker highlights live data, not decoration. */
function highlightNumbers(s: string) {
  const parts = s.split(/(\d[\d.,%k$]*d?)/g);
  return parts.map((p, i) =>
    /^\d/.test(p) ? (
      <span key={i} className="text-signal">
        {p}
      </span>
    ) : (
      <span key={i}>{p}</span>
    )
  );
}

/** The telemetry marquee — agent feed readouts crawling along the hero's bottom edge. */
export function Ticker() {
  const events = [
    "⟨scribe⟩ parsed '3/7' → exact rational",
    "⟨tracer⟩ s2-add-unlike posterior 0.25 → 0.14",
    "⟨pathologist⟩ signature mediant addition × Marcus R. — “add the tops and the bottoms”",
    "⟨cartographer⟩ storm M-WNB × 11 students on s5-compare",
    "⟨architect⟩ plan ready: 3 stations, 12 min",
    "⟨gardener⟩ FSRS: 14 retrieval tasks due in 2d",
    "⟨herald⟩ parent note drafted · FK 6.1 · gate PASSED",
    "⟨maestro⟩ pipeline complete in 38ms engine time",
    "⟨scribe⟩ 11/12 exact · work shown",
    "⟨tracer⟩ s4-divide posterior 0.61 → 0.78 (proficient)",
    "⟨pathologist⟩ 11 storms clustered from 28 scans",
    "⟨gardener⟩ stability 1.29 → 2.31 after re-scan",
  ];
  const row = [...events, ...events];
  return (
    <div className="relative border-t border-subline bg-void h-8 flex items-center overflow-hidden" aria-hidden="true"
      style={{
        maskImage: "linear-gradient(to right, transparent, black 8%, black 92%, transparent)",
        WebkitMaskImage: "linear-gradient(to right, transparent, black 8%, black 92%, transparent)",
      }}
    >
      <div className="marquee-track">
        {row.map((e, i) => (
          <span key={i} className="mono text-[11px] text-dim whitespace-nowrap">
            <span className={`mr-2 ${e.includes("PASSED") || e.includes("NOMINAL") ? "text-signal" : "text-accent"}`}>●</span>
            {highlightNumbers(e)}
          </span>
        ))}
      </div>
    </div>
  );
}
