"use client";

/**
 * Live telemetry — the scan's vital signs, every number alive. Mastery
 * bands render as glowing ProgressRings, the class distribution is a mini
 * bar spectrum that rises in staggered on every update, counters run as
 * Tickers whose ink flashes lime/amber on deltas, and the panel sweeps a
 * scan line + grid-paper backdrop whenever a fresh snapshot lands. In
 * CORE-ONLY mode the engine line is replaced by an amber suppression badge.
 * A11y: the spectrum carries an sr-only plain-words summary; every skill
 * ring exposes its % as text; micro-labels never drop below 10px.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { Snap, SnapEvent, SnapMetrics, SnapStudent } from "@/lib/types/console";
import HudPanel from "@/components/ui/HudPanel";
import ProgressRing, { type RingAccent } from "@/components/ui/ProgressRing";
import Reveal from "@/components/ui/Reveal";
import Ticker from "@/components/ui/Ticker";

const TARGET = 0.8; // mastery target — the notch every band reads against

const INK = "#EDF1FD";
const LIME = "#A3E635";
const AMBER = "#F59E0B";
const ROSE_INK = "#FDA4AF";

/** mastery band → ring accent (null = no scored answers yet, stays cyan) */
const bandAccent = (v: number | null): RingAccent =>
  v == null ? "cyan" : v >= 0.7 ? "lime" : v >= 0.4 ? "amber" : "rose";

/**
 * One metric cell: a Ticker counter whose ink is fed by a CSS var
 * (--m-ink) that flips to lime on a rise / amber on a dip, so the color
 * transition itself carries the flash. Every cell keeps its tooltip.
 */
function Metric({
  k,
  value,
  suffix = "",
  ink = INK,
  tip,
}: {
  k: string;
  value: number;
  suffix?: string;
  ink?: string;
  tip: string;
}) {
  const [flash, setFlash] = useState(0); // 1 = rising, -1 = dipping
  const prev = useRef(value);
  useEffect(() => {
    if (prev.current === value) return;
    const rising = value > prev.current;
    prev.current = value;
    setFlash(rising ? 1 : -1);
    const t = setTimeout(() => setFlash(0), 950);
    return () => clearTimeout(t);
  }, [value]);
  const mInk = flash === 1 ? LIME : flash === -1 ? AMBER : ink;
  return (
    <div className="px-1 py-0.5" title={tip} style={{ "--m-ink": mInk } as CSSProperties}>
      <p
        className="mono text-[17px] font-semibold leading-none tabular transition-colors duration-700 ease-out"
        style={{ color: "var(--m-ink)" }}
      >
        <Ticker value={value} suffix={suffix} duration={800} />
      </p>
      <p className="hud-label-sm !normal-case mt-1 truncate">{k}</p>
    </div>
  );
}

/** One plain-words sentence of what the class looks like right now. */
function classRead(m: SnapMetrics): string {
  const n = (x: number, one: string, many = `${one}s`) =>
    `${x} ${x === 1 ? one : many}`;
  return [
    `${n(m.students, "student")} scanned`,
    m.storms > 0
      ? `${n(m.storms, "shared misconception")} found`
      : "no shared misconceptions yet",
    m.plans > 0
      ? `plans ready for ${n(m.plans, "group")}`
      : "no reteach plans yet",
    `${m.detRatio}% of events computed deterministically`,
  ].join(" · ");
}

/* distribution spectrum — five average-mastery bands, rose → lime */
const BAND_RGB = [
  "244, 63, 94",
  "244, 63, 94",
  "245, 158, 11",
  "163, 230, 53",
  "163, 230, 53",
];

/**
 * Class distribution — students bucketed by their average mastery into
 * five bands. Bars rise from the baseline with a stagger on every update
 * (double rAF re-arm, GPU-only scaleY) and sit under a 0–100 micro axis.
 */
