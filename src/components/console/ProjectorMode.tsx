"use client";

/**
 * Projector Mode — the classroom's big screen. Full-bleed cinematic: the 3D
 * knowledge map hero-sized behind a vignette, the room code huge in the
 * corner with its QR, huge tabular metrics along the bottom, and a rotating
 * readout of what the agents are doing. Click anywhere (or Esc, or the exit
 * chip) to leave — focus moves in on open and returns to the opener.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import type { Snap } from "@/lib/types/console";
import dynamic from "next/dynamic";
import MapLoader from "@/components/dashboard/MapLoader";

/** the 3D map — same contract, now WebGL for the big screen; MapLoader holds the panel while it downloads (A3) */
const Map3D = dynamic(() => import("@/components/dashboard/Map3D"), {
  ssr: false,
  loading: () => <MapLoader />,
});

export default function ProjectorMode({
  snap,
  onClose,
}: {
  snap: Snap;
  onClose: () => void;
}) {
  const [clock, setClock] = useState("--:--:--");
  const [tick, setTick] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const exitRef = useRef<HTMLButtonElement>(null);

  // the mission clock
  useEffect(() => {
    const t = setInterval(() => {
      setClock(new Date().toLocaleTimeString([], { hour12: false }));
      setTick((x) => x + 1);
    }, 1000);
    return () => clearInterval(t);
  }, []);

  // focus management: remember the opener, land focus in the dialog, and
  // hand it back on exit — however the mode is dismissed
  useEffect(() => {
    const prev = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    rootRef.current?.focus();
    return () => {
      prev?.focus();
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      // the dialog owns one control — keep Tab inside it
      if (e.key === "Tab") {
        e.preventDefault();
        exitRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const uptime = useMemo(() => {
    const s = Math.max(0, Math.floor((Date.now() - snap.createdAt) / 1000));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    return `${h > 0 ? `${h}h ` : ""}${m}m`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick]);

  const readout = useMemo(() => {
    const m = snap.metrics;
    const items = [
      `${m.students} scanned`,
      m.storms > 0 ? `${m.storms} misconception storm${m.storms === 1 ? "" : "s"} live` : "no storms yet",
      `${Math.round(m.accuracy * 100)}% accuracy`,
      `${m.detRatio}% deterministic`,
      `${m.reviewsScheduled} retrieval checks scheduled`,
      `${snap.kit.itemCount} items · ${snap.kit.name}`,
    ];
    if (snap.ablated) items.push("CORE-ONLY — diagnostic layer down, raw scores streaming");
    return items;
  }, [snap]);

  const line = readout[Math.floor(tick / 3) % readout.length];

  const big = [
    { label: "scanned", value: String(snap.metrics.students) },
    { label: "storms", value: String(snap.metrics.storms) },
    { label: "accuracy", value: `${Math.round(snap.metrics.accuracy * 100)}%` },
    { label: "retrieval queued", value: String(snap.metrics.reviewsScheduled) },
  ];

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      className="vignette fixed inset-0 z-[60] bg-void text-ink overflow-hidden cursor-pointer"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Projector view — press Escape or the exit button to leave"
    >
      {/* the hero — full-bleed 3D knowledge map */}
      <div className="absolute inset-0">
        <Map3D
          students={snap.students}
          storms={snap.storms}
          wave={snap.wave}
          skills={snap.kit.skills}
          scanning={snap.replaying || snap.status === "live"}
          onSelectStorm={() => onClose()}
          onSelectStudent={() => onClose()}
        />
      </div>

      {/* top-left — identity, minimal */}
      <div className="absolute top-0 left-0 p-6 sm:p-10 z-10 pointer-events-none [text-shadow:0_2px_12px_rgba(0,0,0,0.8)]">
        <p className="mono font-medium tracking-[0.28em] text-[13px] text-dim">DENDRITE</p>
        <p className="mono text-[11px] text-faint mt-1.5 hidden sm:block truncate max-w-[38vw]">
          {snap.className} · {snap.topic}
        </p>
        <p className="mono text-[11px] text-faint mt-1 tabular hidden md:block">{clock} · up {uptime}</p>
      </div>

      {/* top-right — the big room code + QR */}
      <div className="absolute top-0 right-0 p-6 sm:p-10 z-10 flex items-start gap-5 sm:gap-7 pointer-events-none">
        <div className="text-right hidden sm:block [text-shadow:0_2px_16px_rgba(0,0,0,0.85)]">
          <p className="hud-label mb-2">join the scan</p>
          <p
            className="mono grad-text neon-text animate-gradShift font-bold leading-none tracking-[0.05em] tabular"
            style={{ fontSize: "clamp(44px, 6vw, 84px)" }}
          >
            {snap.code}
          </p>
          <p className="mono text-[11px] text-faint mt-3">
            {origin.replace(/^https?:\/\//, "")}/join/{snap.code}
          </p>
        </div>
        <div
          className="p-2.5 rounded-xl bg-[#F5F6F8] shadow-[0_20px_50px_-16px_rgba(0,0,0,0.9)]"
          role="img"
          aria-label={`Join QR code — scan with a phone camera to open ${origin}/join/${snap.code}`}
        >
          <QRCodeSVG value={`${origin}/join/${snap.code}`} size={104} bgColor="#F5F6F8" fgColor="#05070F" level="M" />
        </div>
      </div>

      {/* bottom-left — huge metrics */}
      <div className="absolute bottom-0 left-0 p-6 sm:p-10 z-10 flex items-end gap-8 sm:gap-14 pointer-events-none [text-shadow:0_2px_16px_rgba(0,0,0,0.85)]">
        {big.map((b) => (
          <div key={b.label}>
            <p className="hud-label mb-1.5">{b.label}</p>
            {/* remounting on value change replays the countUp settle */}
            <p
              key={b.value}
              className="animate-countUp font-display font-bold leading-none tracking-display tabular text-ink"
              style={{ fontSize: "clamp(34px, 4.2vw, 64px)" }}
            >
              {b.value}
            </p>
          </div>
        ))}
      </div>

      {/* bottom-right — the rotating agent readout */}
      <div className="absolute bottom-0 right-0 p-6 sm:p-10 z-10 text-right pointer-events-none [text-shadow:0_2px_12px_rgba(0,0,0,0.8)]">
        <p className="mono text-[13px] text-dim max-w-[34vw] truncate" aria-live="off">
          <span className="text-signal" aria-hidden="true">▸</span> {line}
        </p>
        <p className="mono text-[11px] text-faint mt-1.5 flex items-center justify-end gap-2.5">
          <span className="truncate">
            {snap.wave === 2 ? "wave 2 · re-measure" : `wave ${snap.wave}`} ·{" "}
            {snap.status === "complete" ? "scan complete" : "scanning"}
          </span>
          <button
            ref={exitRef}
            onClick={onClose}
            aria-label="Exit projector mode"
            title="Exit projector mode"
            className="relative mono text-[10px] uppercase tracking-[0.16em] px-3 py-2 rounded-full border border-subline bg-panel/70 text-dim hover:text-ink hover:border-strongline pointer-events-auto motion-safe:transition-colors motion-safe:duration-200 after:absolute after:content-[''] after:-inset-2"
          >
            ✕ exit
          </button>
        </p>
      </div>
    </div>
  );
}
