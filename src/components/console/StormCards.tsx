"use client";

/**
 * Storm cards — the class's shared misconceptions as alert cards.
 * Rose/amber severity glow, an animated severity meter, a storm-size
 * ticker, a per-storm watch toggle, staggered entrance. Click opens the
 * case file; hovering cross-highlights the storm (or one student) on the
 * map. When the room runs core-only, the column reports the layer offline.
 * A11y: severity is always word + meter (never color alone), the open card
 * and the watch toggle carry 2px focus rings and ≥44px hit areas.
 */
import { useEffect, useState } from "react";
import type { SnapStorm } from "@/lib/types/console";
import HudPanel from "@/components/ui/HudPanel";
import Ticker from "@/components/ui/Ticker";
import TypeLine from "@/components/ui/TypeLine";

/** "Maya Chen" → "MC", "Leo" → "L" — first letters of the first two words. */
function initials(name: string): string {
  const ini = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] ?? "")
    .join("")
    .toUpperCase();
  return ini || "?";
}

/** severity tiers — rose for severe, amber for everything still watchable */
const tierFor = (sev: number) =>
  sev >= 0.66
    ? {
        glow: "storm-glow-high",
        flare: "hover:border-rose-500/60 hover:shadow-glow-rose",
        word: "severe",
        text: "text-rose-400",
        dot: "bg-rose-500",
      }
    : sev >= 0.33
      ? {
          glow: "storm-glow-mid",
          flare: "hover:border-amber-500/60 hover:shadow-glow-amber",
          word: "elevated",
          text: "text-amber-400",
          dot: "bg-amber-500",
        }
      : {
          glow: "storm-glow-low",
          flare: "hover:border-amber-500/40 hover:shadow-glow-amber",
          word: "minor",
          text: "text-amber-500",
          dot: "bg-amber-600",
        };

/** three real facts about what's forming — one per placeholder card */
const EMPTY_FACTS = [
  "A storm needs two students to make the same mistake on the same skill — the scan is waiting for its first match.",
  "Every answer is checked against 9 documented fraction misconceptions before it can be clustered.",
  "When a storm forms, the Architect drafts a 3-station reteach plan for that group automatically.",
];

/** the watch toggle's eye — filled when the storm is on the watch list */
function EyeIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <path
        d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12Z"
        fill={filled ? "currentColor" : "none"}
        fillOpacity={filled ? 0.18 : 0}
      />
      <circle cx="12" cy="12" r="2.6" fill={filled ? "currentColor" : "none"} />
    </svg>
  );
}

/**
 * One alert card. Owns two pieces of local state: the watch toggle and
 * the meter's mount frame — one painted empty frame, then the fill
 * transitions in (GPU-only scaleX, never width).
 */