function Spectrum({ students }: { students: SnapStudent[] }) {
  const counts = useMemo(() => {
    const c = [0, 0, 0, 0, 0];
    for (const s of students) {
      const v = Object.values(s.mastery);
      if (!v.length) continue;
      const avg = v.reduce((a, b) => a + b, 0) / v.length;
      c[Math.min(4, Math.floor(avg * 5))]++;
    }
    return c;
  }, [students]);
  const sig = counts.join("-");
  const max = Math.max(1, ...counts);

  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setArmed(true);
      return;
    }
    setArmed(false);
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setArmed(true));
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [sig]);

  return (
    <div title="How many students sit in each average-mastery band, 0–20% through 80–100%.">
      <div className="flex items-center justify-between mb-1.5">
        <p className="hud-label-sm">class distribution</p>
        <p className="mono text-[10px] text-faint tabular">{students.length} scanned</p>
      </div>
      <div className="flex items-end gap-1 h-9 border-b border-strongline/60 pb-px"
        aria-hidden="true"
      >
        {counts.map((n, i) => (
          <span
            key={i}
            className="flex-1 h-full origin-bottom rounded-[2px] motion-safe:transition-transform"
            style={{
              transform: `scaleY(${armed ? n / max : 0})`,
              transitionDuration: "650ms",
              transitionTimingFunction: "cubic-bezier(.16,1,.3,1)",
              transitionDelay: `${i * 70}ms`,
              background: `linear-gradient(to top, rgba(${BAND_RGB[i]}, .3), rgba(${BAND_RGB[i]}, .9))`,
              opacity: n > 0 ? 1 : 0.15,
              boxShadow: n > 0 ? `0 0 8px rgba(${BAND_RGB[i]}, .25)` : "none",
            }}
          />
        ))}
      </div>
      <div className="flex justify-between mt-1" aria-hidden="true">
        <p className="mono text-[10px] text-faint">0%</p>
        <p className="mono text-[10px] text-faint uppercase tracking-[0.14em]">avg mastery</p>
        <p className="mono text-[10px] text-faint">100%</p>
      </div>
      {/* the bars are decoration — the numbers live here for screen readers */}
      <p className="sr-only">
        {students.length} students scanned. Low mastery (below 40%): {counts[0] + counts[1]}. 
        Middle (40–70%): {counts[2]}. High (above 70%): {counts[3] + counts[4]}.
      </p>
    </div>
  );
}

/**
 * Throughput sparkline — engine events per 10s bucket over the last 2
 * minutes, windowed against the newest event (replay-safe: anchored to
 * the scan's own clock, not the wall clock).
 */
const BUCKETS = 12; // 12 × 10s = 2 min
const WINDOW_MS = 120_000;
const STEP_MS = 10_000;

function Throughput({ events }: { events: SnapEvent[] }) {
  const counts = useMemo(() => {
    const c = new Array<number>(BUCKETS).fill(0);
    let maxTs = 0;
    for (const e of events) if (e.ts > maxTs) maxTs = e.ts;
    if (!maxTs) return c;
    const start = maxTs - WINDOW_MS;
    for (const e of events) {
      if (e.ts < start) continue;
      c[Math.min(BUCKETS - 1, Math.floor((e.ts - start) / STEP_MS))]++;
    }
    return c;
  }, [events]);

  const W = 240;
  const H = 28;
  const PAD = 2;
  const max = Math.max(1, ...counts);
  const pts = counts.map((v, i) => {
    const x = PAD + (i * (W - PAD * 2)) / (BUCKETS - 1);
    const y = H - PAD - (v / max) * (H - PAD * 2 - 2);
    return [x, y] as const;
  });
  const line = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const area =
    `M${pts[0][0].toFixed(1)},${H - 1} ` +
    pts.map(([x, y]) => `L${x.toFixed(1)},${y.toFixed(1)}`).join(" ") +
    ` L${pts[BUCKETS - 1][0].toFixed(1)},${H - 1} Z`;
  const [lx, ly] = pts[BUCKETS - 1];

  return (
    <div
      title="How busy the engine has been: events per 10 seconds over the
last 2 minutes. A tall spike means many students were scored at once."
    >
      <div className="flex items-center justify-between mb-1">
        <p className="hud-label-sm">event throughput · 2 min</p>
        <p className="mono text-[10px] text-faint tabular">{counts[BUCKETS - 1]}/10s</p>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-7 block"
        preserveAspectRatio="none"
        role="img"
        aria-label="Engine events per 10 seconds over the last 2 minutes"
      >
        <path d={area} fill="#22D3EE" fillOpacity="0.07" />
        <polyline
          points={line}
          fill="none"
          stroke="#22D3EE"
          strokeWidth="1.5"
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
        <circle
          cx={lx}
          cy={ly}
          r="2"
          fill="#22D3EE"
          style={{ filter: "drop-shadow(0 0 4px rgba(34, 211, 238, 0.8))" }}
        />
      </svg>
    </div>
  );
}

