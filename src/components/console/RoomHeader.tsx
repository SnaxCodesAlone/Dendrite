"use client";

/**
 * Room header — the console's HUD command rail: scan identity (room code
 * in a glowing mono chip with pulse ring, class · topic, mission clock),
 * stream status, and the teacher's action row with hover glows. The
 * AblationSwitch reads CORE-ONLY MODE state (Snap.ablated): storms and
 * plans are suppressed while raw scores keep streaming.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import type { Snap } from "@/lib/types/console";
import AblationSwitch from "@/components/ui/AblationSwitch";
import Ticker from "@/components/ui/Ticker";

/** scoped pulse ring for the room-code chip (globals.css is owned elsewhere) */
const RING_CSS = `
@keyframes rh-ring {
  0% { transform: scale(1); opacity: .5; }
  70%, 100% { transform: scale(1.22); opacity: 0; }
}
.rh-ring { animation: rh-ring 2.6s ease-out infinite; }
@media (prefers-reduced-motion: reduce) { .rh-ring { animation: none; opacity: .18; } }
`;

/** action chip base — tone + hover glow come from the per-action classes;
    the invisible ::after pads every chip out to a ≥44px touch hit area
    without touching the visual density of the rail */
const BTN =
  "chip mono text-[11px] leading-none px-2.5 py-2 rounded-md border whitespace-nowrap shrink-0 " +
  "relative after:absolute after:content-[''] after:-inset-y-2 after:inset-x-0 " +
  "motion-safe:transition-[color,border-color,background-color,box-shadow] motion-safe:duration-200";