function StormCard({
  s,
  i,
  skillName,
  selected,
  onSelect,
  onHoverStudent,
  onHoverStorm,
}: {
  s: SnapStorm;
  i: number;
  skillName: string;
  selected: boolean;
  onSelect: (stormId: string) => void;
  onHoverStudent: (id: string | null) => void;
  onHoverStorm?: (stormId: string | null) => void;
}) {
  const [watched, setWatched] = useState(false);
  const [meterOn, setMeterOn] = useState(false);
  const sev = Math.min(1, Math.max(0, s.severity));
  const t = tierFor(sev);

  useEffect(() => {
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setMeterOn(true));
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, []);

  return (
    <div
      className="relative h-full motion-safe:animate-[riseIn_500ms_cubic-bezier(0.16,1,0.3,1)_backwards]"
      style={{ animationDelay: `${i * 70}ms` }}
    >
      <button
        type="button"
        onClick={() => onSelect(s.id)}
        onMouseEnter={() => onHoverStorm?.(s.id)}
        onMouseLeave={() => onHoverStorm?.(null)}
        onFocus={() => onHoverStorm?.(s.id)}
        onBlur={() => onHoverStorm?.(null)}
        aria-pressed={selected}
        title={`${s.misconceptionName} — ${s.size} students · click to open the case file`}
        className={`group glass hud-corners ${t.glow} ${t.flare} rounded-xl p-4 h-full w-full text-left hover:-translate-y-1 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#05070F] transition-[transform,border-color,box-shadow] duration-200 ease-out ${
          selected ? "ring-1 ring-cyan-400/60 bg-cyan-400/5" : ""
        }`}
      >
        {/* case line — number, tier, storm-size ticker (watch sits above, right) */}
        <div className="flex items-center gap-2 mb-2 pr-9 flex-wrap">
          <span className="mono text-[10px] text-faint">
            ST-{String(i + 1).padStart(2, "0")}
          </span>
          <span
            className={`mono text-[10px] uppercase tracking-[0.16em] ${t.text} flex items-center gap-1.5`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${t.dot} storm-pulse`} />
            {t.word}
          </span>
          <span className="mono text-[10px] px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-400 border border-rose-500/30 tabular glow-error">
            ×<Ticker value={s.size} duration={900} />
          </span>
        </div>

        <p className="font-medium text-[15px] leading-snug mb-2">
          {s.misconceptionName}
        </p>
        <p className="mono text-[10px] text-faint mb-2">{skillName}</p>
        <p className="text-[12px] text-dim italic serif-accent leading-relaxed line-clamp-2">
          &ldquo;{s.evidenceQuote}&rdquo;
        </p>

        {/* who's in the storm — initials chips (max 6, then +N) */}
        <div className="mt-3 flex items-center gap-1 flex-wrap">
          {s.students.slice(0, 6).map((st) => (
            <span
              key={st.studentId}
              title={st.name}
              onMouseEnter={() => onHoverStudent(st.studentId)}
              onMouseLeave={() => onHoverStudent(null)}
              className="mono text-[10px] leading-none px-1.5 py-1 rounded bg-rose-500/15 text-rose-400 border border-rose-500/30 transition-transform duration-200 ease-out group-hover:-translate-y-0.5"
            >
              {initials(st.name)}
            </span>
          ))}
          {s.students.length > 6 && (
            <span
              title={s.students.slice(6).map((st) => st.name).join(", ")}
              className="mono text-[10px] leading-none px-1.5 py-1 rounded bg-inset text-faint border border-subline transition-transform duration-200 ease-out group-hover:-translate-y-0.5"
            >
              +{s.students.length - 6}
            </span>
          )}
        </div>
        <span className="sr-only">
          In this storm: {s.students.map((st) => st.name).join(", ")}
        </span>

        {/* severity meter — thin gradient bar; fills on mount, tracks live updates */}
        <div className="mt-3 flex items-center gap-2">
          <div
            className="h-1 flex-1 rounded-full bg-inset overflow-hidden"
            role="meter"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(sev * 100)}
            aria-label={`severity — ${t.word}`}
          >
            <div
              className={`h-full w-full origin-left rounded-full bg-gradient-to-r from-amber-500 to-rose-500 transition-transform duration-700 ease-out ${
                sev >= 0.66 ? "storm-pulse" : ""
              }`}
              style={{ transform: meterOn ? `scaleX(${sev})` : "scaleX(0)" }}
            />
          </div>
          <span className="mono text-[10px] text-faint">
            conf {(s.confidence * 100).toFixed(0)}%
          </span>
        </div>
      </button>

      {/* watch toggle — floats on the card's top-right corner, above the open action */}
      <button
        type="button"
        onClick={() => setWatched((v) => !v)}
        aria-pressed={watched}
        aria-label={watched ? `Stop watching ${s.misconceptionName}` : `Watch ${s.misconceptionName}`}
        title={watched ? "Stop watching" : "Watch this storm"}
        className={`absolute top-2.5 right-2.5 z-[2] w-7 h-7 rounded-md border flex items-center justify-center transition-colors duration-200 active:scale-95 after:absolute after:content-[''] after:-inset-2 ${
          watched
            ? "border-amber-500/50 bg-amber-500/10 text-amber-400 animate-pulseGlow"
            : "border-subline bg-void/60 text-faint hover:text-ink hover:border-strongline"
        }`}
      >
        <EyeIcon filled={watched} />
      </button>
    </div>
  );
}

export default function StormCards({
  storms,
  skills,
  selectedId,
  onSelect,
  onHoverStudent,
  onHoverStorm,
  ablated = false,
}: {
  storms: SnapStorm[];
  skills: { id: string; name: string }[];
  selectedId: string | null;
  onSelect: (stormId: string) => void;
  onHoverStudent: (id: string | null) => void;
  onHoverStorm?: (stormId: string | null) => void;
  /** CORE-ONLY MODE (Snap.ablated) — diagnostic layer suppressed, room streams raw scores */
  ablated?: boolean;
}) {
  // core-only: the whole column reports the diagnostic layer as offline
  if (ablated) {
    return (
      <HudPanel
        accent="amber"
        label="storm column — offline"
        className="rounded-xl"
        style={{ borderStyle: "dashed" }}
      >
        <p className="mono text-[12px] uppercase tracking-hud text-amber-400 animate-tick">
          diagnostic layer offline — core-only
        </p>
        <p className="text-[13px] text-dim leading-relaxed mt-3">
          The class-level diagnostic layer is ablated: per-student scores keep streaming,
          but storm clustering, reteach plans, and follow-up notes stay suppressed. Flip
          the ablation switch in the header to bring the full pipeline back.
        </p>
      </HudPanel>
    );
  }

  if (storms.length === 0) {
    return (
      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
        <h2 className="sr-only">Class storms — none yet</h2>
        {EMPTY_FACTS.map((fact, i) => (
          <div
            key={i}
            className="glass hud-corners rounded-xl p-4"
            style={{ borderStyle: "dashed" }}
          >
            <p className="mono text-[11px] text-faint">
              <TypeLine text="listening for signature clusters" startDelay={i * 240} />
            </p>
            <p className="text-[12px] text-faint mt-2 leading-relaxed">{fact}</p>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
      <h2 className="sr-only">Class storms — shared misconception alerts</h2>
      {storms.slice(0, 6).map((s, i) => (
        <StormCard
          key={s.id}
          s={s}
          i={i}
          skillName={skills.find((sk) => sk.id === s.skill)?.name ?? s.skill}
          selected={selectedId === s.id}
          onSelect={onSelect}
          onHoverStudent={onHoverStudent}
          onHoverStorm={onHoverStorm}
        />
      ))}
    </div>
  );
}
