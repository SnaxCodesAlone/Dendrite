"use client";

/**
 * ProgressRing — SVG ring whose stroke-dashoffset eases to `value` on a
 * spring-ish curve, with a soft accent glow and a centered label.
 * Reduced motion: snaps to the final position.
 */
import { useEffect, useState, type ReactNode } from "react";

export type RingAccent = "cyan" | "violet" | "lime" | "amber" | "rose";

const ACCENT: Record<RingAccent, { hex: string; rgb: string }> = {
  cyan: { hex: "#22D3EE", rgb: "34, 211, 238" },
  violet: { hex: "#8B5CF6", rgb: "139, 92, 246" },
  lime: { hex: "#A3E635", rgb: "163, 230, 53" },
  amber: { hex: "#F59E0B", rgb: "245, 158, 11" },
  rose: { hex: "#F43F5E", rgb: "244, 63, 94" },
};

export default function ProgressRing({
  value,
  size = 96,
  stroke = 8,
  label,
  sublabel,
  accent = "cyan",
  duration = 900,
  className = "",
}: {
  /** 0–100, clamped */
  value: number;
  /** outer size, px */
  size?: number;
  /** ring thickness, px */
  stroke?: number;
  /** replaces the default % readout in the center */
  label?: ReactNode;
  /** small line under the center readout (ignored when `label` is set) */
  sublabel?: ReactNode;
  accent?: RingAccent;
  /** fill animation, ms */
  duration?: number;
  className?: string;
}) {
  const [on, setOn] = useState(false);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    if (mq.matches) {
      setOn(true);
      return;
    }
    // double rAF — guarantees one painted empty frame so the fill transitions
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setOn(true));
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, []);

  const a = ACCENT[accent];
  const v = Math.min(100, Math.max(0, value));
  const r = Math.max(1, (size - stroke) / 2);
  const c = 2 * Math.PI * r;
  const offset = on ? c * (1 - v / 100) : c;

  return (
    <div
      className={`relative inline-flex ${className}`}
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        style={{ transform: "rotate(-90deg)" }}
        aria-hidden="true"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="rgba(148, 163, 255, 0.10)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={a.hex}
          strokeWidth={stroke}
          strokeLinecap="round"
          style={{
            strokeDasharray: c,
            strokeDashoffset: offset,
            transition: reduced
              ? "none"
              : `stroke-dashoffset ${duration}ms cubic-bezier(.16,1,.3,1)`,
            filter: `drop-shadow(0 0 5px rgba(${a.rgb}, 0.45))`,
          }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        {label ?? (
          <span
            className="text-[15px] font-semibold"
            style={{ fontVariantNumeric: "tabular-nums" }}
          >
            {Math.round(v)}
            <span className="text-[0.7em] opacity-60">%</span>
          </span>
        )}
        {sublabel && !label && (
          <span className="mt-0.5 text-[10px] uppercase tracking-[0.2em] opacity-60">
            {sublabel}
          </span>
        )}
      </div>
    </div>
  );
}
