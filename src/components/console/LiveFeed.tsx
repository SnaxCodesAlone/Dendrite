"use client";

/**
 * The live feed — a real ops terminal. Every agent event streams over SSE
 * into a monospace log line: seq, clock, an agent-colored badge, the engine
 * chip (sys / det), the message. New lines enter with a CSS-only
 * slide-and-glow (zero per-frame JS); older lines fade toward the top of
 * the well. Pause freezes the view and holds new events; scrolling up
 * unpins the auto-scroll and surfaces the jump-to-live pill. Consecutive
 * identical (agent + message) events collapse into one row with a ×N badge
 * — render layer only, snap.events is never mutated.
 * A11y: an sr-only aria-live="polite" region summarizes each burst (count +
 * latest agent) instead of reading every line; the filter chips run a roving
 * tabindex (← → / Home / End) and every control carries a 44px hit area.
 */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import type { Snap, SnapEvent } from "@/lib/types/console";
import { AGENTS } from "@/lib/data/taxonomy";
import TypeLine from "@/components/ui/TypeLine";

const AGENT_BY_ID = new Map(AGENTS.map((a) => [a.id, a] as const));

/** one collapsed run of consecutive identical (agent + message) events */
interface FeedRow {
  event: SnapEvent; // first of the run — the stable React key
  newest: SnapEvent; // last of the run — carries the shown seq/timestamp
  count: number;
}

/** engine chip — sys = orchestrator/system, det = deterministic agent code */
const ENGINE_TONE: Record<SnapEvent["engine"], string> = {
  det: "text-signal border-signal/25 bg-signal/10",
  sys: "text-info border-info/25 bg-info/10",
};

/** agent badge color — one accent per specialist, neutral for the maestro */
const AGENT_TONE: Record<string, string> = {
  scribe: "text-cyan-300 border-cyan-400/30 bg-cyan-400/10",
  tracer: "text-violet-300 border-violet-500/30 bg-violet-500/10",
  pathologist: "text-rose-300 border-rose-500/30 bg-rose-500/10",
  cartographer: "text-cyan-400 border-cyan-500/30 bg-cyan-500/10",
  architect: "text-violet-400 border-violet-400/30 bg-violet-400/10",
  gardener: "text-lime-300 border-lime-500/30 bg-lime-500/10",
  herald: "text-amber-300 border-amber-500/30 bg-amber-500/10",
  maestro: "text-faint border-subline bg-inset",
};
const UNKNOWN_AGENT_TONE = "text-dim border-subline bg-inset";

/* terminal styling — scoped (globals.css is owned elsewhere). Entrance is
   pure CSS (slide + glow settle); the global reduced-motion kill-switch
   and the mask make old lines read as history. */
const FEED_CSS = `
.lf-rows {
  mask-image: linear-gradient(to bottom, transparent, black 16px);
  -webkit-mask-image: linear-gradient(to bottom, transparent, black 16px);
}
.lf-row {
  /* fill "backwards" (not both): once the entrance ends the row must fall
     back to class styles, or the glow's final keyframe would permanently
     override hover tints, level backgrounds and the older-row fade */
  animation: lf-in 240ms var(--ease-out) backwards, lf-glow 1100ms var(--ease-out) backwards;
}
.lf-rows > .lf-row { transition: opacity 400ms var(--ease-out); }
.lf-rows > .lf-row:not(:nth-last-child(-n + 8)) { opacity: 0.62; }
.lf-rows > .lf-row:not(:nth-last-child(-n + 18)) { opacity: 0.4; }
@keyframes lf-in {
  from { opacity: 0; transform: translateY(-7px); }
  to { opacity: 1; transform: none; }
}
@keyframes lf-glow {
  0% { background-color: rgba(34, 211, 238, 0.12); box-shadow: inset 2px 0 0 rgba(34, 211, 238, 0.65); }
  100% { background-color: transparent; box-shadow: inset 2px 0 0 transparent; }
}
.lf-tick { animation: lf-tick 260ms var(--ease-out); }
@keyframes lf-tick {
  0% { transform: scale(1.3); }
  100% { transform: scale(1); }
}
@keyframes lf-spark-pulse { 0%, 100% { opacity: .35; } 50% { opacity: 1; } }
@media (prefers-reduced-motion: no-preference) {
  .lf-spark-dot { animation: lf-spark-pulse 1.6s ease-in-out infinite; }
}
`;

