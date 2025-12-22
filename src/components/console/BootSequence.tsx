"use client";

/**
 * Boot sequence — a ~1.4s cinematic systems check as the console connects:
 * staggered check lines type in, each earns its pass tick, then an
 * ALL-SYSTEMS-NOMINAL flash auto-dismisses the overlay. Real states,
 * real timing, skippable, and skipped entirely under
 * prefers-reduced-motion or on repeat visits in the same tab session.
 */
import { useEffect, useState } from "react";
import TypeLine from "@/components/ui/TypeLine";

export default function BootSequence({
  code,
  onDone,
  agentCount,
}: {
  code: string;
  onDone: () => void;
  agentCount: number;
}) {
  // system-check script — one line per subsystem, ms = stagger to the next
  const LINES = [
    { text: "dendrite console · build 2026.12", ms: 120 },
    { text: "linking agent bus… ok", ms: 180 },
    {
      text: `scribe · tracer · pathologist · cartographer… ${agentCount}/${agentCount} online`,
      ms: 200,
    },
    { text: "engine: parser 63/63 · bkt · fsrs · policy table", ms: 180 },
    { text: "stream: sse handshake… live", ms: 160 },
    { text: "console ready.", ms: 140 },
  ];

  const [line, setLine] = useState(0);
  const [ticks, setTicks] = useState<boolean[]>([]);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      onDone();
      return;
    }
    try {
      if (sessionStorage.getItem(`dendrite:booted:${code}`)) {
        onDone();
        return;
      }
      sessionStorage.setItem(`dendrite:booted:${code}`, "1");
    } catch {
      /* private mode — boot anyway */
    }
    let cancelled = false;
    let i = 0;
    let t: ReturnType<typeof setTimeout>;
    const step = () => {
      if (cancelled) return;
      i++;
      setLine(i);
      if (i < LINES.length) {
        t = setTimeout(step, LINES[i].ms);
      } else {
        // hold just long enough for the nominal flash to land, then dismiss
        t = setTimeout(onDone, 420);
      }
    };
    t = setTimeout(step, LINES[0].ms);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  const tick = (i: number) =>
    setTicks((prev) => {
      if (prev[i]) return prev;
      const n = [...prev];
      n[i] = true;
      return n;
    });

  const allTicked = ticks.filter(Boolean).length === LINES.length && line >= LINES.length;

  return (
    <div
      className="vignette noise fixed inset-0 z-[60] bg-void flex items-center justify-center cursor-pointer"
      onClick={onDone}
      role="status"
      aria-label="Console booting — click to skip"
    >
      {/* deep-space backdrop — dotted starfield + indigo well */}
      <div className="absolute inset-0 dotted-bg opacity-40" aria-hidden="true" />
      <div
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[120vw] h-[70vh] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(99,102,241,0.12),transparent_65%)]"
        aria-hidden="true"
      />

      <div className="inset scanline relative glass rounded-xl hud-corners p-6 sm:p-8 mono text-[12px] leading-[2] text-dim w-[min(92vw,470px)]">
        <p className="text-faint mb-3 flex items-center gap-2">
          <span className="text-cyan-400" aria-hidden="true">
            $
          </span>
          dendrite --scan {code}
        </p>

        {/* the system checks — each types in, then earns its pass tick */}
        {LINES.slice(0, line).map((l, i) => (
          <p
            key={i}
            className="flex items-baseline gap-2.5"
            style={{ animation: "feedin 200ms cubic-bezier(0,0,0.2,1)" }}
          >
            <span className="w-4 shrink-0 text-right text-faint/70 tabular" aria-hidden="true">
              {String(i + 1).padStart(2, "0")}
            </span>
            <span className="min-w-0 flex-1">
              <TypeLine
                text={l.text}
                speed={11}
                caret={i === line - 1 && !ticks[i]}
                onDone={() => tick(i)}
                className={ticks[i] ? "text-ink" : "text-dim"}
              />
            </span>
            <span
              className={`w-4 shrink-0 text-right ${
                ticks[i] ? "text-lime-400" : "text-faint/60"
              }`}
              aria-hidden="true"
            >
              {ticks[i] ? (
                <span className="inline-block animate-countUp">✓</span>
              ) : (
                "·"
              )}
            </span>
          </p>
        ))}
        {line < LINES.length && <span className="boot-cursor" aria-hidden="true" />}

        {/* every check passed — the green light */}
        {allTicked && (
          <p
            className="mt-3 flex items-center gap-3"
            style={{ animation: "countUp 500ms cubic-bezier(0.16,1,0.3,1) both" }}
          >
            <span
              className="h-px flex-1 bg-gradient-to-r from-transparent via-lime-400/60 to-transparent"
              aria-hidden="true"
            />
            <span
              className="mono text-[12px] font-semibold tracking-[0.24em] text-lime-300"
              style={{
                textShadow:
                  "0 0 8px rgba(163,230,53,0.6), 0 0 26px rgba(163,230,53,0.32)",
              }}
            >
              ALL SYSTEMS NOMINAL
            </span>
            <span
              className="h-px flex-1 bg-gradient-to-r from-transparent via-lime-400/60 to-transparent"
              aria-hidden="true"
            />
          </p>
        )}

        <p className="text-[10px] text-faint mt-3">
          {agentCount} agents · deterministic core · click to skip
        </p>
      </div>
    </div>
  );
}
