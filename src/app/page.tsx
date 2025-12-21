"use client";

/* ============================================================================
 * page (landing) — scroll choreography.
 *
 * One continuous scroll story over the seven landing sections: a fixed
 * right-side rail (desktop) with tiny uppercase labels, an active dot that
 * expands + glows cyan, and a vertical progress line; a top hairline whose
 * scaleX tracks the scroll fraction; page-level parallax — three atmosphere
 * layers (dotted grid · aurora glow · floating HUD glyphs) translating at
 * different rates; and per-section "unlocks": each landmark wrapper carries
 * data-lm, one IntersectionObserver flips it to "lit", and CSS ignites the
 * section's HUD micro-label (opacity + letter-spacing settle).
 *
 * Perf: a single rAF-throttled scroll handler drives every transform
 * (passive listener, DPR-snapped translations, zero layout reads per
 * frame). Reduced motion: the rail, hairline and unlocks still work; the
 * parallax layers freeze in place.
 * ========================================================================== */

import { memo, useEffect, useRef, useState, type ReactNode } from "react";
import Nav from "@/components/landing/Nav";
import Hero from "@/components/landing/Hero";
import StatsBand from "@/components/landing/StatsBand";
import HowItWorks from "@/components/landing/HowItWorks";
import Architecture from "@/components/landing/Architecture";
import AntiWrapper from "@/components/landing/AntiWrapper";
import Swarm from "@/components/landing/Swarm";
import CTA, { SiteFooter } from "@/components/landing/CTA";

/* ── the mission map — rail labels in DOM order. s-* ids never collide with
   the in-section anchors (#how / #architecture / #receipts / #command) ──── */
const SECTIONS = [
  { id: "s-hero", label: "HERO" }, // Hero — first paint
  { id: "s-numbers", label: "NUMBERS" }, // StatsBand — [01] the hard numbers
  { id: "s-how", label: "HOW" }, // HowItWorks — [02] the operation
  { id: "s-pipeline", label: "PIPELINE" }, // Architecture — [03] the pipeline
  { id: "s-proof", label: "PROOF" }, // AntiWrapper — [04] the receipts
  { id: "s-agents", label: "AGENTS" }, // Swarm — [05] the roster
  { id: "s-launch", label: "LAUNCH" }, // CTA — [06] take the console
] as const;

/* parallax drift per pixel of scroll — transform-only, clamped to overscan */
const RATE_GRID = 0.04;
const RATE_AURA = 0.07;
const RATE_GLYPHS = 0.11;

/* the unlock — armed from JS only, so no-JS pages keep their labels intact */
const LM_CSS = `
/* each landmark's HUD micro-label ignites as the section enters */
html.lm-armed [data-lm] .section-index {
  opacity: 0;
  letter-spacing: 0.5em;
  transition: opacity 800ms var(--ease-reveal), letter-spacing 800ms var(--ease-reveal);
}
html.lm-armed [data-lm="lit"] .section-index {
  opacity: 1;
  letter-spacing: 0.08em;
}
@media (prefers-reduced-motion: reduce) {
  html.lm-armed [data-lm] .section-index {
    opacity: 1;
    letter-spacing: 0.08em;
    transition: none;
  }
}`;

/* the aurora — two indigo breaths and a cyan edge, screen-blended over the page */
const AURA_BG =
  "radial-gradient(640px 420px at 22% 30%, rgba(99,102,241,0.15), transparent 65%), " +
  "radial-gradient(720px 480px at 76% 68%, rgba(139,92,246,0.12), transparent 65%), " +
  "radial-gradient(400px 280px at 55% 88%, rgba(34,211,238,0.06), transparent 60%)";

/* thin-line instrument glyphs riding the fastest layer */
const GLYPHS: { left: string; top: string; size: number; stroke: string; art: ReactNode }[] = [
  {
    left: "7%", top: "16%", size: 30, stroke: "rgba(125,145,255,0.55)",
    art: (<><circle cx="12" cy="12" r="8" opacity="0.4" /><path d="M12 2v4M12 18v4M2 12h4M18 12h4" /></>),
  },
  {
    left: "82%", top: "26%", size: 34, stroke: "rgba(139,92,246,0.5)",
    art: (<path d="M3 9V4.5A1.5 1.5 0 0 1 4.5 3H9M15 3h4.5A1.5 1.5 0 0 1 21 4.5V9M21 15v4.5a1.5 1.5 0 0 1-1.5 1.5H15M9 21H4.5A1.5 1.5 0 0 1 3 19.5V15" />),
  },
  {
    left: "14%", top: "42%", size: 26, stroke: "rgba(34,211,238,0.5)",
    art: (<><circle cx="12" cy="12" r="2.6" /><ellipse cx="12" cy="12" rx="10" ry="4.2" opacity="0.5" /></>),
  },
  {
    left: "78%", top: "56%", size: 30, stroke: "rgba(125,145,255,0.55)",
    art: (<path d="M3.5 20.5h17M6 20.5v-5M10 20.5v-9M14 20.5v-12M18 20.5v-7" />),
  },
  {
    left: "10%", top: "70%", size: 24, stroke: "rgba(139,92,246,0.5)",
    art: (<><path d="M12 3.5l8 8.5-8 8.5-8-8.5z" opacity="0.6" /><circle cx="12" cy="12" r="1.4" /></>),
  },
  {
    left: "84%", top: "84%", size: 32, stroke: "rgba(34,211,238,0.5)",
    art: (<><path d="M2.5 18.5c4.5 0 4.5-13 9.5-13s4.5 9.5 9.5 9.5" opacity="0.6" /><circle cx="2.5" cy="18.5" r="1" /><circle cx="21.5" cy="15" r="1" /></>),
  },
];

