"use client";

/**
 * Command palette (⌘K) — the console's keyboard control surface.
 * Glass modal, fuzzy subsequence search, arrow-key navigation with a glow
 * that follows the selection, inline SVG icons and shortcut keys per
 * command. Focus lands in the search field on open, the trap wraps Tab
 * between the field and the last command, and focus returns to the opener
 * on close.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Snap } from "@/lib/types/console";

/* entrance: scale 0.98 → 1 + fade (scoped — globals.css is owned elsewhere) */
const PALETTE_CSS = `
@keyframes cp-in {
  from { opacity: 0; transform: scale(0.98); }
  to { opacity: 1; transform: scale(1); }
}
.cp-in { animation: cp-in 200ms var(--ease-swift) both; will-change: transform, opacity; }
`;

/* ---- inline stroke icons, 14px, currentColor ---- */
const SVG = {
  viewBox: "0 0 16 16",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.5,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  className: "w-3.5 h-3.5 shrink-0",
  "aria-hidden": true,
} as const;

const IconGrid = (
  <svg {...SVG}>
    <rect x="2.5" y="2.5" width="4.5" height="4.5" rx="1" />
    <rect x="9" y="2.5" width="4.5" height="4.5" rx="1" />
    <rect x="2.5" y="9" width="4.5" height="4.5" rx="1" />
    <rect x="9" y="9" width="4.5" height="4.5" rx="1" />
  </svg>
);
const IconHome = (
  <svg {...SVG}>
    <path d="M2.5 7.5 8 3l5.5 4.5" />
    <path d="M4 7v5.5a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V7" />
  </svg>
);
const IconNew = (
  <svg {...SVG}>
    <rect x="3" y="3" width="10" height="10" rx="2" />
    <path d="M8 6.5v3M6.5 8h3" />
  </svg>
);
const IconQr = (
  <svg {...SVG}>
    <rect x="2.5" y="2.5" width="4" height="4" rx="0.5" />
    <rect x="9.5" y="2.5" width="4" height="4" rx="0.5" />
    <rect x="2.5" y="9.5" width="4" height="4" rx="0.5" />
    <path d="M9.5 9.5h1.5v1.5H9.5zM12 12.5h1.5" />
    <path d="M13.5 9.5v.01M9.5 13.5v.01" />
  </svg>
);
const IconLink = (
  <svg {...SVG}>
    <path d="M6.5 9.5 9.5 6.5" />
    <path d="M7.2 4.4 8.6 3a2.6 2.6 0 0 1 3.7 3.7l-1.4 1.4" />
    <path d="M8.8 11.6 7.4 13a2.6 2.6 0 0 1-3.7-3.7l1.4-1.4" />
  </svg>
);
const IconCore = (
  <svg {...SVG}>
    <rect x="4" y="4" width="8" height="8" rx="1.5" />
    <rect x="6.5" y="6.5" width="3" height="3" rx="0.5" />
    <path d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2" />
  </svg>
);
const IconRefresh = (
  <svg {...SVG}>
    <path d="M13.2 8A5.2 5.2 0 1 1 11.5 4.2" />
    <path d="M13 2.5V5h-2.5" />
  </svg>
);
const IconReplay = (
  <svg {...SVG}>
    <path d="M2.8 8A5.2 5.2 0 1 0 4.5 4.2" />
    <path d="M3 2.5V5h2.5" />
  </svg>
);
const IconTarget = (
  <svg {...SVG}>
    <circle cx="8" cy="8" r="5.5" />
    <circle cx="8" cy="8" r="1.6" />
    <path d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2" />
  </svg>
);
const IconExpand = (
  <svg {...SVG}>
    <path d="M6 2.5H3.5a1 1 0 0 0-1 1V6M10 2.5h2.5a1 1 0 0 1 1 1V6M6 13.5H3.5a1 1 0 0 1-1-1V10M10 13.5h2.5a1 1 0 0 0 1-1V10" />
  </svg>
);

interface Cmd {
  id: string;
  group: string;
  label: string;
  icon: ReactNode;
  hint?: string;
  /** a real shortcut, rendered as a key chip (hints render as plain text) */
  kbd?: string;
  run: () => void;
}

