"use client";

/**
 * MapLoader — the instant placeholder behind the lazy 3D knowledge map.
 *
 * Rendered into the `dynamic()` loading slot on the console and the
 * projector while the WebGL chunk downloads: a centered glass panel with
 * a conic radar sweep, the "CALIBRATING OPTICS" micro-label on a blinking
 * tick dot, and a shimmer bar. Pure CSS on transform/opacity only — no
 * three.js, no layout thrash, reduced-motion safe (static + subtle) — so
 * it paints in the same frame it mounts.
 */

/* scoped sweep keyframe — the `ml-` prefix keeps this self-contained
   (globals.css is owned elsewhere); tick + shimmer come from the shared
   keyframe library (animate-tick / animate-shimmer utilities) */
const SWEEP_CSS = `
.ml-sweep{animation:ml-sweep 2.6s linear infinite;will-change:transform;}
@keyframes ml-sweep{to{transform:rotate(360deg);}}
@media (prefers-reduced-motion:reduce){
  .ml-sweep{animation:none;}
}`;

export default function MapLoader() {
  return (
    <div
      className="absolute inset-0 grid place-items-center"
      role="status"
      aria-label="Calibrating the 3D knowledge map"
    >
      <style>{SWEEP_CSS}</style>
      <div className="glass hud-corners rounded-2xl h-[280px] w-[min(340px,84%)] flex flex-col items-center justify-center gap-5 px-6">
        {/* radar dish — conic-gradient wedge swept around by transform rotation */}
        <div className="relative w-[120px] h-[120px]" aria-hidden="true">
          <span className="absolute inset-0 rounded-full border border-strongline" />
          <span className="absolute inset-[16%] rounded-full border border-subline" />
          <span className="absolute inset-[34%] rounded-full border border-dashed border-subline" />
          <span className="absolute top-0 bottom-0 left-1/2 w-px -translate-x-1/2 bg-[rgba(125,145,255,.14)]" />
          <span className="absolute left-0 right-0 top-1/2 h-px -translate-y-1/2 bg-[rgba(125,145,255,.14)]" />
          <span
            className="ml-sweep absolute inset-[3%] rounded-full"
            style={{
              background:
                "conic-gradient(from 0deg, rgba(34,211,238,0) 0deg, rgba(34,211,238,0) 258deg, rgba(34,211,238,.16) 318deg, rgba(34,211,238,.5) 354deg, rgba(196,244,255,.85) 360deg)",
            }}
          />
          <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-cyan-100 shadow-[0_0_12px_rgba(34,211,238,.9)]" />
        </div>
        {/* micro-label + blinking status dot */}
        <p className="hud-label flex items-center gap-2.5">
          <span
            className="animate-tick inline-block w-1.5 h-1.5 rounded-full bg-cyan-300 shadow-[0_0_8px_rgba(34,211,238,.6)]"
            aria-hidden="true"
          />
          CALIBRATING OPTICS
        </p>
        {/* shimmer bar */}
        <div
          className="relative h-[3px] w-44 overflow-hidden rounded-full bg-[rgba(125,145,255,.14)]"
          aria-hidden="true"
        >
          <span className="animate-shimmer absolute inset-y-0 left-0 w-full bg-gradient-to-r from-transparent via-cyan-300/80 to-transparent" />
        </div>
      </div>
    </div>
  );
}
