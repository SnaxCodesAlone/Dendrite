"use client";

/**
 * Mission Control — the teacher's home.
 * Every scan ("room") the teacher has open: the live demo plus the rooms
 * they built themselves. Building a room happens in the Room Builder —
 * curated kits or a custom one authored by the teacher.
 */
import { useCallback, useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import type { RoomCard } from "@/lib/types/console";
import Tilt from "@/components/ui/Tilt";
import Magnetic from "@/components/ui/Magnetic";
import ProgressRing from "@/components/ui/ProgressRing";
import Reveal from "@/components/ui/Reveal";
import Ticker from "@/components/ui/Ticker";

export default function MissionControl() {
  const [rooms, setRooms] = useState<RoomCard[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [shareRoom, setShareRoom] = useState<RoomCard | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/scan", { cache: "no-store" });
      if (r.ok) setRooms((await r.json()).rooms);
    } catch {
      /* transient — next poll retries */
    }
  }, []);

  useEffect(() => {
    void load();
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 5000);
    return () => clearInterval(t);
  }, [load]);

  // N opens the room builder — the teacher's fastest path
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "n" && document.activeElement === document.body) {
        e.preventDefault();
        window.location.href = "/app/new";
      }
      if (e.key === "Escape") setShareRoom(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function closeRoom_(code: string) {
    setBusy(true);
    try {
      await fetch(`/api/scan/${code}/close`, { method: "POST" });
      await load();
    } finally {
      setBusy(false);
    }
  }

  function copyJoin(room: RoomCard) {
    const url = `${window.location.origin}/join/${room.code}`;
    void navigator.clipboard?.writeText(url).then(() => {
      setCopied(room.code);
      setTimeout(() => setCopied(null), 1600);
    });
  }

  const demo = rooms?.find((r) => r.isDemo);
  const mine = rooms?.filter((r) => !r.isDemo) ?? [];
  const origin = typeof window !== "undefined" ? window.location.origin : "";

  return (
    <main className="min-h-screen bg-void text-ink relative">
      <h1 className="sr-only">Mission Control — your scans</h1>
      <header className="glass-nav sticky top-0 z-40 min-h-14 flex items-center">
        <div className="max-w-[1100px] mx-auto px-4 sm:px-6 w-full flex items-center justify-between gap-3 py-2">
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/" title="back to the landing page" className="mono text-[13px] font-medium tracking-[0.18em] shrink-0 hover:text-dim transition-colors">
              DENDRITE
            </Link>
            <span className="hidden sm:inline text-faint">/</span>
            <span className="hidden sm:inline mono text-[12px] text-dim">mission control</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden md:flex items-center gap-1.5 hud-label-sm mr-1">
              <span className="live-dot" />
              {rooms ? `${rooms.length} scan${rooms.length === 1 ? "" : "s"} open` : "connecting…"}
            </span>
            <Magnetic strength={5} radius={70}>
              <Link href="/app/new" className="btn-primary !py-2 !px-4 !text-[13px]">
                new scan
                <kbd className="hidden sm:inline-flex mono text-[10px] px-1.5 py-0.5 rounded border border-white/25 bg-white/10 ml-1">
                  N
                </kbd>
              </Link>
            </Magnetic>
          </div>
        </div>
      </header>

      <div className="relative max-w-[1100px] mx-auto px-4 sm:px-6 py-8 sm:py-14">
        {/* headline block — staggered entrance */}
        <Reveal staggerMs={90}>
          <p className="hud-label mb-3 flex items-center gap-2">
            <span className="live-dot flat" />
            teacher · mission control
          </p>
          <h2 className="font-display font-semibold text-3xl sm:text-[44px] leading-[1.06] tracking-[-0.02em] max-w-[720px] text-balance">
            Build the room, put the <span className="grad-text animate-gradShift">code on the board</span>.
            <span className="serif-accent text-signal glow-signal"> The class does the rest.</span>
          </h2>
          <p className="text-dim mt-4 max-w-[560px] leading-relaxed text-[15px]">
            Pick a curated mission kit — or write your own items with the wrong answers you expect,
            labeled. Students join from any device; eight agents diagnose every submission live.
          </p>
        </Reveal>

        {/* build-a-room hero card — the front door of the product */}
        <Reveal delay={120} className="mt-10 block">
          <Tilt className="block">
            <Link
              href="/app/new"
              className="group panel hud-corners glow-line sheen relative block p-5 sm:p-6 border-dashed hover:border-strongline"
            >
              <div className="aurora" aria-hidden="true" />
              <div className="relative flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5 mb-3">
                    <span className="mono text-[10px] px-2 py-0.5 rounded bg-accent/10 text-accent border border-accent/30">
                      ROOM BUILDER
                    </span>
                    <span className="mono text-[10px] text-faint">3 curated kits · or build your own · 60 seconds</span>
                  </div>
                  <h3 className="font-display font-semibold text-2xl leading-tight">
                    Open a room for this class
                    <span className="text-faint group-hover:text-dim transition-colors"> — fractions, integers, or your own kit.</span>
                  </h3>
                  <p className="text-dim text-[14px] mt-1.5 leading-relaxed max-w-[520px]">
                    Name the class, choose what it scans, get a join code + QR. Custom kits carry
                    your own questions and your own labeled distractors — the full pipeline runs on them.
                  </p>
                </div>
                <Magnetic strength={5} radius={80} className="shrink-0">
                  <span className="btn-primary !py-2.5 !px-5 !text-[14px] group-hover:translate-y-[-2px] transition-transform inline-flex">
                    new scan <span aria-hidden="true">→</span>
                  </span>
                </Magnetic>
              </div>
            </Link>
          </Tilt>
        </Reveal>

        {/* demo room — always first, always alive */}
        {demo && (
          <Reveal delay={220} className="mt-4 block">
            <Tilt className="block">
              <Link
                href={`/app/${demo.code}`}
                className="group panel hud-corners glow-line sheen relative block p-5 sm:p-6 hover:border-strongline"
              >
                <div className="relative flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2.5 mb-3">
                      <span className="mono text-[10px] px-2 py-0.5 rounded bg-signal/10 text-signal border border-signal/30 flex items-center gap-1.5">
                        <span className="status-dot" style={{ color: "#A3E635" }} />
                        LIVE DEMO
                      </span>
                      <span className="mono text-[10px] text-faint">
                        28 seeded students · replays on open · full pipeline
                      </span>
                    </div>
                    <h3 className="font-display font-semibold text-2xl leading-tight">
                      Room 214 — the full walkthrough
                    </h3>
                    <p className="text-dim text-[14px] mt-1.5 leading-relaxed max-w-[520px]">
                      Watch a real class scan stream through the agents: storms form, plans
                      write themselves, the map heals on re-measure. Judges: start here.
                    </p>
                  </div>
                  <div className="flex items-center gap-5 shrink-0">
                    <div className="hidden sm:block">
                      <p className="mono text-[10px] text-faint mb-1.5 text-center">students</p>
                      <ProgressRing
                        value={Math.round((demo.students / demo.seats) * 100)}
                        size={72}
                        stroke={6}
                        accent={demo.status === "streaming" ? "lime" : "cyan"}
                        label={
                          <span className="mono text-[12px] text-ink tabular">
                            <Ticker value={demo.students} duration={900} />/{demo.seats}
                          </span>
                        }
                      />
                    </div>
                    <span className="btn-ghost !px-4 !py-2 !text-[13px] group-hover:!text-ink">
                      enter console <span aria-hidden="true">→</span>
                    </span>
                  </div>
                </div>
                <div className="relative flex flex-wrap gap-x-6 gap-y-2 mt-5 pt-4 border-t border-subline">
                  {(demo.status === "streaming"
                    ? ["scan streaming", `wave ${demo.wave}`, `${demo.storms} storms live`]
                    : ["scan complete", `wave ${demo.wave}`, `${demo.storms} storms mapped`]
                  ).map((s) => (
                    <span key={s} className="mono text-[11px] text-faint flex items-center gap-1.5">
                      <span className={demo.status === "streaming" ? "live-dot flat" : "w-1.5 h-1.5 rounded-full bg-faint/60"} />
                      {s}
                    </span>
                  ))}
                </div>
              </Link>
            </Tilt>
          </Reveal>
        )}

        {/* your rooms */}
        <div className="flex items-end justify-between mt-12 mb-4">
          <p className="hud-label">your scans</p>
          {mine.length > 0 && <p className="mono text-[10px] text-faint">students join at {origin && origin !== "" ? `${origin.replace(/^https?:\/\//, "")}/join/…` : "/join/…"}</p>}
        </div>

        {rooms === null && (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="panel p-4 h-[168px] animate-pulse" style={{ animationDelay: `${i * 120}ms` }} />
            ))}
          </div>
        )}

        {/* no active scans of your own — the standby panel */}
        {rooms !== null && mine.length === 0 && (
          <div className="relative panel hud-corners border-dashed overflow-hidden p-8 sm:p-12">
            <div className="aurora" aria-hidden="true" />
            {/* the idle radar — sweeping while nothing is live */}
            <div aria-hidden="true" className="absolute -right-12 -top-12 w-60 h-60 opacity-50 pointer-events-none">
              <div className="absolute inset-0 rounded-full border border-subline" />
              <div className="absolute inset-6 rounded-full border border-subline" />
              <div className="absolute inset-12 rounded-full border border-subline" />
              <div className="radar-sweep absolute inset-0 rounded-full" />
              <div className="absolute inset-0 flex items-center justify-center">
                <span
                  className="block w-1.5 h-1.5 rounded-full bg-cyan-300 shadow-glow-cyan animate-orbit"
                  style={{ "--orbit-r": "96px" } as CSSProperties}
                />
              </div>
            </div>
            <div className="relative max-w-[520px]">
              <p className="hud-label mb-3 flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-faint/70" />
                status · standby
              </p>
              <h3 className="font-display font-semibold text-2xl sm:text-3xl leading-tight">
                No active scans<span className="serif-accent text-signal">.</span>
              </h3>
              <p className="text-dim text-[14px] mt-3 leading-relaxed">
                The board is dark and the room is quiet. Open a scan — name the class, choose the
                kit, put the code up. Your rooms land here with live codes, seats, and storms.
              </p>
              <div className="flex flex-wrap items-center gap-3 mt-6">
                <Magnetic>
                  <Link href="/app/new" className="btn-primary">
                    new scan <span aria-hidden="true">→</span>
                  </Link>
                </Magnetic>
                <p className="mono text-[11px] text-faint">
                  or press <kbd className="mono text-[10px] px-1.5 py-0.5 rounded border border-subline bg-inset text-dim">N</kbd> anywhere
                </p>
              </div>
            </div>
          </div>
        )}

        {mine.length > 0 && (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {mine.map((room, i) => {
              const live = room.status === "streaming" || room.status === "live";
              return (
                <Reveal key={room.code} delay={i * 70} className="h-full">
                  <Tilt className="h-full" max={5}>
                    <div className="panel glow-line sheen relative p-4 flex flex-col h-full hover:border-strongline transition-colors">
                      <div className="flex items-start justify-between gap-2 mb-3">
                        <div className="min-w-0">
                          <p className="font-medium text-[16px] leading-snug truncate">{room.className}</p>
                          <p className="mono text-[10px] text-faint mt-0.5 truncate">{room.topic}</p>
                        </div>
                        <span
                          className={`mono text-[10px] px-2 py-0.5 rounded border shrink-0 flex items-center gap-1.5 ${
                            live ? "bg-signal/10 text-signal border-signal/30" : "bg-ok/10 text-ok border-ok/30"
                          }`}
                        >
                          {live ? (
                            <span className="status-dot" style={{ color: "#A3E635" }} />
                          ) : (
                            <span className="w-1.5 h-1.5 rounded-full bg-faint/60" />
                          )}
                          {room.status === "streaming" ? "STREAMING" : room.status === "live" ? "LIVE" : "COMPLETE"}
                        </span>
                      </div>
                      {/* kit badge — what this room scans */}
                      <p className="mono text-[10px] text-faint mb-3 flex items-center gap-1.5 min-w-0">
                        <span className={room.kit.isCustom ? "text-signal" : "text-accent"}>{room.kit.isCustom ? "✎" : "◈"}</span>
                        <span className="truncate">{room.kit.name} · {room.kit.itemCount} items</span>
                      </p>
                      <div className="flex items-baseline justify-between mb-3">
                        <p className="mono text-[15px] font-medium tracking-[0.08em] text-accent glow-accent">{room.code}</p>
                        <p className="mono text-[11px] text-faint tabular">
                          {room.students}/{room.seats} joined
                          {room.liveStudents > 0 && <span className="text-signal"> · {room.liveStudents} live</span>}
                        </p>
                      </div>
                      <div className="h-1 rounded bg-inset overflow-hidden mb-4">
                        <div
                          className="h-full rounded bg-gradient-to-r from-accent to-signal origin-left transition-transform duration-500 ease-out"
                          style={{ transform: `scaleX(${Math.min(1, room.students / room.seats)})` }}
                        />
                      </div>
                      <div className="flex items-center gap-1.5 mt-auto">
                      <Link href={`/app/${room.code}`} className="btn-ghost flex-1 justify-center !py-2 !text-[13px]">
                        open console
                      </Link>
                      <button
                        onClick={() => copyJoin(room)}
                        title="copy the join link"
                        aria-label={`Copy join link for ${room.code}`}
                        className="mono text-[11px] px-2.5 py-2 rounded border border-subline text-dim hover:text-ink hover:border-strongline transition-colors"
                      >
                        {copied === room.code ? "copied ✓" : "link"}
                      </button>
                      <button
                        onClick={() => setShareRoom(room)}
                        title="show QR"
                        aria-label={`Show QR for ${room.code}`}
                        className="mono text-[11px] px-2.5 py-2 rounded border border-subline text-dim hover:text-ink hover:border-strongline transition-colors"
                      >
                        qr
                      </button>
                      <button
                        onClick={() => !busy && closeRoom_(room.code)}
                        disabled={busy}
                        title="close this scan"
                        aria-label={`Close scan ${room.code}`}
                        className="mono text-[11px] px-2.5 py-2 rounded border border-subline text-faint hover:text-bad hover:border-bad/40 transition-colors disabled:opacity-40"
                      >
                        ✕
                      </button>
                      </div>
                    </div>
                  </Tilt>
                </Reveal>
              );
            })}
          </div>
        )}

        {/* share QR modal */}
        {shareRoom && (
          <div
            className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-void/80 backdrop-blur-sm p-4"
            onClick={() => setShareRoom(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`Join scan ${shareRoom.code}`}
              className="modal-panel panel hud-corners p-6 max-w-sm w-full"
              onClick={(e) => e.stopPropagation()}
            >
              <p className="hud-label mb-1.5">share {shareRoom.code}</p>
              <h3 className="font-display font-semibold text-xl mb-4">
                Students scan or type the code
              </h3>
              <div className="inset p-4 flex justify-center">
                <QRCodeSVG value={`${origin}/join/${shareRoom.code}`} size={180} bgColor="#08090A" fgColor="#F5F6F8" level="M" />
              </div>
              <p className="mono text-[12px] text-signal text-center tracking-[0.14em] font-medium mt-4 text-lg">
                {shareRoom.code}
              </p>
              <p className="mono text-[11px] text-dim mt-2 text-center break-all">{origin}/join/{shareRoom.code}</p>
              <p className="mono text-[10px] text-faint mt-1 text-center">
                {shareRoom.kit.name} · {shareRoom.kit.itemCount} items · ~{shareRoom.kit.minutes} min
              </p>
              <button onClick={() => setShareRoom(null)} className="btn-ghost w-full justify-center mt-5">
                close
              </button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
