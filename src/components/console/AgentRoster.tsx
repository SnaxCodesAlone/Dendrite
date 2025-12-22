"use client";

/**
 * Agent roster — the 8 diagnostic agents as living cards. Each card: an
 * inline role glyph, its accent identity, a status dot flipping
 * idle→working, a last-action line that types out on update, a
 * deterministic engine badge, an event-count bar and a 60s sparkline.
 * Working agents get an accent glow border; the panel sweeps a scan line
 * whenever the feed refreshes. Click filters the live feed to that agent.
 * Keyboard: roving tabindex (arrows / Home / End walk the roster), the
 * filtered agent starts as the tab stop, each card carries a full
 * screen-reader name with its live status.
 */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import type { Snap, SnapEvent } from "@/lib/types/console";
import { AGENTS } from "@/lib/data/taxonomy";
import HudPanel from "@/components/ui/HudPanel";
import Reveal from "@/components/ui/Reveal";
import Tilt from "@/components/ui/Tilt";
import TypeLine from "@/components/ui/TypeLine";

const BUCKETS = 12; // 12 × 5s = the 60s activity window
const WINDOW_MS = 60_000;
const BUSY_MS = 6_000;
const AMBER = "#F59E0B";

/** truncate to ~38 chars — CSS truncate still guards the true pixel width */
const trunc = (s: string, n = 38) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** per-agent accent identity — the card's glyph, dot, bar and glow color */
const ACCENT: Record<string, { hex: string; rgb: string }> = {
  scribe: { hex: "#22D3EE", rgb: "34, 211, 238" },
  tracer: { hex: "#8B5CF6", rgb: "139, 92, 246" },
  pathologist: { hex: "#F43F5E", rgb: "244, 63, 94" },
  cartographer: { hex: "#22D3EE", rgb: "34, 211, 238" },
  architect: { hex: "#F59E0B", rgb: "245, 158, 11" },
  gardener: { hex: "#A3E635", rgb: "163, 230, 53" },
  herald: { hex: "#8B5CF6", rgb: "139, 92, 246" },
  maestro: { hex: "#F59E0B", rgb: "245, 158, 11" },
};
const accentOf = (id: string) => ACCENT[id] ?? { hex: "#22D3EE", rgb: "34, 211, 238" };

interface AgentStat {
  last: string;
  lastTs: number;
  count: number;
  buckets: number[];
}

const emptyStat = (): AgentStat => ({
  last: "",
  lastTs: 0,
  count: 0,
  buckets: new Array(BUCKETS).fill(0),
});

/** role glyph — one hand-drawn inline SVG per specialist (currentColor) */
function Glyph({ id, className = "" }: { id: string; className?: string }) {
  const common = {
    viewBox: "0 0 24 24",
    width: 14,
    height: 14,
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.6,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className,
    "aria-hidden": true,
  };
  switch (id) {
    case "scribe": // pencil — parses every answer
      return (
        <svg {...common}>
          <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
        </svg>
      );
    case "tracer": // mastery trend — posteriors climb
      return (
        <svg {...common}>
          <path d="M2 17l6.5-7 3.5 3.5L22 6" />
          <path d="M16 6h6v6" />
        </svg>
      );
    case "pathologist": // magnifier — finds the named pattern
      return (
        <svg {...common}>
          <circle cx="10.5" cy="10.5" r="6.5" />
          <path d="M15.3 15.3 21 21" />
        </svg>
      );
    case "cartographer": // crosshair — plots the knowledge map
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="6.5" />
          <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" />
          <circle cx="12" cy="12" r="1.1" fill="currentColor" stroke="none" />
        </svg>
      );
    case "architect": // half-inked square — drafts the station plan
      return (
        <svg {...common}>
          <rect x="4" y="4" width="16" height="16" rx="1.5" />
          <path d="M4 4h8v16H4z" fill="currentColor" stroke="none" opacity="0.4" />
        </svg>
      );
    case "gardener": // cycle — schedules the re-checks
      return (
        <svg {...common}>
          <path d="M20.5 12a8.5 8.5 0 1 1-2.5-6" />
          <path d="M20.5 3.5v5h-5" />
        </svg>
      );
    case "herald": // broadcast — sends the parent updates
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" />
          <path d="M8.8 8.8a4.5 4.5 0 0 0 0 6.4M15.2 8.8a4.5 4.5 0 0 1 0 6.4" />
          <path d="M6.2 6.2a8.2 8.2 0 0 0 0 11.6M17.8 6.2a8.2 8.2 0 0 1 0 11.6" />
        </svg>
      );
    case "maestro": // network — routes every event
      return (
        <svg {...common}>
          <circle cx="12" cy="5" r="2" />
          <circle cx="5" cy="19" r="2" />
          <circle cx="19" cy="19" r="2" />
          <path d="M11 7l-5 10M13 7l5 10M7 19h10" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="7" />
        </svg>
      );
  }
}