const fmtClock = (ts: number) => {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
};

/** first whole-word occurrence of a known student name (longest candidate first) */
function findNameIdx(m: string, n: string): number {
  let i = m.indexOf(n);
  while (i !== -1) {
    const before = i > 0 ? m[i - 1] : "";
    const after = i + n.length < m.length ? m[i + n.length] : "";
    if (!/[\w]/.test(before) && !/[\w]/.test(after)) return i;
    i = m.indexOf(n, i + 1);
  }
  return -1;
}

/** the message, with a known student name rendered as a subtle inspect chip */
function RowMessage({
  message,
  names,
  onInspect,
}: {
  message: string;
  names: string[];
  onInspect?: (name: string) => void;
}) {
  if (onInspect) {
    for (const n of names) {
      const i = findNameIdx(message, n);
      if (i !== -1) {
        return (
          <>
            {message.slice(0, i)}
            <button
              type="button"
              onClick={() => onInspect(n)}
              aria-label={`inspect ${n}`}
              className="relative mono px-1 mx-0.5 rounded-sm border border-subline bg-inset text-dim hover:text-ink hover:border-accent/50 hover:bg-accent/10 motion-safe:transition-colors motion-safe:duration-200 after:absolute after:content-[''] after:-inset-y-2 after:-inset-x-1"
            >
              {n}
            </button>
            {message.slice(i + n.length)}
          </>
        );
      }
    }
  }
  return <>{message}</>;
}

/** event density, last 60s — same polyline approach as the roster sparkline */
function DensitySpark({ data }: { data: number[] }) {
  const W = 46;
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
  const lastY = (H - P - (data[data.length - 1] / max) * (H - 2 * P)).toFixed(1);
  return (
    <svg
      width={W}
      height={H}
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label="event density, last 60 seconds"
      className="shrink-0"
    >
      <polyline
        points={pts}
        fill="none"
        stroke={hot ? "var(--signal)" : "var(--border-strong)"}
        strokeWidth="1"
        strokeLinejoin="round"
        strokeLinecap="round"
        opacity={hot ? 0.85 : 0.6}
      />
      {hot && <circle cx={(W - P).toFixed(1)} cy={lastY} r="1.2" fill="var(--signal)" className="lf-spark-dot" />}
    </svg>
  );
}

