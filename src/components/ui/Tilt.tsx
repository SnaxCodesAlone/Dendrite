"use client";

/**
 * Tilt — pointer-tracked 3D perspective tilt for cards.
 * A rAF spring chases the pointer (mild overshoot, springy settle) and the
 * glare highlight follows the cursor via CSS vars — no React re-renders.
 * Disabled on touch + reduced motion (graceful no-op).
 */
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

export default function Tilt({
  children,
  className = "",
  max = 7,
  scale = 1.012,
  glare = true,
}: {
  children: ReactNode;
  className?: string;
  /** max rotation, degrees */
  max?: number;
  /** hover scale */
  scale?: number;
  /** the moving specular highlight */
  glare?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const glareRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    const glowEl = glareRef.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    // spring state — targets chased by the integrator below
    let tRX = 0,
      tRY = 0,
      tS = 1; // targets
    let rX = 0,
      vX = 0,
      rY = 0,
      vY = 0,
      s = 1,
      vS = 0; // current + velocity
    let raf = 0;
    let running = false;
    let hovering = false;
    let fine = false;
    const STIFF = 0.14; // pull toward target
    const DAMP = 0.74; // < 1 → slight overshoot

    const applyTransform = () => {
      el.style.transform = `perspective(900px) rotateX(${rX.toFixed(3)}deg) rotateY(${rY.toFixed(3)}deg) scale(${s.toFixed(4)})`;
    };

    const tick = () => {
      vX += (tRX - rX) * STIFF;
      vX *= DAMP;
      rX += vX;
      vY += (tRY - rY) * STIFF;
      vY *= DAMP;
      rY += vY;
      vS += (tS - s) * STIFF;
      vS *= DAMP;
      s += vS;
      applyTransform();
      const idle =
        !hovering &&
        Math.abs(tRX - rX) < 0.02 &&
        Math.abs(vX) < 0.02 &&
        Math.abs(tRY - rY) < 0.02 &&
        Math.abs(vY) < 0.02 &&
        Math.abs(tS - s) < 0.0005 &&
        Math.abs(vS) < 0.0005;
      if (idle) {
        running = false;
        raf = 0;
        el.style.transform = "";
        return;
      }
      raf = requestAnimationFrame(tick);
    };

    const start = () => {
      if (!running) {
        running = true;
        raf = requestAnimationFrame(tick);
      }
    };

    const onEnter = (e: PointerEvent) => {
      fine = e.pointerType === "mouse";
      hovering = true;
      if (fine) {
        tS = scale;
        if (glowEl) glowEl.style.opacity = "1";
        start();
      }
    };

    const onMove = (e: PointerEvent) => {
      if (!fine || !hovering) return;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      const px = (e.clientX - r.left) / r.width;
      const py = (e.clientY - r.top) / r.height;
      tRY = (px - 0.5) * max;
      tRX = (0.5 - py) * max;
      if (glowEl) {
        glowEl.style.setProperty("--gx", `${(px * 100).toFixed(2)}%`);
        glowEl.style.setProperty("--gy", `${(py * 100).toFixed(2)}%`);
      }
    };

    const onLeave = () => {
      hovering = false;
      tRX = 0;
      tRY = 0;
      tS = 1;
      if (glowEl) glowEl.style.opacity = "0";
      // the spring settles back to identity on its own
    };

    el.addEventListener("pointerenter", onEnter);
    el.addEventListener("pointermove", onMove, { passive: true }); // never preventDefaults
    el.addEventListener("pointerleave", onLeave);
    return () => {
      el.removeEventListener("pointerenter", onEnter);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
      if (raf) cancelAnimationFrame(raf);
      el.style.transform = "";
    };
  }, [max, scale]);

  return (
    <div
      ref={ref}
      className={`relative will-change-transform [transform-style:preserve-3d] ${className}`}
    >
      {children}
      {glare && (
        <div
          ref={glareRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit]"
          style={
            {
              opacity: 0,
              transition: "opacity 300ms ease-out",
              background:
                "radial-gradient(420px circle at var(--gx, 50%) var(--gy, 50%), rgba(150,158,255,0.10), transparent 65%)",
            } as CSSProperties
          }
        />
      )}
    </div>
  );
}