export default function MetricsPanel({ snap }: { snap: Snap | null }) {
  const m = snap?.metrics ?? null;
  const read = m ? classRead(m) : "";

  // refresh pulse — replay the scan sweep whenever a fresh snapshot lands
  const [sweep, setSweep] = useState(0);
  const lastMetrics = useRef<SnapMetrics | null>(null);
  useEffect(() => {
    if (m && lastMetrics.current !== m) {
      lastMetrics.current = m;
      setSweep((s) => s + 1);
    }
  }, [m]);

  if (!snap || !m) return null;
  const skillOf = (id: string) => snap.kit.skills.find((s) => s.id === id);

  return (
    <HudPanel dense accent="cyan" label="live telemetry" className="rounded-lg">
      {/* grid-paper backdrop + the refresh sweep (keyed so each snapshot replays it) */}
      <span
        aria-hidden="true"
        className="grid-bg pointer-events-none absolute inset-0 rounded-lg opacity-70"
      />
      <span
        key={sweep}
        aria-hidden="true"
        className="scan-sweep pointer-events-none absolute inset-0 rounded-lg"
      />

      <Reveal staggerMs={60} className="space-y-3">
        {/* the deterministic-ratio chip — the engine's status strip, always pulsing */}
        <div
          className="flex items-center justify-between rounded-md border px-2 py-1.5 animate-pulseGlow"
          style={{ borderColor: "rgba(163, 230, 53, 0.25)", background: "rgba(163, 230, 53, 0.06)" }}
          title="Every event is scored by the deterministic pattern engine — verified code, same result on every run."
        >
          <span className="flex items-center gap-1.5">
            <span className="status-dot" style={{ width: 5, height: 5, color: LIME }} />
            <span className="mono text-[10px] uppercase tracking-[0.16em] text-lime-300">
              deterministic {Math.round(m.detRatio)}%
            </span>
          </span>
          <span className="mono text-[10px] uppercase tracking-[0.12em] text-faint tabular">
            avg {m.avgPipelineMs}ms
          </span>
        </div>

        <div className="grid grid-cols-2 gap-x-2 gap-y-1.5">
          <Metric
            k="students"
            value={m.students}
            tip="Students who have handed in answers so far — live joins plus the class being replayed."
          />
          <Metric
            k="items scored"
            value={m.itemsScored}
            tip="Individual answers the engine has scored so far."
          />
          <Metric
            k="accuracy"
            value={m.accuracy * 100}
            suffix="%"
            tip="Right answers divided by all scored answers, across the whole class so far."
          />
          <Metric
            k="storms"
            value={m.storms}
            ink={ROSE_INK}
            tip="Shared mistakes: two or more students hit the same misconception on the same skill. Each one becomes a storm card."
          />
          <Metric
            k="plans"
            value={m.plans}
            tip="Small-group reteach plans the Architect agent has drafted — each is ready to run as three stations."
          />
          <Metric
            k="reviews"
            value={m.reviewsScheduled}
            tip="Follow-up memory checks the Gardener agent scheduled, so today's fixes actually stick."
          />
        </div>

        {/* the plain-words read — no jargon, one line */}
        <p className="mono text-[10px] text-dim leading-relaxed truncate" title={read}>
          {read}
        </p>

        <div>
          <p className="hud-label-sm mb-2">skill mastery · target 80%</p>
          <div className="flex flex-wrap gap-x-1 gap-y-2">
            {Object.entries(m.skillMastery).map(([skill, sm]) => (
              <div
                key={skill}
                className="flex flex-col items-center gap-1"
                title={`${
                  skillOf(skill)?.name ?? skill
                }: ${sm === null ? "no scored answers yet" : `${Math.round(sm * 100)}% class mastery — target ${TARGET * 100}%`}`}
              >
                <ProgressRing
                  value={sm === null ? 0 : sm * 100}
                  size={56}
                  stroke={4.5}
                  accent={bandAccent(sm)}
                  duration={900}
                  label={
                    sm === null ? (
                      <span className="text-[13px] text-faint">—</span>
                    ) : undefined
                  }
                />
                <p className="mono text-[10px] uppercase tracking-[0.12em] text-faint">
                  {skillOf(skill)?.short ?? skill}
                </p>
                <span className="sr-only">
                  {sm === null ? "no scored answers yet" : `${Math.round(sm * 100)} percent class mastery`}
                </span>
              </div>
            ))}
          </div>
        </div>

        <Spectrum students={snap.students} />

        <Throughput events={snap.events} />

        {/* CORE-ONLY MODE: the engine-mix line becomes a suppression badge */}
        {snap.ablated && (
          <div
            className="flex items-center gap-2 rounded-md border px-2 py-1.5"
            style={{ borderColor: "rgba(245, 158, 11, 0.35)", background: "rgba(245, 158, 11, 0.08)" }}
          >
            <span className="status-dot shrink-0" style={{ width: 6, height: 6, color: AMBER }} />
            <p className="mono text-[10px] uppercase tracking-[0.16em] text-amber-300 leading-relaxed">
              core-only engaged · storm layer suppressed
            </p>
          </div>
        )}
        <p className="mono text-[10px] text-faint leading-relaxed tabular">
          {m.detEvents.toLocaleString("en-US")} det events
        </p>
      </Reveal>
    </HudPanel>
  );
}
