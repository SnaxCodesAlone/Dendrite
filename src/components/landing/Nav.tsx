"use client";

/* ============================================================================
 * Nav — the glass ops rail pinned over the hero.
 *
 * Backdrop blur on #05070F, a 1px gradient hairline along the bottom edge,
 * the synapse glyph + wordmark (the wordmark ignites into drifting gradient
 * ink on hover), links with an animated underline, and the magnetic "Launch"
 * pill. The route-aware link carries a cyan glow while the console is open.
 * ========================================================================== */

import Link from "next/link";
import { usePathname } from "next/navigation";
import Magnetic from "../ui/Magnetic";

const LINKS = [
  { href: "#how", label: "How it works" },
  { href: "#architecture", label: "The swarm" },
  { href: "#receipts", label: "Receipts" },
  { href: "/app/DEN-4721", label: "Live demo", routePrefix: "/app" },
];

export default function Nav() {
  const pathname = usePathname();

  return (
    <nav className="fixed top-0 inset-x-0 z-50">
      {/* the glass rail — blur + gradient hairline */}
      <div className="relative bg-[#05070F]/70 backdrop-blur-xl">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-cyan-400/30 to-transparent"
        />
        <div className="max-w-[1200px] mx-auto px-6 sm:px-8 h-16 flex items-center justify-between gap-4">
          {/* the mark + wordmark */}
          <Link href="/" className="flex items-center gap-2.5 group shrink-0" aria-label="Dendrite home">
            <RadarMark className="w-6 h-6" />
            <span className="relative mono text-sm font-semibold tracking-[0.22em] select-none">
              <span className="text-ink/85 transition-opacity duration-300 group-hover:opacity-0">
                DENDRITE
              </span>
              <span
                aria-hidden="true"
                className="grad-text animate-gradShift absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
              >
                DENDRITE
              </span>
            </span>
          </Link>

          {/* links — underline sweeps in from the left */}
          <div className="hidden md:flex items-center gap-7">
            {LINKS.map((l) => {
              const active = l.routePrefix != null && pathname != null && pathname.startsWith(l.routePrefix);
              return l.href.startsWith("/") ? (
                <Link
                  key={l.href}
                  href={l.href}
                  className={`relative text-sm transition-colors duration-200 after:absolute after:left-0 after:-bottom-1.5 after:h-px after:w-full after:origin-left after:scale-x-0 after:bg-gradient-to-r after:from-cyan-400 after:to-violet-500 after:transition-transform after:duration-200 ${
                    active
                      ? "text-ink after:scale-x-100 drop-shadow-[0_0_10px_rgba(34,211,238,0.45)]"
                      : "text-dim hover:text-ink hover:after:scale-x-100"
                  }`}
                >
                  {l.label}
                </Link>
              ) : (
                <a
                  key={l.href}
                  href={l.href}
                  className="relative text-sm text-dim hover:text-ink transition-colors duration-200 after:absolute after:left-0 after:-bottom-1.5 after:h-px after:w-full after:origin-left after:scale-x-0 after:bg-gradient-to-r after:from-cyan-400 after:to-violet-500 after:transition-transform after:duration-200 hover:after:scale-x-100"
                >
                  {l.label}
                </a>
              );
            })}
          </div>

          {/* status + the Launch pill */}
          <div className="flex items-center gap-4 shrink-0">
            <span className="hidden lg:flex items-center gap-2 hud-label">
              <span className="status-dot text-lime-400" style={{ width: 7, height: 7 }} aria-hidden="true" />
              8 agents online
            </span>
            <Magnetic strength={5} radius={80}>
              <Link
                href="/app/new"
                className="inline-flex items-center gap-1.5 rounded-full px-5 py-1.5 text-sm font-semibold text-[#04070D] bg-gradient-to-r from-cyan-300 via-cyan-400 to-cyan-500 border border-cyan-400/60 shadow-[0_0_20px_rgba(34,211,238,0.32)] hover:shadow-[0_0_34px_rgba(34,211,238,0.55)] transition-shadow duration-200"
              >
                Launch
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="M5 12h14m0 0l-6-6m6 6l-6 6"
                    stroke="currentColor"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </Link>
            </Magnetic>
          </div>
        </div>
      </div>
    </nav>
  );
}

/** The synapse glyph — a central node with signal links radiating to satellites. */
export function RadarMark({ className = "w-6 h-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={`${className} transition-transform duration-300 group-hover:rotate-90`} aria-hidden="true">
      <g stroke="rgba(125,145,255,0.55)" strokeWidth="1">
        <line x1="12" y1="12" x2="4.8" y2="6.6" />
        <line x1="12" y1="12" x2="19.6" y2="7" />
        <line x1="12" y1="12" x2="5.2" y2="17.6" />
        <line x1="12" y1="12" x2="19.8" y2="16.4" />
      </g>
      <circle cx="4.8" cy="6.6" r="1.5" fill="#8B5CF6" opacity="0.9" />
      <circle cx="19.6" cy="7" r="1.5" fill="#8B5CF6" opacity="0.75" />
      <circle cx="5.2" cy="17.6" r="1.5" fill="#22D3EE" opacity="0.85" />
      <circle cx="19.8" cy="16.4" r="1.5" fill="#A3E635" opacity="0.9" />
      <circle cx="12" cy="12" r="2.3" fill="#22D3EE" className="drop-shadow-[0_0_4px_rgba(34,211,238,0.9)]" />
      <circle cx="12" cy="12" r="4.4" stroke="#22D3EE" strokeWidth="0.8" opacity="0.35" />
    </svg>
  );
}
