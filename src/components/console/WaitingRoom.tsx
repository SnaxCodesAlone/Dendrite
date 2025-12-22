"use client";

/**
 * Waiting room — a teacher-created scan with no students yet.
 * The overlay sits on the map stage: the join code at mission-brief size,
 * a pulsing QR slot, a scanning radar strip while the room waits for its
 * first students, and a live count of seats filled.
 */
import { useEffect, useState } from "react";
import Ticker from "@/components/ui/Ticker";

export default function WaitingRoom({
  code,
  className,
  seats,
  kitName,
  itemCount,
  minutes,
  joined = 0,
  onQr,
}: {
  code: string;
  className: string;
  seats: number;
  kitName?: string;
  itemCount?: number;
  minutes?: number;
  /** students already aboard — the count ticks up the moment joins land */
  joined?: number;
  onQr: () => void;
}) {
  const [dots, setDots] = useState(0);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const t = setInterval(() => setDots((d) => (d + 1) % 4), 600);
    return () => clearInterval(t);
  }, []);

  const joinUrl =
    typeof window !== "undefined" ? `${window.location.origin}/join/${code}` : `/join/${code}`;

  return (
    <div className="h-full w-full bg-void/95 backdrop-blur-sm dotted-bg flex flex-col items-center justify-center text-center px-6 py-6 gap-5">
      {/* ── the join code — mission-brief size, bracket-framed ─────────── */}
      <div>
        <p className="hud-label mb-3">
          {className} · standing by for the first student{".".repeat(dots)}
        </p>
        <div className="relative inline-block px-8 sm:px-10 py-5">
          <span
            className="pointer-events-none absolute inset-0 border border-cyan-400/20 rounded-md"
            aria-hidden="true"
          />
          <span
            className="hud-corners absolute inset-0"
            aria-hidden="true"
            style={{ opacity: 0.85 }}
          />
          <p
            className="mono font-semibold text-[36px] sm:text-[48px] leading-none tracking-[0.12em] text-cyan-200 neon-text tabular"
            aria-label={`Room code ${code}`}
          >
            {code}
          </p>
        </div>
        {kitName && (
          <p className="mono text-[11px] text-faint mt-3">
            kit · <span className="text-dim">{kitName}</span> · {itemCount ?? 8} item
            {itemCount === 1 ? "" : "s"} · ~{minutes ?? 3} min
          </p>
        )}
      </div>

      {/* ── the QR slot — pulses until opened ──────────────────────────── */}
      <button
        onClick={onQr}
        className="group flex flex-col items-center gap-2"
        title="Open the join QR"
        aria-label="Show the join QR code"
      >
        <span className="relative grid place-items-center w-20 h-20 rounded-lg border border-cyan-400/30 bg-void/60 hud-corners animate-pulseGlow motion-safe:transition-[border-color,box-shadow] motion-safe:duration-200 group-hover:border-cyan-300/70 group-hover:shadow-glow-cyan">
          <svg
            viewBox="0 0 40 40"
            className="w-10 h-10 text-cyan-300"
            fill="currentColor"
            aria-hidden="true"
          >
            <rect x="2" y="2" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" />
            <rect x="6" y="6" width="4" height="4" />
            <rect x="26" y="2" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" />
            <rect x="30" y="6" width="4" height="4" />
            <rect x="2" y="26" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" />
            <rect x="6" y="30" width="4" height="4" />
            <rect x="20" y="6" width="3" height="3" />
            <rect x="24" y="12" width="3" height="3" />
            <rect x="20" y="18" width="3" height="3" />
            <rect x="26" y="20" width="3" height="3" />
            <rect x="6" y="20" width="3" height="3" />
            <rect x="12" y="24" width="3" height="3" />
            <rect x="30" y="26" width="3" height="3" />
            <rect x="22" y="30" width="3" height="3" />
            <rect x="28" y="34" width="3" height="3" />
          </svg>
        </span>
        <span className="mono text-[10px] uppercase tracking-[0.18em] text-faint motion-safe:transition-colors motion-safe:duration-200 group-hover:text-cyan-300">
          open join qr
        </span>
      </button>

      {/* ── the radar strip — scanning for the first students ───────────── */}
      <div className="w-[min(84vw,440px)]">
        <div
          className="inset rounded-md relative h-10 overflow-hidden flex items-center justify-center hud-corners"
          role="status"
          aria-label="Scanning for the first student joins"
        >
          <span
            className="animate-shimmer absolute inset-y-0 left-0 w-full bg-gradient-to-r from-transparent via-cyan-400/20 to-transparent"
            aria-hidden="true"
          />
          {[25, 50, 75].map((p) => (
            <span
              key={p}
              className="absolute top-1 bottom-1 w-px bg-subline"
              style={{ left: `${p}%` }}
              aria-hidden="true"
            />
          ))}
          <p className="relative mono text-[10px] uppercase tracking-[0.22em] text-dim">
            awaiting first students{".".repeat(dots)}
          </p>
        </div>

        {/* seats readout — the count ticks the moment a join lands */}
        <p className="mono text-[11px] text-faint mt-2.5 flex flex-wrap items-center justify-center gap-x-1.5">
          <span className="text-dim">
            students aboard <Ticker value={joined} className="text-lime-300 font-semibold tabular" />
          </span>
          <span>/ {seats} seats</span>
          <span aria-hidden="true">·</span>
          <span>no accounts · any device</span>
        </p>
      </div>

      {/* ── teacher copy + actions ─────────────────────────────────────── */}
      <p className="text-dim text-[14px] leading-relaxed max-w-sm -mt-1">
        Put the code on the board — students open the link or scan, answer{" "}
        {itemCount ?? 8} item{itemCount === 1 ? "" : "s"} (~{minutes ?? 3} min), and you
        watch every diagnosis land here.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-2 -mt-1">
        <button
          onClick={() => {
            void navigator.clipboard?.writeText(joinUrl).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1600);
            });
          }}
          aria-live="polite"
          className="btn-ghost !px-4 !py-2.5 !text-[13px]"
        >
          {copied ? "join link copied ✓" : "copy join link"}
        </button>
        <button onClick={onQr} className="btn-primary !px-4 !py-2.5 !text-[13px]">
          show qr code
        </button>
      </div>
    </div>
  );
}