/** mission clock — time since the scan opened, ticking once a second */
function MissionClock({ createdAt }: { createdAt: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const s = Math.max(0, Math.floor((now - createdAt) / 1000));
  const p = (n: number) => String(n).padStart(2, "0");
  const h = Math.floor(s / 3600);
  return (
    <span
      className="mono text-[11px] text-faint tabular shrink-0"
      title="Mission clock — time since this scan opened"
    >
      T+{h > 0 ? `${p(h)}:` : ""}
      {p(Math.floor((s % 3600) / 60))}:{p(s % 60)}
    </span>
  );
}

export default function RoomHeader({
  snap,
  sseUp,
  busy,
  healed,
  pdfBusy,
  onAblate,
  onRemeasure,
  onReplay,
  onQr,
  onPdf,
  onAugment,
  onPalette,
  onProjector,
  onClose,
}: {
  snap: Snap | null;
  sseUp: boolean;
  busy: string | null;
  healed: boolean;
  pdfBusy: boolean;
  onAblate: () => void;
  onRemeasure: () => void;
  onReplay: () => void;
  onQr: () => void;
  onPdf: () => void;
  onAugment: () => void;
  onPalette: () => void;
  onProjector: () => void;
  onClose?: () => void;
}) {
  // the scan's phase badge — same states as the console, HUD-tinted
  const status = snap
    ? snap.wave === 2
      ? { text: "WAVE 2 · RE-MEASURE", cls: "text-cyan-300 border-cyan-400/30 bg-cyan-400/10" }
      : snap.status === "complete"
      ? { text: "SCAN COMPLETE", cls: "text-lime-300 border-lime-400/30 bg-lime-400/10" }
      : snap.replaying && snap.totalExpected
      ? {
          text: `REPLAY ${Math.min(snap.metrics.students, snap.totalExpected)}/${snap.totalExpected}`,
          cls: "text-cyan-300 border-cyan-400/30 bg-cyan-400/10",
        }
      : snap.students.length === 0
      ? { text: "AWAITING STUDENTS", cls: "text-amber-300 border-amber-400/30 bg-amber-400/10" }
      : { text: "LIVE", cls: "text-lime-300 border-lime-400/30 bg-lime-400/10" }
    : null;

  return (
    <header className="glass-nav sticky top-0 z-40 shrink-0">
      <style>{RING_CSS}</style>
      <div className="max-w-[1680px] mx-auto px-3 sm:px-4 w-full min-h-[56px] flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-2">
        {/* ── identity cluster ─────────────────────────────────────────── */}
        <div className="flex items-center gap-x-3 gap-y-1 min-w-0">
          <Link
            href="/"
            title="Landing page"
            className="mono text-[12px] font-semibold tracking-[0.22em] text-dim hover:text-cyan-300 motion-safe:transition-colors motion-safe:duration-200 shrink-0"
          >
            DENDRITE
          </Link>
          <span className="hidden sm:block w-px h-4 bg-strongline shrink-0" aria-hidden="true" />
          <Link
            href="/app"
            className="hidden sm:inline mono text-[11px] uppercase tracking-[0.14em] text-faint hover:text-ink motion-safe:transition-colors motion-safe:duration-200 shrink-0"
          >
            scans
          </Link>
          <span className="hidden sm:block w-px h-4 bg-strongline shrink-0" aria-hidden="true" />

          {snap ? (
            <>
              {/* the room code — glowing mono chip with a pulse ring */}
              <span
                className="relative inline-flex mono text-[13px] font-semibold tracking-[0.14em] text-cyan-200 neon-text px-3 py-1 rounded-md border border-cyan-400/30 bg-cyan-400/5 shrink-0"
                title="Room code — students join with this"
              >
                <span
                  className="rh-ring pointer-events-none absolute inset-0 rounded-md border border-cyan-300/60"
                  aria-hidden="true"
                />
                {snap.code}
              </span>

              <span className="hidden md:flex items-baseline gap-2 min-w-0">
                <span className="mono text-[12px] text-dim truncate max-w-[24vw]">
                  {snap.className}
                </span>
                {snap.topic && (
                  <span className="hidden xl:inline mono text-[11px] text-faint truncate max-w-[18vw]">
                    · {snap.topic}
                  </span>
                )}
              </span>

              <span
                className={`mono text-[10px] leading-none px-2.5 py-[5px] rounded-md border whitespace-nowrap shrink-0 ${
                  healed ? "heal-badge " : ""
                }${status?.cls ?? ""}`}
              >
                {status?.text}
              </span>

              <span
                className="hidden 2xl:inline mono text-[10px] leading-none px-2.5 py-[4px] rounded-md bg-inset border border-subline text-faint truncate max-w-[220px]"
                title={`${snap.kit.name} · ${snap.kit.itemCount} items · ~${snap.kit.minutes} min`}
              >
                {snap.kit.isCustom ? "✎ " : "◈ "}
                {snap.kit.name}
              </span>

              <MissionClock createdAt={snap.createdAt} />
            </>
          ) : (
            <span className="mono text-[12px] text-faint">
              linking console<span className="boot-cursor ml-1" aria-hidden="true" />
            </span>
          )}
        </div>

        {/* ── action cluster ───────────────────────────────────────────── */}
        <div className="flex items-center gap-2 ml-auto">
          {snap && (
            <span className="hidden md:flex items-center gap-1.5 mono text-[10px] uppercase tracking-[0.16em] text-dim shrink-0">
              <Ticker value={snap.metrics.students} className="text-ink font-semibold tabular" />
              <span className="text-faint">aboard</span>
              {snap.liveCount > 0 && <span className="text-lime-300">· {snap.liveCount} live</span>}
            </span>
          )}

          {/* stream health — the SSE live dot (label stays for screen
              readers even when it's visually hidden on narrow rails) */}
          <span
            className={`flex items-center gap-1.5 mono text-[10px] uppercase tracking-[0.16em] shrink-0 ${
              sseUp ? "text-lime-300" : "text-amber-300"
            }`}
            title={sseUp ? "Live stream connected" : "Stream down — reconnecting"}
          >
            <span
              className={`status-dot ${sseUp ? "" : "animate-tick"}`}
              style={{ color: sseUp ? "#A3E635" : "#F59E0B" }}
              aria-hidden="true"
            />
            <span className="sr-only sm:not-sr-only">{sseUp ? "stream live" : "reconnecting"}</span>
          </span>

          {/* CORE-ONLY MODE — the depth control (Snap.ablated) */}
          <span
            className="hidden sm:flex items-center gap-2 shrink-0"
            title={
              snap?.ablated
                ? "CORE-ONLY MODE — storms and reteach plans suppressed; raw scores keep streaming. Flip to restore."
                : "Flip to CORE-ONLY MODE — suppress storms and plans; raw scores keep streaming"
            }
          >
            <span
              className={`mono text-[10px] uppercase tracking-[0.16em] ${
                snap?.ablated ? "text-amber-300" : "text-faint"
              }`}
            >
              core-only
            </span>
            <AblationSwitch
              size="sm"
              off={!!snap?.ablated}
              busy={busy === "ablate"}
              onToggle={onAblate}
            />
          </span>

          {snap?.isDemo && (
            <>
              <button
                onClick={onRemeasure}
                disabled={snap?.replaying}
                className={`${BTN} border-cyan-400/40 bg-cyan-400/10 text-cyan-300 hover:border-cyan-300/70 hover:shadow-glow-cyan disabled:opacity-40 disabled:cursor-not-allowed`}
                title="Run the one-week-later re-scan with parallel forms"
              >
                {busy === "remeasure" ? "…" : "↻ re-measure"}
              </button>
              <button
                onClick={onReplay}
                className={`${BTN} border-strongline text-dim hover:text-ink hover:border-strongline hover:shadow-glow-cyan`}
                title="Replay the demo scan from the first student"
              >
                ↺ replay
              </button>
            </>
          )}

          <button
            onClick={onProjector}
            aria-label="Projector mode — the classroom big screen"
            className={`${BTN} border-cyan-400/40 bg-cyan-400/10 text-cyan-300 hover:border-cyan-300/70 hover:shadow-glow-cyan`}
            title="Projector mode — the classroom big screen (code + QR + live map)"
          >
            ⛶ <span className="hidden sm:inline">projector</span>
          </button>

          {/* the full mission analysis, typeset for the binder */}
          <button
            onClick={onPdf}
            disabled={!snap || pdfBusy}
            aria-label="Download the analysis report as a PDF"
            className={`${BTN} border-cyan-400/40 bg-cyan-400/10 text-cyan-300 hover:border-cyan-300/70 hover:shadow-glow-cyan disabled:opacity-40 disabled:cursor-not-allowed`}
            title="Download the full analysis — storms, reteach plans, roster — as a PDF"
          >
            ⬒ <span className="hidden sm:inline">{pdfBusy ? "building…" : "report pdf"}</span>
          </button>

          {/* the optional ai layer — bring your own key, or run deterministic-only */}
          <button
            onClick={onAugment}
            aria-label="Augment settings — optional AI layer"
            className={`${BTN} border-violet-400/40 bg-violet-400/10 text-violet-300 hover:border-violet-300/70 hover:shadow-[0_0_18px_rgba(139,92,246,0.4)]`}
            title="Augment — optional AI layer (bring your own Gemini or OpenAI key)"
          >
            ✦ <span className="hidden lg:inline">augment</span>
          </button>

          <button
            onClick={onQr}
            aria-label="Add students — show the join QR"
            className={`${BTN} border-[#5865E8] bg-[#5865E8] text-white hover:bg-[#4D59E0] hover:shadow-[0_0_20px_rgba(88,101,232,0.45)]`}
            title="Show the join QR — students scan and answer on their phones"
          >
            + add<span className="hidden sm:inline"> students</span>
          </button>

          <button
            onClick={onPalette}
            title="Command palette (⌘K)"
            aria-label="Open command palette"
            className={`${BTN} border-strongline text-dim hover:text-ink hover:border-strongline hover:shadow-glow-cyan`}
          >
            ⌘K
          </button>

          {snap && !snap.isDemo && onClose && (
            <button
              onClick={onClose}
              title="Close this room — students can no longer join"
              aria-label="Close room"
              className={`${BTN} border-strongline text-faint hover:text-rose-300 hover:border-rose-400/50 hover:shadow-glow-rose`}
            >
              ✕ <span className="hidden sm:inline">close room</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
