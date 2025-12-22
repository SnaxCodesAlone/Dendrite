"use client";

/**
 * HudPanel — glass ops panel: A1's .glass surface + .hud-corners brackets,
 * an uppercase micro label with a .status-dot, and an optional .scan-sweep
 * light band. The accent (cyan/violet/lime/amber/rose) tints the label,
 * dot, and top hairline.
 */
import type { CSSProperties, ReactNode } from "react";

export type HudAccent = "cyan" | "violet" | "lime" | "amber" | "rose";

const ACCENT: Record<HudAccent, { hex: string; rgb: string }> = {
  cyan: { hex: "#22D3EE", rgb: "34, 211, 238" },
  violet: { hex: "#8B5CF6", rgb: "139, 92, 246" },
  lime: { hex: "#A3E635", rgb: "163, 230, 53" },
  amber: { hex: "#F59E0B", rgb: "245, 158, 11" },
  rose: { hex: "#F43F5E", rgb: "244, 63, 94" },
};

export default function HudPanel({
  children,
  label,
  accent = "cyan",
  dense = false,
  scan = false,
  className = "",
  style,
}: {
  children: ReactNode;
  /** uppercase micro label with a status dot */
  label?: ReactNode;
  accent?: HudAccent;
  /** tighter padding + smaller label */
  dense?: boolean;
  /** scan-sweep light band overlay */
  scan?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const a = ACCENT[accent];
  return (
    <div
      className={`glass hud-corners relative ${dense ? "p-4" : "p-6"} ${className}`}
      style={{ "--hud-accent": a.hex, ...style } as CSSProperties}
    >
      {/* accent hairline along the top edge */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 h-px w-full"
        style={{ background: `linear-gradient(90deg, ${a.hex}66, transparent 60%)` }}
      />
      {label != null && (
        <div className={`flex items-center gap-2 ${dense ? "mb-2" : "mb-4"}`}>
          <span
            className="status-dot"
            style={{
              width: 7,
              height: 7,
              borderRadius: "50%",
              background: a.hex,
              boxShadow: `0 0 8px rgba(${a.rgb}, 0.65)`,
            }}
          />
          {/* a real heading — the visible HUD micro-label doubles as the
              panel's section heading for screen readers */}
          <h2
            className="font-mono uppercase"
            style={{
              fontSize: dense ? 10 : 11,
              letterSpacing: "0.2em",
              color: a.hex,
              opacity: 0.8,
              fontWeight: 500,
              margin: 0,
            }}
          >
            {label}
          </h2>
        </div>
      )}
      {children}
      {scan && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
        >
          <div className="scan-sweep absolute inset-0" />
        </div>
      )}
    </div>
  );
}
