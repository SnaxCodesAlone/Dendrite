"use client";

/**
 * Magnetic — pulls its child a few pixels toward the cursor while the cursor
 * stays within `radius` px of the wrapper, then springs it home on leave.
 * rAF-driven, transform-only. No-op on touch pointers + reduced motion.
 */
import { useEffect, useRef, type ReactNode } from "react";

export default function Magnetic({
  children,
  className = "",
  strength = 6,
  radius = 90,
}: {
  children: ReactNode;
  className?: string;
  /** max pull in px — 4 to 8 feels right */
  strength?: number;
  /** how far beyond the wrapper's box the pull still engages */
  radius?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let engaged = false;
    let raf = 0;
    let cx = 0,
      cy = 0,
      lastCx = -1,
      lastCy = -1; // cursor + last-seen cursor
    let x = 0,
      y = 0,
      vx = 0,
      vy = 0; // spring state
    const STIFF = 0.12;
    const DAMP = 0.72;

    const onCursor = (e: PointerEvent) => {
      cx = e.clientX;
      cy = e.clientY;
      start();
    };

    const onEnter = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      engaged = true;
      lastCx = -1;
      lastCy = -1;
      window.addEventListener("pointermove", onCursor, { passive: true });
      start();
    };

    const start = () => {
      if (engaged && !raf) raf = requestAnimationFrame(tick);
    };

    const tick = () => {
      raf = 0;
      if (!engaged) return;
      const r = el.getBoundingClientRect();
      const dx = cx - (r.left + r.width / 2);
      const dy = cy - (r.top + r.height / 2);
      const dist = Math.hypot(dx, dy);
      const reach = radius + Math.hypot(r.width, r.height) / 2;
      const inside = dist <= reach;

      // target: lean toward the cursor, easing to zero at the reach edge
      let tx = 0;
      let ty = 0;
      if (inside) {
        const mag = strength * (1 - dist / reach);
        const inv = dist === 0 ? 0 : 1 / dist;
        tx = dx * inv * mag;
        ty = dy * inv * mag;
      }

      vx += (tx - x) * STIFF;
      vx *= DAMP;
      x += vx;
      vy += (ty - y) * STIFF;
      vy *= DAMP;
      y += vy;

      const settled =
        Math.abs(tx - x) < 0.05 &&
        Math.abs(vx) < 0.05 &&
        Math.abs(ty - y) < 0.05 &&
        Math.abs(vy) < 0.05;

      if (settled && !inside) {
        // home and the cursor is far away — power down completely
        engaged = false;
        x = 0;
        y = 0;
        vx = 0;
        vy = 0;
        el.style.transform = "";
        window.removeEventListener("pointermove", onCursor);
        return;
      }

      el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;

      if (settled && cx === lastCx && cy === lastCy) {
        // resting — park the loop; the next pointermove restarts it
        return;
      }
      lastCx = cx;
      lastCy = cy;
      raf = requestAnimationFrame(tick);
    };

    el.addEventListener("pointerenter", onEnter);
    return () => {
      el.removeEventListener("pointerenter", onEnter);
      window.removeEventListener("pointermove", onCursor);
      if (raf) cancelAnimationFrame(raf);
      el.style.transform = "";
    };
  }, [strength, radius]);

  return (
    <div ref={ref} className={`inline-block will-change-transform ${className}`}>
      {children}
    </div>
  );
}