export default function CommandPalette({
  open,
  snap,
  onClose,
  onAction,
  onOpenQr,
  onProjector,
}: {
  open: boolean;
  snap: Snap | null;
  onClose: () => void;
  onAction: (path: string, body?: unknown) => void;
  onOpenQr: () => void;
  /** the projector command only appears when the shell wires it */
  onProjector?: () => void;
}) {
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const openerRef = useRef<HTMLElement | null>(null); // focus returns here on close

  const commands = useMemo<Cmd[]>(() => {
    const cmds: Cmd[] = [
      {
        id: "home",
        group: "navigate",
        label: "mission control — all scans",
        icon: IconGrid,
        hint: "go",
        run: () => {
          window.location.href = "/app";
        },
      },
      {
        id: "landing",
        group: "navigate",
        label: "landing page",
        icon: IconHome,
        hint: "go",
        run: () => {
          window.location.href = "/";
        },
      },
      {
        id: "new",
        group: "navigate",
        label: "open a new scan (room)",
        icon: IconNew,
        hint: "create",
        run: () => {
          window.location.href = "/app?new=1"; // mission control auto-opens the create dialog
        },
      },
      {
        id: "qr",
        group: "students",
        label: "show join QR / add students",
        icon: IconQr,
        run: () => onOpenQr(),
      },
      {
        id: "copy-join",
        group: "students",
        label: "copy join link",
        icon: IconLink,
        hint: "clipboard",
        run: () => {
          void navigator.clipboard?.writeText(
            `${window.location.origin}/join/${snap?.code ?? ""}`
          );
        },
      },
      {
        id: "ablate",
        group: "engine",
        label: snap?.ablated
          ? "restore the diagnostic layer — storms + reteach plans"
          : "engage core-only mode — strip the diagnostic layer",
        icon: IconCore,
        // the endpoint's `enabled` is the diagnostic layer's NEXT state:
        // toggling sends the layer's current on/off inverted, i.e. !!ablated
        run: () => onAction("ablate", { enabled: !!snap?.ablated }),
      },
    ];
    if (onProjector) {
      cmds.push({
        id: "projector",
        group: "view",
        label: "projector mode — the classroom big screen",
        icon: IconExpand,
        kbd: "P",
        run: onProjector,
      });
    }
    if (snap?.isDemo) {
      cmds.push(
        {
          id: "remeasure",
          group: "engine",
          label: "re-measure — run the one-week-later wave",
          icon: IconRefresh,
          hint: "demo",
          run: () => onAction("remeasure"),
        },
        {
          id: "replay",
          group: "engine",
          label: "replay the demo scan",
          icon: IconReplay,
          hint: "demo",
          run: () => onAction("reset"),
        }
      );
    }
    for (const s of snap?.storms ?? []) {
      cmds.push({
        id: `storm-${s.id}`,
        group: "storms",
        label: `open dossier — ${s.misconceptionName} ×${s.size}`,
        icon: IconTarget,
        run: () => {
          const el = document.querySelector<HTMLElement>(`[data-storm="${s.id}"]`);
          el?.scrollIntoView({ behavior: "smooth", block: "start" });
        },
      });
    }
    return cmds;
  }, [snap, onAction, onOpenQr, onProjector]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return commands;
    return commands.filter((c) => {
      const hay = `${c.group} ${c.label}`.toLowerCase();
      // crude but effective subsequence fuzzy match
      let i = 0;
      for (const ch of needle) {
        i = hay.indexOf(ch, i);
        if (i === -1) return false;
        i++;
      }
      return true;
    });
  }, [commands, q]);

  useEffect(() => {
    if (open) {
      openerRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setQ("");
      setSel(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    } else if (openerRef.current) {
      openerRef.current.focus(); // hand focus back to whoever opened the palette
      openerRef.current = null;
    }
  }, [open]);

  useEffect(() => setSel(0), [q]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSel((s) => Math.min(s + 1, filtered.length - 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSel((s) => Math.max(s - 1, 0));
      } else if (e.key === "Enter") {
        e.preventDefault();
        const cmd = filtered[sel];
        if (cmd) {
          onClose();
          cmd.run();
        }
      } else if (e.key === "Escape") {
        onClose();
      } else if (e.key === "Tab") {
        // focus trap: wrap between the search input and the last command
        const f = [
          inputRef.current,
          ...Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>("button") ?? []),
        ].filter(Boolean) as HTMLElement[];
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
    window.addEventListener("keydown", onKey, true); // capture: beat the shell's Esc handler
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, filtered, sel, onClose]);

  useEffect(() => {
    listRef.current
      ?.querySelector(`[data-idx="${sel}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [sel]);

  if (!open) return null;

  let lastGroup = "";
  return (
    <div
      className="modal-backdrop fixed inset-0 z-[70] flex items-start justify-center bg-void/70 backdrop-blur-md p-4 pt-[14vh]"
      onClick={onClose}
    >
      <style>{PALETTE_CSS}</style>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className="cp-in glass-strong hud-corners rounded-xl w-full max-w-lg overflow-hidden shadow-[0_40px_90px_-30px_rgba(0,0,0,0.9)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-subline">
          <span className="mono text-[12px] text-signal shrink-0" aria-hidden="true">⌘</span>
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="type a command… storms, students, engine"
            aria-label="Search commands"
            className="w-full bg-transparent outline-none text-[16px] text-ink placeholder:text-faint"
          />
          <kbd className="mono text-[10px] px-1.5 py-0.5 rounded border border-subline bg-inset text-faint shrink-0">
            esc
          </kbd>
        </div>
        <div ref={listRef} className="max-h-[46vh] overflow-y-auto py-1.5">
          {filtered.length === 0 && (
            <p className="mono text-[12px] text-faint px-4 py-3">no command matches — try &ldquo;storm&rdquo; or &ldquo;qr&rdquo;</p>
          )}
          {filtered.map((c, i) => {
            const header = c.group !== lastGroup ? c.group : null;
            lastGroup = c.group;
            return (
              <div key={c.id}>
                {header && <p className="hud-label-sm px-4 pt-2.5 pb-1">{header}</p>}
                <button
                  data-idx={i}
                  onMouseEnter={() => setSel(i)}
                  onClick={() => {
                    onClose();
                    c.run();
                  }}
                  aria-label={`${c.group}: ${c.label}`}
                  className={`relative w-full text-left flex items-center gap-3 px-4 py-2 motion-safe:transition-colors motion-safe:duration-150 after:absolute after:content-[''] after:-inset-y-1.5 after:inset-x-0 ${
                    i === sel
                      ? "bg-cyan-400/10 text-ink shadow-[inset_0_0_0_1px_rgba(34,211,238,0.22)]"
                      : "text-dim hover:bg-inset"
                  }`}
                >
                  {/* the glow rides the selection — arrows and hover both drive it */}
                  {i === sel && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-full bg-cyan-300 shadow-glow-cyan"
                    />
                  )}
                  <span className={i === sel ? "text-cyan-300" : "text-faint"}>{c.icon}</span>
                  <span className="text-[13px] truncate flex-1">{c.label}</span>
                  {c.kbd ? (
                    <kbd className="mono text-[10px] px-1.5 py-0.5 rounded border border-subline bg-inset text-dim shrink-0">
                      {c.kbd}
                    </kbd>
                  ) : (
                    c.hint && <span className="mono text-[10px] text-faint shrink-0">{c.hint}</span>
                  )}
                </button>
              </div>
            );
          })}
        </div>
        <div className="flex items-center gap-4 px-4 py-2 border-t border-subline">
          <span className="mono text-[10px] text-faint">↑↓ navigate</span>
          <span className="mono text-[10px] text-faint">↵ run</span>
          <span className="mono text-[10px] text-faint hidden sm:inline">⌘K toggle</span>
          <span className="mono text-[10px] text-faint ml-auto tabular">{filtered.length} commands</span>
        </div>
      </div>
    </div>
  );
}