/** rail click — smooth-scroll to the landmark (instant under reduced motion). */
function jumpTo(i: number) {
  const el = document.getElementById(SECTIONS[i].id);
  if (!el) return;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
}

/* ── the choreography layer — hairline, parallax, rail, unlock observer ──── */
function ScrollFX() {
  const [active, setActive] = useState(0);
  const barRef = useRef<HTMLDivElement>(null);
  const fillRef = useRef<HTMLSpanElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const auraRef = useRef<HTMLDivElement>(null);
  const glyphsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const doc = document.documentElement;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduced = mq.matches;

    const bar = barRef.current;
    const fill = fillRef.current;
    const grid = gridRef.current;
    const aura = auraRef.current;
    const glyphs = glyphsRef.current;

    let vh = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 3);
    let maxY = 1;
    let tops: readonly number[] = [];
    let active = -1;
    let ticking = false;
    let raf = 0;
    let lastY = Number.NaN;

    /** snap to the device-pixel grid — no subpixel shimmer on 1px detail */
    const snap = (px: number) => Math.round(px * dpr) / dpr;
    const clamp = (px: number, lim: number) => (px > lim ? lim : px < -lim ? -lim : px);

    const measure = () => {
      vh = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 3);
      maxY = Math.max(1, doc.scrollHeight - vh);
      tops = SECTIONS.map((s) => {
        const el = document.getElementById(s.id);
        return el ? el.getBoundingClientRect().top + window.scrollY : Number.POSITIVE_INFINITY;
      });
    };

    /** the one loop — writes transforms only, never reads layout */
    const frame = () => {
      ticking = false;
      const y = window.scrollY;
      if (y === lastY) return;
      lastY = y;

      const f = Math.min(1, Math.max(0, y / maxY));
      if (bar) bar.style.transform = `scaleX(${f})`;
      if (fill) fill.style.transform = `scaleY(${f})`;

      if (!reduced) {
        if (grid) grid.style.transform = `translate3d(0,${snap(clamp(-y * RATE_GRID, vh * 0.34))}px,0)`;
        if (aura) aura.style.transform = `translate3d(0,${snap(clamp(y * RATE_AURA, vh * 0.46))}px,0)`;
        if (glyphs) glyphs.style.transform = `translate3d(0,${snap(clamp(-y * RATE_GLYPHS, vh * 0.46))}px,0)`;
      }

      let idx = 0;
      const mid = y + vh * 0.5;
      for (let i = 0; i < tops.length; i++) if (mid >= tops[i]) idx = i;
      if (idx !== active) {
        active = idx;
        setActive(idx);
      }
    };

    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      raf = requestAnimationFrame(frame);
    };

    const onResize = () => {
      lastY = Number.NaN; // tops / maxY changed — force the frame
      measure();
      onScroll();
    };

    /* the unlock observer — one IO flips every landmark's data-lm to "lit"
       the moment its top edge crosses mid-viewport (tall sections included) */
    let io: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== "undefined") {
      doc.classList.add("lm-armed");
      io = new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            if (e.isIntersecting) {
              e.target.setAttribute("data-lm", "lit");
              io?.unobserve(e.target);
            }
          }
        },
        { rootMargin: "0px 0px -55% 0px" }
      );
      for (const s of SECTIONS) {
        const el = document.getElementById(s.id);
        if (el) io.observe(el);
      }
    }

    /* reduced motion: freeze the layers (rail, hairline, unlocks persist) */
    const onMotion = () => {
      reduced = mq.matches;
      if (reduced) {
        if (grid) grid.style.transform = "none";
        if (aura) aura.style.transform = "none";
        if (glyphs) glyphs.style.transform = "none";
      } else {
        lastY = Number.NaN;
        onScroll();
      }
    };

    mq.addEventListener("change", onMotion);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    measure();
    frame();

    return () => {
      mq.removeEventListener("change", onMotion);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      cancelAnimationFrame(raf);
      io?.disconnect();
      doc.classList.remove("lm-armed");
    };
  }, []);

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: LM_CSS }} />

      {/* top scroll-progress hairline — scaleX = scroll fraction */}
      <div
        ref={barRef}
        aria-hidden="true"
        className="fixed inset-x-0 top-0 z-[60] h-px origin-left bg-gradient-to-r from-cyan-400 via-cyan-300 to-violet-500 shadow-[0_0_8px_rgba(34,211,238,0.5)] will-change-transform"
        style={{ transform: "scaleX(0)" }}
      />

      {/* page parallax — three GPU layers drifting at different rates */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[6] overflow-hidden">
        <div ref={gridRef} className="dotted-bg absolute inset-x-0 -top-[40%] -bottom-[40%] opacity-[0.4] will-change-transform" />
        <div
          ref={auraRef}
          className="absolute inset-x-0 -top-[55%] -bottom-[55%] mix-blend-screen will-change-transform"
          style={{ background: AURA_BG }}
        />
        <div ref={glyphsRef} className="absolute inset-x-0 -top-[55%] -bottom-[55%] opacity-[0.45] will-change-transform">
          {GLYPHS.map((g, i) => (
            <svg
              key={i}
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className="absolute"
              style={{ left: g.left, top: g.top, width: g.size, height: g.size }}
            >
              <g stroke={g.stroke} strokeWidth="1" strokeLinecap="round" strokeLinejoin="round">
                {g.art}
              </g>
            </svg>
          ))}
        </div>
      </div>

      {/* the section rail — dots + labels + a vertical progress line (desktop) */}
      <nav
        aria-label="Mission sections"
        className="fixed right-5 top-1/2 z-40 hidden -translate-y-1/2 flex-col items-end gap-3.5 lg:flex"
      >
        <span aria-hidden="true" className="absolute bottom-2 right-[2.5px] top-2 w-px bg-[rgba(125,145,255,0.25)]" />
        <span
          ref={fillRef}
          aria-hidden="true"
          className="absolute bottom-2 right-[2.5px] top-2 w-px origin-top bg-gradient-to-b from-cyan-300 to-violet-500 will-change-transform"
          style={{ transform: "scaleY(0)" }}
        />
        {SECTIONS.map((s, i) => {
          const on = i === active;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => jumpTo(i)}
              aria-current={on ? "true" : undefined}
              aria-label={`jump to ${s.label.toLowerCase()} section`}
              className="group flex h-4 items-center justify-end gap-2.5"
            >
              <span
                className={`font-mono text-[9px] uppercase tracking-[0.22em] transition-colors duration-200 ${
                  on ? "text-cyan-300" : "text-faint opacity-50 group-hover:opacity-100"
                }`}
              >
                {s.label}
              </span>
              <span className="relative flex h-1.5 w-1.5 items-center justify-center">
                {/* the glow halo — opacity-only */}
                <span
                  aria-hidden="true"
                  className={`absolute inset-0 scale-[1.9] rounded-full bg-cyan-400 blur-[3px] transition-opacity duration-300 ${
                    on ? "opacity-70" : "opacity-0"
                  }`}
                />
                <span
                  className={`h-1.5 w-1.5 rounded-full transition-transform duration-300 ease-reveal ${
                    on ? "scale-[1.9] bg-cyan-300" : "scale-100 bg-dim/70 group-hover:bg-dim"
                  }`}
                />
              </span>
            </button>
          );
        })}
      </nav>
    </>
  );
}

/* ── the sections — memoized so rail state changes never re-render the tree ─ */
const Sections = memo(function Sections() {
  return (
    <main className="bg-void min-h-screen">
      <div id="s-hero" data-lm="">
        <Hero />
      </div>
      <div id="s-numbers" data-lm="">
        <StatsBand />
      </div>
      <div id="s-how" data-lm="">
        <HowItWorks />
      </div>
      <div id="s-pipeline" data-lm="">
        <Architecture />
      </div>
      <div id="s-proof" data-lm="">
        <AntiWrapper />
      </div>
      <div id="s-agents" data-lm="">
        <Swarm />
      </div>
      <div id="s-launch" data-lm="">
        <CTA />
      </div>
    </main>
  );
});

export default function Home() {
  return (
    <>
      <a
        href="#how"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] mono text-[12px] px-3 py-2 rounded bg-panel border border-subline text-ink"
      >
        skip to content
      </a>
      <ScrollFX />
      <Nav />
      <Sections />
      <SiteFooter />
    </>
  );
}
