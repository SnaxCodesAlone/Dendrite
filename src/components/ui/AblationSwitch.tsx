"use client";

/**
 * The one ablation control — CORE-ONLY MODE. `off` mirrors the snapshot's
 * `ablated`: true = the class-level diagnostic layer is stripped (raw scores
 * only, no storms or reteach plans); false = full stack. Flipping fires
 * `onToggle` — the parent keeps the existing wiring and POSTs
 * /api/scan/<code>/ablate with `{ enabled }`, where `enabled` is the
 * diagnostic layer's NEXT state (so a toggle sends `!!snap.ablated`); the
 * endpoint answers `{ ok, ablated }`. role="switch" + aria-checked announce
 * the engaged state; the confirmation pulse is one-shot CSS keyed on the
 * state landing — zero per-frame JS.
 */
import { useEffect, useRef, useState } from "react";

const SWITCH_CSS = `
@keyframes ab-ring {
  0% { transform: scale(1); opacity: 0.7; }
  100% { transform: scale(1.9); opacity: 0; }
}
@keyframes ab-badge {
  0% { opacity: 0; transform: translate(-50%, 5px) scale(0.92); }
  14% { opacity: 1; transform: translate(-50%, 0) scale(1); }
  78% { opacity: 1; transform: translate(-50%, 0); }
  100% { opacity: 0; transform: translate(-50%, -5px); }
}
.ab-ring { animation: ab-ring 550ms var(--ease-out) both; will-change: transform, opacity; }
.ab-badge { animation: ab-badge 1.6s var(--ease-out) both; }
`;

export default function AblationSwitch({
  off,
  busy,
  onToggle,
  size = "md",
}: {
  /** true = CORE-ONLY MODE engaged — the diagnostic layer is stripped */
  off: boolean;
  busy?: boolean;
  onToggle: () => void;
  size?: "md" | "sm";
}) {
  const [flip, setFlip] = useState(0);
  const [confirm, setConfirm] = useState(false);
  const prev = useRef(off);

  // the confirmation fires when the flipped state lands (prop change), not
  // on click — a failed request never claims the mode changed
  useEffect(() => {
    if (prev.current === off) return;
    prev.current = off;
    setConfirm(true);
    setFlip((n) => n + 1);
    const t = setTimeout(() => setConfirm(false), 1700);
    return () => clearTimeout(t);
  }, [off]);

  const sm = size === "sm";
  const track = sm ? "w-9 h-5" : "w-14 h-7";
  const knob = sm ? "h-3.5 w-3.5 rounded-[4px]" : "h-5 w-5 rounded-[5px]";
  const travel = sm ? "translate-x-4" : "translate-x-[28px]";

  return (
    <span className="relative inline-block align-middle">
      <style>{SWITCH_CSS}</style>
      {/* confirmation badge — floats above, one-shot, never shifts layout */}
      {confirm && (
        <span
          key={flip}
          aria-hidden="true"
          className={`ab-badge pointer-events-none absolute bottom-full left-1/2 mb-2 z-40 mono text-[10px] tracking-[0.18em] whitespace-nowrap px-2 py-1 rounded border ${
            off
              ? "text-warn border-warn/40 bg-warn/10"
              : "text-signal border-signal/40 bg-signal/10"
          }`}
        >
          {off ? "CORE-ONLY ENGAGED" : "DIAGNOSTIC LAYER RESTORED"}
        </span>
      )}
      <button
        type="button"
        role="switch"
        aria-checked={off}
        aria-label="Core-only mode"
        onClick={onToggle}
        disabled={busy}
        title={
          off
            ? "CORE-ONLY engaged — diagnostic layer down: raw scores keep streaming, storms and reteach plans are suppressed. Flip to restore."
            : "CORE-ONLY — strip the diagnostic layer, keep raw scoring. See exactly what the agents buy you. Flip to engage."
        }
        className={`relative ${track} rounded-full border transition-[background-color,border-color,box-shadow] duration-200
          after:absolute after:content-[''] after:-inset-y-3 after:-inset-x-2
          ${
            off
              ? "border-warn/60 bg-warn/15 shadow-[inset_0_0_0_1px_rgba(0,0,0,0.45),0_0_14px_rgba(245,158,11,0.16)] hover:border-warn/90 hover:shadow-[inset_0_0_0_1px_rgba(0,0,0,0.45),0_0_20px_rgba(245,158,11,0.28)]"
              : "border-signal/50 bg-signal/10 shadow-[inset_0_0_0_1px_rgba(0,0,0,0.45)] hover:border-signal/80 hover:shadow-[inset_0_0_0_1px_rgba(0,0,0,0.45),0_0_16px_rgba(163,230,53,0.2)]"
          }
          focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300/80
          ${busy ? "opacity-60 animate-pulseGlow" : ""}`}
      >
        {/* guard hatch — visible only while CORE-ONLY is engaged */}
        {off && (
          <span
            aria-hidden="true"
            className="absolute inset-[2px] rounded-full pointer-events-none"
            style={{
              background:
                "repeating-linear-gradient(45deg, rgba(245,158,11,0.16) 0 5px, transparent 5px 10px)",
            }}
          />
        )}
        {/* one-shot confirmation ring, remounted per landed flip */}
        {flip > 0 && (
          <span
            key={`ring-${flip}`}
            aria-hidden="true"
            className={`ab-ring pointer-events-none absolute inset-0 rounded-full border ${
              off ? "border-warn/70" : "border-signal/70"
            }`}
          />
        )}
        <span
          className={`absolute top-1 left-1 ${knob} transition-[transform,background-color,box-shadow] duration-200 ease-spring
            ${
              off
                ? `${travel} bg-amber-400 shadow-[0_0_10px_rgba(245,158,11,0.55),inset_0_1px_0_rgba(255,255,255,0.3)]`
                : "translate-x-0 bg-lime-400 shadow-[0_0_10px_rgba(163,230,53,0.5),inset_0_1px_0_rgba(255,255,255,0.3)]"
            }`}
        />
      </button>
    </span>
  );
}
