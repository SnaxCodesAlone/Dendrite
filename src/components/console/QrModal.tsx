"use client";

/**
 * QR modal — how students join. The room code huge and glowing, the QR under
 * a scanning laser line, a copy-link button that morphs into a copied
 * state, and a phone preview of the student view. Focus-trapped, Esc closes,
 * focus returns to the opener however the modal is dismissed.
 */
import { useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import Magnetic from "@/components/ui/Magnetic";

/* the QR laser — a 2px gradient band sweeping the code on transform only */
const QR_CSS = `
@keyframes qr-laser {
  0%, 100% { transform: translateY(2px); }
  50% { transform: translateY(162px); }
}
@media (prefers-reduced-motion: no-preference) {
  .qr-laser { animation: qr-laser 3s cubic-bezier(0.45, 0, 0.55, 1) infinite; will-change: transform; }
}
@keyframes qr-pop { 0% { transform: scale(0.94); } 100% { transform: scale(1); } }
.qr-pop { animation: qr-pop 180ms var(--ease-spring); }
`;

const LinkIcon = (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
    <path d="M6.5 9.5 9.5 6.5" />
    <path d="M7.2 4.4 8.6 3a2.6 2.6 0 0 1 3.7 3.7l-1.4 1.4" />
    <path d="M8.8 11.6 7.4 13a2.6 2.6 0 0 1-3.7-3.7l1.4-1.4" />
  </svg>
);
const CheckIcon = (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
    <path d="M3 8.5 6.5 12 13 4.5" />
  </svg>
);

export default function QrModal({
  open,
  code,
  className,
  onClose,
}: {
  open: boolean;
  code: string;
  className?: string;
  onClose: () => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  // the parent re-renders on every SSE tick (fresh onClose identity each
  // render) — keep the effect keyed on `open` alone via an indirection ref
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    setCopied(false);
    const prev = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const panel = panelRef.current;
    // move focus in only if it isn't already inside the dialog
    if (panel && !panel.contains(document.activeElement)) {
      panel.querySelector("button")?.focus();
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onCloseRef.current();
      }
      if (e.key === "Tab" && panelRef.current) {
        const f = panelRef.current.querySelectorAll<HTMLElement>("button, [href], input, textarea");
        if (!f.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      prev?.focus(); // whoever opened the modal gets focus back
    };
  }, [open]);

  // copied-state timer never leaks across opens
  useEffect(() => () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
  }, []);

  if (!open || !code) return null;
  const joinUrl =
    typeof window !== "undefined" ? `${window.location.origin}/join/${code}` : `/join/${code}`;

  const copyLink = () => {
    void navigator.clipboard?.writeText(joinUrl);
    setCopied(true);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setCopied(false), 2200);
  };

  return (
    <div
      className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-void/80 backdrop-blur-md p-4"
      onClick={onClose}
    >
      <style>{QR_CSS}</style>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Add students — join the live scan"
        ref={panelRef}
        className="modal-panel glass-strong hud-corners rounded-xl p-6 max-w-lg w-full"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="grid gap-6 sm:grid-cols-[150px_minmax(0,1fr)] items-center">
          {/* phone preview — what the student sees */}
          <div className="order-2 sm:order-1 mx-auto animate-floatY" aria-hidden="true">
            <div className="w-[150px] rounded-[26px] border border-strongline bg-space-raised p-[6px] shadow-[0_24px_50px_-20px_rgba(0,0,0,0.8)]">
              <div className="rounded-[20px] bg-void overflow-hidden dotted-bg">
                <div className="flex justify-center pt-2 pb-1">
                  <span className="h-1 w-8 rounded-full bg-white/10" />
                </div>
                <div className="px-3 pb-4 pt-2 flex flex-col items-center gap-2">
                  <p className="mono text-[8px] tracking-[0.3em] text-faint">DENDRITE</p>
                  <p className="mono text-[13px] text-cyan-300 glow-accent tracking-[0.08em]">{code}</p>
                  <div className="w-full rounded border border-subline bg-inset px-2 py-1 mono text-[8px] text-dim flex items-center">
                    your name
                    <span className="ml-1 inline-block w-[3px] h-[9px] bg-cyan-300 animate-tick" />
                  </div>
                  <div className="w-full rounded bg-cyan-400/90 text-void mono text-[9px] font-semibold text-center py-1.5 tracking-[0.1em]">
                    START SCAN
                  </div>
                  <p className="mono text-[7px] text-faint leading-relaxed text-center">
                    any phone browser<br />no login · no app
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* the join block */}
          <div className="order-1 sm:order-2 min-w-0">
            <p className="hud-label mb-1">add students / judges</p>
            <h3 className="font-display font-semibold text-xl mb-3">Join the live scan</h3>
            <p
              className="mono grad-text neon-text animate-gradShift font-bold leading-none tracking-[0.05em] tabular"
              style={{ fontSize: "clamp(38px, 6vw, 52px)" }}
            >
              {code}
            </p>
            <div className="mt-4 flex justify-center">
              <div className="hud-corners rounded-lg border border-subline bg-[#08090A] p-3">
                <div
                  className="relative"
                  role="img"
                  aria-label={`Join QR code — scan with a phone camera to open ${joinUrl}`}
                >
                  <QRCodeSVG value={joinUrl} size={168} bgColor="#08090A" fgColor="#F5F6F8" level="M" />
                  <span
                    aria-hidden="true"
                    className="qr-laser absolute left-0 right-0 top-0 h-[2px] rounded-full"
                    style={{
                      background:
                        "linear-gradient(90deg, transparent, rgba(34,211,238,0.95), transparent)",
                      boxShadow: "0 0 12px 2px rgba(34,211,238,0.5)",
                    }}
                  />
                </div>
              </div>
            </div>
            <p className="mono text-[11px] text-dim mt-3.5 text-center break-all">{joinUrl}</p>
            <Magnetic className="mt-4 w-full">
              <button
                onClick={copyLink}
                aria-live="polite"
                className={`flex items-center justify-center gap-2 w-full mono text-[12px] px-3 py-3 rounded-lg border motion-safe:transition-colors motion-safe:duration-200 ${
                  copied
                    ? "border-signal/50 bg-signal/10 text-signal"
                    : "border-subline text-dim hover:text-ink hover:border-strongline hover:bg-inset"
                }`}
              >
                <span key={copied ? "copied" : "copy"} className="qr-pop inline-flex">
                  {copied ? CheckIcon : LinkIcon}
                </span>
                {copied ? "join link copied" : "copy join link"}
              </button>
            </Magnetic>
            <p className="text-[12px] text-faint mt-3.5 text-center leading-relaxed">
              8 items · ~3 minutes{className ? ` · ${className}` : ""} — reasoning gets diagnosed
              live, then you appear on the map.
            </p>
          </div>
        </div>
        <button onClick={onClose} aria-label="Close the join dialog" className="btn-ghost w-full justify-center mt-5">
          close
        </button>
      </div>
    </div>
  );
}