export default function LiveFeed({
  snap,
  filter,
  onClearFilter,
  onInspectStudent,
}: {
  snap: Snap | null;
  filter: string | null;
  onClearFilter: () => void;
  onInspectStudent?: (name: string) => void;
}) {
  const feedRef = useRef<HTMLDivElement>(null);
  const pinnedRef = useRef(true);
  const [paused, setPaused] = useState(false);
  const [pauseSeq, setPauseSeq] = useState<number | null>(null); // freeze point while paused
  const [levelFilter, setLevelFilter] = useState<"all" | "warn">("all");
  const [atBottom, setAtBottom] = useState(true);

  // roving tabindex across the filter chips — ← → / Home / End walk the row
  const chipRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const onChipKeyDown = (e: ReactKeyboardEvent, idx: number, total: number) => {
    let next = -1;
    if (e.key === "ArrowRight") next = Math.min(idx + 1, total - 1);
    else if (e.key === "ArrowLeft") next = Math.max(idx - 1, 0);
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = total - 1;
    if (next < 0) return;
    e.preventDefault();
    chipRefs.current[next]?.focus();
  };
  const CHIP_HIT =
    "relative after:absolute after:content-[''] after:-inset-y-2.5 after:inset-x-0";

  const events = snap?.events ?? [];
  const latestSeq = events[events.length - 1]?.seq ?? 0;

  // the polite live region: one summary sentence per burst, never a raw dump.
  // Skipped while paused (those events are held, not announced).
  const [liveSummary, setLiveSummary] = useState("");
  const announcedCount = useRef(0);
  useEffect(() => {
    const n = events.length - announcedCount.current;
    announcedCount.current = events.length;
    if (n <= 0 || paused) return;
    const latest = events[events.length - 1];
    const who = AGENT_BY_ID.get(latest.agent)?.name.toLowerCase() ?? latest.agent;
    const what = latest.message.length > 72 ? `${latest.message.slice(0, 71)}…` : latest.message;
    setLiveSummary(
      n === 1 ? `New event from ${who}: ${what}` : `${n} new events — latest from ${who}: ${what}`
    );
  }, [events, paused]);

  // heartbeat: 60s density buckets decay even when the stream is quiet
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 2000);
    return () => clearInterval(t);
  }, []);

  // auto-scroll pinning — only follow the feed while the teacher rides the edge
  useEffect(() => {
    const el = feedRef.current;
    if (!el) return;
    const onScroll = () => {
      const pin = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
      pinnedRef.current = pin;
      setAtBottom((p) => (p === pin ? p : pin)); // state only flips on change
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => {
    const el = feedRef.current;
    if (el && pinnedRef.current && !paused) el.scrollTop = el.scrollHeight;
  }, [snap?.events.length, paused]);

  // what the teacher sees: frozen at the pause point while paused, else live
  const shown = useMemo(() => {
    let evs = events;
    if (paused && pauseSeq !== null) evs = evs.filter((e) => e.seq <= pauseSeq);
    if (filter) evs = evs.filter((e) => e.agent === filter);
    if (levelFilter === "warn") evs = evs.filter((e) => e.level === "warn" || e.level === "error");
    return evs;
  }, [events, filter, levelFilter, paused, pauseSeq]);

  // collapse consecutive identical (agent + message) events into one row;
  // the run keeps the newest seq/timestamp — render layer only
  const rows = useMemo(() => {
    const out: FeedRow[] = [];
    for (const e of shown) {
      const prev = out[out.length - 1];
      if (prev && prev.event.agent === e.agent && prev.event.message === e.message) {
        prev.count += 1;
        prev.newest = e;
      } else {
        out.push({ event: e, newest: e, count: 1 });
      }
    }
    return out;
  }, [shown]);

  // events that arrived while paused — the jump-to-live pill flushes them
  const held = paused ? events.filter((e) => e.seq > (pauseSeq ?? Infinity)).length : 0;

  // known student names, longest first so "Ana Garcia" wins over "Ana"
  const studentNames = useMemo(
    () => [...(snap?.students ?? [])].map((s) => s.name).sort((a, b) => b.length - a.length),
    [snap?.students]
  );

  // 12 × 5s buckets over the last 60s — the footer density sparkline
  const density = useMemo(() => {
    const N = 12;
    const b = new Array<number>(N).fill(0);
    for (const e of events) {
      const age = now - e.ts;
      if (age < 0 || age >= 60_000) continue;
      b[N - 1 - Math.min(N - 1, Math.floor(age / 5000))] += 1;
    }
    return b;
  }, [events, now]);

  const togglePause = () => {
    if (paused) {
      setPauseSeq(null);
      setPaused(false);
    } else {
      setPauseSeq(latestSeq);
      setPaused(true);
    }
  };

  const jumpToLive = () => {
    pinnedRef.current = true; // explicit "take me to the edge" — force the pin
    setAtBottom(true);
    setPauseSeq(null);
    setPaused(false);
    const el = feedRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  };

  const filterAgentName = filter ? AGENT_BY_ID.get(filter)?.name.toLowerCase() ?? filter : null;

  // the pill: held events while paused, or the teacher scrolled off the edge
  const pill = paused
    ? held > 0 || !atBottom
      ? held > 0
        ? `paused — +${held} held · jump to live`
        : "paused — jump to live"
      : null
    : !atBottom
    ? "behind the live edge — jump to live"
    : null;

  return (
    <div className="glass hud-corners rounded-xl flex flex-col h-[min(72vh,560px)] lg:h-[calc(100vh-100px)] overflow-hidden">
      {/* raw innerHTML, not text children: React escapes `"` in text nodes
          (→ &quot;) but <style> is a raw-text element — the escaped server
          text never matches on hydration and the whole root re-renders */}
      <style dangerouslySetInnerHTML={{ __html: FEED_CSS }} />
      {/* the screen-reader pulse — a per-burst summary, not every line */}
      <p className="sr-only" aria-live="polite">
        {liveSummary}
      </p>
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-subline">
        <h2 className="hud-label flex items-center gap-2">
          <span className="status-dot text-signal" style={{ width: 7, height: 7 }} aria-hidden="true" />
          agent activity
        </h2>
        <span className="flex items-center gap-2">
          {snap?.ablated && (
            <span className="mono text-[10px] tracking-[0.14em] leading-none px-1.5 py-1 rounded-full border border-warn/40 bg-warn/10 text-warn">
              CORE-ONLY
            </span>
          )}
          <span className="mono text-[10px] text-signal flex items-center gap-1.5">
            <span className="live-dot" aria-hidden="true" /> sse
            <span className="sr-only">— live stream connected</span>
          </span>
        </span>
      </div>
      <div
        className="flex items-center gap-1.5 px-3 py-2 border-b border-subline flex-wrap"
        role="group"
        aria-label="Feed controls — arrow keys move between chips"
      >
        <button
          ref={(el) => {
            chipRefs.current[0] = el;
          }}
          onKeyDown={(e) => onChipKeyDown(e, 0, filterAgentName ? 3 : 2)}
          tabIndex={0}
          onClick={togglePause}
          aria-pressed={paused}
          aria-label={paused ? "Resume the live feed" : "Pause the live feed"}
          className={`chip mono text-[10px] px-2.5 py-1 rounded-full border motion-safe:transition-colors motion-safe:duration-200 ${CHIP_HIT} ${
            paused
              ? "bg-warn/10 text-warn border-warn/40"
              : "text-faint border-subline hover:text-ink hover:border-strongline"
          }`}
        >
          {paused ? "▸ resume" : "❚❚ pause"}
        </button>
        <button
          ref={(el) => {
            chipRefs.current[1] = el;
          }}
          onKeyDown={(e) => onChipKeyDown(e, 1, filterAgentName ? 3 : 2)}
          tabIndex={-1}
          onClick={() => setLevelFilter(levelFilter === "all" ? "warn" : "all")}
          aria-pressed={levelFilter === "warn"}
          aria-label="Show warnings only"
          className={`chip mono text-[10px] px-2.5 py-1 rounded-full border motion-safe:transition-colors motion-safe:duration-200 ${CHIP_HIT} ${
            levelFilter === "warn"
              ? "bg-bad/10 text-bad border-bad/40"
              : "text-faint border-subline hover:text-ink hover:border-strongline"
          }`}
        >
          ▲ warn only
        </button>
        {filterAgentName && (
          <button
            ref={(el) => {
              chipRefs.current[2] = el;
            }}
            onKeyDown={(e) => onChipKeyDown(e, 2, 3)}
            tabIndex={-1}
            onClick={onClearFilter}
            title="clear agent filter"
            aria-label={`Clear agent filter — ${filterAgentName}`}
            className={`chip mono text-[10px] px-2.5 py-1 rounded-full border border-accent/40 bg-accent/10 text-accent hover:bg-accent/20 motion-safe:transition-colors motion-safe:duration-200 ${CHIP_HIT}`}
          >
            ⟨{filterAgentName}⟩ ✕
          </button>
        )}
        <span className="mono text-[10px] text-faint ml-auto tabular">
          {held > 0 ? `+${held} held · ` : ""}
          {rows.length} shown
        </span>
      </div>
      <div className="relative flex-1 min-h-0">
        <div ref={feedRef} className="lf-rows absolute inset-0 overflow-y-auto px-2.5 py-2 space-y-px">
          {rows.length === 0 && (
            <p className="mono text-[11px] text-faint p-3">
              <TypeLine text="waiting for scan events…" speed={34} />
            </p>
          )}
          {rows.map((r) => {
            const e = r.newest;
            const agent = AGENT_BY_ID.get(e.agent);
            const isSys = e.agent === "maestro" && e.engine === "sys";
            const tone =
              e.level === "warn"
                ? "bg-warn/[0.07] border-l-2 border-l-warn/70"
                : e.level === "error"
                ? "bg-bad/[0.09] border-l-2 border-l-bad/80"
                : e.level === "ok"
                ? "bg-ok/[0.06] border-l-2 border-l-ok/60"
                : isSys
                ? "bg-info/[0.04]"
                : "";
            return (
              <div
                key={r.event.seq}
                className={`lf-row flex items-start gap-1.5 px-1.5 py-1.5 rounded hover:bg-inset motion-safe:transition-colors motion-safe:duration-200 ${tone}`}
              >
                <span
                  className="mono text-[10px] leading-[1.7] text-faint tabular shrink-0 w-[38px] text-right"
                  title={`event #${e.seq}`}
                >
                  #{e.seq}
                </span>
                <span className="mono text-[10px] leading-[1.7] text-dim tabular shrink-0">
                  {fmtClock(e.ts)}
                </span>
                <span
                  className={`mono text-[10px] leading-[1.6] shrink-0 px-1.5 rounded border truncate max-w-[92px] ${
                    AGENT_TONE[e.agent] ?? UNKNOWN_AGENT_TONE
                  }`}
                  title={agent?.name ?? e.agent}
                >
                  {agent?.name.toLowerCase() ?? e.agent}
                </span>
                <span
                  className={`mono text-[10px] leading-[1.6] shrink-0 px-1.5 rounded border ${ENGINE_TONE[e.engine]}`}
                  title={`${e.engine === "sys" ? "system orchestrator" : "deterministic pattern engine"} event`}
                >
                  {e.engine}
                </span>
                <span className="mono text-[11px] text-dim leading-relaxed break-words min-w-0 flex-1">
                  <RowMessage message={e.message} names={studentNames} onInspect={onInspectStudent} />
                </span>
                {r.count > 1 && (
                  <span
                    key={r.count}
                    title={`${r.count} consecutive identical events`}
                    className="lf-tick mono text-[10px] leading-[1.7] shrink-0 px-1 rounded border border-signal/25 bg-signal/10 text-signal tabular"
                  >
                    ×{r.count}
                  </span>
                )}
              </div>
            );
          })}
        </div>
        {pill && (
          <button
            onClick={jumpToLive}
            aria-label="Jump to the live edge"
            className="animate-riseIn absolute left-1/2 bottom-3 -translate-x-1/2 z-10 flex items-center gap-2 mono text-[10px] px-3 py-2 rounded-full glass-strong text-dim hover:text-ink shadow-[0_10px_28px_rgba(0,0,0,0.55)] motion-safe:transition-colors motion-safe:duration-200"
          >
            <span className="live-dot flat" aria-hidden="true" />
            {pill}
            <span className="text-signal" aria-hidden="true">▼</span>
          </button>
        )}
      </div>
      <div className="border-t border-subline px-3.5 py-2 flex items-center justify-between gap-2">
        <span className="mono text-[10px] text-faint flex items-center gap-2">
          {events.length} events buffered
          <DensitySpark data={density} />
        </span>
        <span className="mono text-[10px] text-faint tabular">#{latestSeq}</span>
      </div>
    </div>
  );
}