/** 20px inline sparkline — that agent's events over the last 60s */
function Spark({ data, hex, rgb }: { data: number[]; hex: string; rgb: string }) {
  const W = 20;
  const H = 12;
  const P = 1.5;
  const max = Math.max(...data, 1);
  const pts = data
    .map((v, i) => {
      const x = P + (i / (data.length - 1)) * (W - 2 * P);
      const y = H - P - (v / max) * (H - 2 * P);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  const hot = data.some((v) => v > 0);
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="shrink-0" aria-hidden="true">
      <polyline
        points={pts}
        fill="none"
        stroke={hot ? hex : "rgba(138, 148, 184, 0.45)"}
        strokeWidth="1"
        strokeLinejoin="round"
        strokeLinecap="round"
        opacity={hot ? 0.95 : 0.7}
        style={hot ? { filter: `drop-shadow(0 0 3px rgba(${rgb}, 0.6))` } : undefined}
      />
    </svg>
  );
}

export default function AgentRoster({
  snap,
  onFilterAgent,
  feedFilter,
}: {
  snap: Snap | null;
  onFilterAgent: (agent: string | null) => void;
  feedFilter: string | null;
}) {
  // heartbeat: busy state and the 60s window decay even when the stream is quiet
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 2000);
    return () => clearInterval(t);
  }, []);

  // refresh pulse — replay the scan sweep whenever the feed lands new events
  const events = snap?.events ?? null;
  const [sweep, setSweep] = useState(0);
  const lastEvents = useRef<SnapEvent[] | null>(null);
  useEffect(() => {
    if (events && lastEvents.current !== events) {
      lastEvents.current = events;
      setSweep((s) => s + 1);
    }
  }, [events]);

  // roving tabindex — the filtered agent (else the first card) holds the tab
  // stop; arrows move focus through the roster without leaving it
  const cardRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const roverIdx = feedFilter
    ? Math.max(0, AGENTS.findIndex((a) => a.id === feedFilter))
    : 0;
  const onCardKeyDown = (e: ReactKeyboardEvent, idx: number) => {
    let next = -1;
    if (e.key === "ArrowDown") next = Math.min(idx + 1, AGENTS.length - 1);
    else if (e.key === "ArrowUp") next = Math.max(idx - 1, 0);
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = AGENTS.length - 1;
    if (next < 0) return;
    e.preventDefault();
    cardRefs.current[next]?.focus();
  };

  // one pass over the event log: last action, total count, 60s buckets, busiest
  const { byAgent, busiest } = useMemo(() => {
    const m = new Map<string, AgentStat>(AGENTS.map((a) => [a.id, emptyStat()] as [string, AgentStat]));
    if (!events) return { byAgent: m, busiest: 0 };
    const span = WINDOW_MS / BUCKETS;
    let busiest = 0;
    for (const e of events) {
      const s = m.get(e.agent);
      if (!s) continue;
      s.last = e.message;
      s.lastTs = e.ts;
      s.count += 1;
      if (s.count > busiest) busiest = s.count;
      const age = now - e.ts;
      if (age >= 0 && age < WINDOW_MS) {
        const idx = BUCKETS - 1 - Math.min(BUCKETS - 1, Math.floor(age / span));
        s.buckets[idx] += 1;
      }
    }
    return { byAgent: m, busiest };
  }, [events, now]);

  return (
    <HudPanel dense accent="cyan" label="agent roster" className="rounded-lg">
      {/* the refresh sweep — keyed so every feed update replays it */}
      <span
        key={sweep}
        aria-hidden="true"
        className="scan-sweep pointer-events-none absolute inset-0 rounded-lg"
      />

      {/* header-right: core-only state chip + the active feed filter */}
      <div className="absolute right-4 top-[13px] z-10 flex items-center gap-1.5">
        {snap?.ablated && (
          <span
            className="mono inline-flex items-center gap-1 rounded-sm border px-1.5 py-[3px] text-[10px] uppercase tracking-[0.14em]"
            style={{ borderColor: "rgba(245, 158, 11, 0.35)", background: "rgba(245, 158, 11, 0.08)", color: "#FCD34D" }}
            title="Core-only mode — the class-level storm layer is suppressed."
          >
            <span className="status-dot" style={{ width: 4, height: 4, color: AMBER }} />
            core-only
          </span>
        )}
        {feedFilter && (
          <button
            onClick={() => onFilterAgent(null)}
            title={`Clear feed filter — ${feedFilter}`}
            aria-label="Clear feed filter"
            className="relative mono text-[10px] px-2 py-1.5 rounded text-signal hover:text-ink motion-safe:transition-colors motion-safe:duration-200 after:absolute after:content-[''] after:-inset-2"
          >
            ✕ filter
          </button>
        )}
      </div>

      <Reveal staggerMs={70} className="space-y-1.5 pt-1">
        {AGENTS.map((a, i) => {
          const st = byAgent.get(a.id) ?? emptyStat();
          const acc = accentOf(a.id);
          const busy = st.lastTs > 0 && now - st.lastTs < BUSY_MS;
          const selected = feedFilter === a.id;
          const pct = busiest > 0 ? st.count / busiest : 0;
          // glow border + accent for the working card; selected keeps its tint
          const glow = selected
            ? {
                borderColor: `rgba(${acc.rgb}, 0.55)`,
                background: `rgba(${acc.rgb}, 0.08)`,
                boxShadow: `0 0 14px rgba(${acc.rgb}, 0.15)`,
              }
            : busy
            ? {
                borderColor: `rgba(${acc.rgb}, 0.45)`,
                boxShadow: `0 0 16px rgba(${acc.rgb}, 0.2), inset 0 0 20px rgba(${acc.rgb}, 0.05)`,
              }
            : undefined;
          return (
            <Tilt key={a.id} max={4} scale={1.02} glare={false} className="rounded-md">
              <button
                ref={(el) => {
                  cardRefs.current[i] = el;
                }}
                onClick={() => onFilterAgent(selected ? null : a.id)}
                onKeyDown={(e) => onCardKeyDown(e, i)}
                tabIndex={i === roverIdx ? 0 : -1}
                aria-pressed={selected}
                aria-label={`${a.name} — ${
                  st.last ? `last action: ${trunc(st.last, 64)}` : a.role
                }. ${busy ? "working" : "standby"}. Filter the feed to this agent.`}
                title={st.last ? `${a.name} — ${st.last}` : a.role}
                className={`w-full text-left relative flex items-start gap-2.5 pl-3 pr-2.5 py-2 rounded-md border motion-safe:transition-colors motion-safe:duration-200 ${
                  selected || busy ? "" : "border-transparent hover:border-strongline hover:bg-inset"
                }`}
                style={glow}
              >
                {/* left accent rail — lit only while the agent is working */}
                {busy && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-full"
                    style={{ background: acc.hex, boxShadow: `0 0 6px rgba(${acc.rgb}, 0.8)` }}
                  />
                )}
                <span
                  className="shrink-0 mt-[1px]"
                  style={{ color: acc.hex, opacity: busy || selected ? 1 : 0.75 }}
                >
                  <Glyph id={a.id} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="mono text-[11px] font-medium text-ink leading-tight truncate">{a.name}</p>
                    {busy ? (
                      <span
                        className="status-dot shrink-0"
                        style={{ width: 5, height: 5, color: acc.hex }}
                        aria-hidden="true"
                      />
                    ) : (
                      <span className="h-[5px] w-[5px] rounded-full bg-faint/40 shrink-0" aria-hidden="true" />
                    )}
                    <span
                      className="mono text-[10px] px-1 rounded-sm border border-lime-400/30 bg-lime-400/10 text-lime-300 shrink-0 ml-auto"
                      title="deterministic pattern engine — verified code path"
                    >
                      det
                    </span>
                  </div>
                  <div className="mt-0.5 min-w-0">
                    {st.last ? (
                      <TypeLine
                        key={st.last}
                        text={trunc(st.last)}
                        speed={16}
                        caret={busy}
                        className={`mono block truncate text-[10px] leading-tight ${
                          busy ? "text-dim" : "text-faint"
                        }`}
                      />
                    ) : (
                      <p className="mono text-[10px] text-faint leading-tight truncate">
                        standby · core online
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    <div
                      className="flex-1 h-[3px] rounded-sm bg-inset overflow-hidden"
                      aria-hidden="true"
                    >
                      <div
                        className="h-full origin-left motion-safe:transition-transform motion-safe:duration-500"
                        style={{
                          transform: `scaleX(${pct})`,
                          background: busy ? acc.hex : `rgba(${acc.rgb}, 0.45)`,
                          transitionTimingFunction: "cubic-bezier(.16,1,.3,1)",
                        }}
                      />
                    </div>
                    <span
                      className="mono text-[10px] text-faint tabular shrink-0"
                      title={`${st.count} events total`}
                    >
                      {st.count}
                    </span>
                    <Spark data={st.buckets} hex={acc.hex} rgb={acc.rgb} />
                  </div>
                </div>
              </button>
            </Tilt>
          );
        })}
      </Reveal>
    </HudPanel>
  );
}
