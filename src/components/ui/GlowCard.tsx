"use client";

/**
 * GlowCard — dark glass card (A1's .glass) with a cursor-tracked radial glow
 * (--mx/--my CSS vars) and a 1px gradient rim that brightens near the cursor.
 * Pointer events + CSS only — nothing animates on its own.
 */
import { useRef, type CSSProperties, type PointerEvent, type ReactNode } from "react";

export type GlowAccent = "cyan" | "violet" | "lime" | "amber" | "rose";

const ACCENT_RGB: Record<GlowAccent, string> = {
  cyan: "34, 211, 238",
  violet: "139, 92, 246",
  lime: "163, 230, 53",
  amber: "245, 158, 11",
  rose: "244, 63, 94",
};

export default function GlowCard({
  children,
  className = "",
  accent = "cyan",
  style,
}: {
  children: ReactNode;
  className?: string;
  accent?: GlowAccent;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const rgb = ACCENT_RGB[accent];

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${(e.clientX - r.left).toFixed(1)}px`);
    el.style.setProperty("--my", `${(e.clientY - r.top).toFixed(1)}px`);
  };

  return (
    <div
      ref={ref}
      onPointerMove={onMove}
      className={`glass group relative overflow-hidden rounded-2xl ${className}`}
      style={
        {
          "--mx": "50%",
          "--my": "50%",
          border: "1px solid transparent", // the gradient rim below is the border
          ...style,
        } as CSSProperties
      }
    >
      {/* cursor-tracked interior glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-within:opacity-100"
        style={{
          background: `radial-gradient(320px circle at var(--mx) var(--my), rgba(${rgb}, 0.13), transparent 65%)`,
        }}
      />
      {/* 1px gradient rim — brightens near the cursor */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-50 transition-opacity duration-300 group-hover:opacity-100"
        style={
          {
            padding: 1,
            background: `radial-gradient(260px circle at var(--mx) var(--my), rgba(${rgb}, 0.75), rgba(125, 145, 255, 0.22) 45%, rgba(125, 145, 255, 0.14) 72%)`,
            WebkitMask: "linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)",
            WebkitMaskComposite: "xor",
            mask: "linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)",
            maskComposite: "exclude",
          } as CSSProperties
        }
      />
      {children}
    </div>
  );
}
