import Link from "next/link";
import Reveal from "../ui/Reveal";
import Magnetic from "../ui/Magnetic";
import { RadarMark } from "./Nav";
import { Ticker } from "./Hero";

/**
 * CTA — the closing ask: launch a scan of your own (Magnetic primary →
 * /app/new), or step into the live demo as a student. SiteFooter rides
 * below it, carrying the CookieFilled × SnaxCodes watermark and the suite
 * status line.
 */
export default function CTA() {
  return (
    <section className="relative border-t border-subline bg-raised overflow-hidden">
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(900px 460px at 50% 58%, rgba(110,123,242,0.10), rgba(110,123,242,0.04) 45%, transparent 78%)",
        }}
      />
      <div className="relative max-w-[1200px] mx-auto px-6 sm:px-8 py-24 sm:py-32 text-center">
        <Reveal>
          <p className="section-index mb-6">[06] · TAKE THE CONSOLE</p>
          <h2 className="mx-auto max-w-[18ch] font-display font-extrabold text-[42px] sm:text-[64px] lg:text-[76px] leading-[1.03] tracking-[-0.03em]">
            <span className="grad-text animate-gradShift">
              See what your class is really thinking.
            </span>
          </h2>
          <p className="mt-6 text-dim max-w-[52ch] mx-auto leading-relaxed">
            Open a room, put the code on the board, and watch the storms surface as
            they type. Your first reteach plan is minutes away.
          </p>
          <p className="mono mt-8 flex items-center justify-center gap-2.5 text-[11px] uppercase tracking-[0.18em] text-faint">
            <span className="live-dot inline-block" />
            demo scan DEN-4721 · live in the console now
          </p>
          <div className="mt-9 flex flex-col items-center justify-center gap-7">
            <Magnetic strength={7} radius={110}>
              <Link href="/app/new" className="btn-primary px-7 py-3.5 text-[16px]">
                launch your first scan →
              </Link>
            </Magnetic>
            <Link
              href="/join/DEN-4721"
              className="mono text-[12px] tracking-[0.04em] text-dim underline decoration-subline underline-offset-4 transition-colors duration-200 hover:text-accent hover:decoration-strongline"
            >
              or join the live demo scan as a student →
            </Link>
          </div>
          <div className="mt-10 flex flex-wrap items-center justify-center gap-2.5">
            {["8 items", "no accounts", "works on any device"].map((c) => (
              <span
                key={c}
                className="chip flex items-center border border-subtle bg-panel rounded-full px-3.5 py-1.5"
              >
                <span className="mono text-[11px] text-dim">{c}</span>
              </span>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}

export function SiteFooter() {
  return (
    <>
      <Ticker />
      <footer className="border-t border-subline bg-void" data-team="CookieFilled × SnaxCodes">
        <div className="max-w-[1200px] mx-auto px-6 sm:px-8 py-12">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
            <div className="flex items-center gap-2.5">
              <RadarMark className="w-5 h-5" />
              <span className="mono text-sm font-medium tracking-[0.18em]">DENDRITE</span>
            </div>
            <div className="flex flex-wrap gap-x-8 gap-y-2 text-sm text-dim">
              <Link href="/app" className="hover:text-ink hover:underline underline-offset-4 decoration-subline hover:decoration-strongline transition-colors">Console</Link>
              <Link href="/join/DEN-4721" className="hover:text-ink hover:underline underline-offset-4 decoration-subline hover:decoration-strongline transition-colors">Student scan</Link>
              <a href="#architecture" className="hover:text-ink hover:underline underline-offset-4 decoration-subline hover:decoration-strongline transition-colors">Architecture</a>
              <a href="#receipts" className="hover:text-ink hover:underline underline-offset-4 decoration-subline hover:decoration-strongline transition-colors">Receipts</a>
            </div>
          </div>
          <div className="mt-8 pt-6 border-t border-subline flex flex-col sm:flex-row justify-between gap-3">
            <p className="hud-label">© 2026 · dendrite · forgehacks december · cf × sx</p>
            <p className="hud-label flex items-center gap-2">
              <span className="live-dot" /> all agents operational · 74 tests green
            </p>
          </div>
        </div>
      </footer>
    </>
  );
}
