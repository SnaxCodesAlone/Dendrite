"use client";

/**
 * Student inspector — click a particle on the map, see the human behind it.
 */
import type { Snap, SnapStorm } from "@/lib/types/console";
import { MISCONCEPTION_BY_ID } from "@/lib/data/taxonomy";

const SKILL_LABELS: Record<string, string> = {
  "s1-simplify": "SIMPLIFY",
  "s2-add-unlike": "ADD UNLIKE",
  "s3-multiply": "MULTIPLY",
  "s4-divide": "DIVIDE",
  "s5-compare": "COMPARE",
};

export default function StudentInspector({
  student,
  storms,
  onClose,
}: {
  student: Snap["students"][number];
  storms: SnapStorm[];
  onClose: () => void;
}) {
  const mastery = Object.entries(student.mastery).sort((a, b) => a[1] - b[1]);
  return (
    <div className="panel p-5 scroll-mt-24" style={{ animation: "feedin 240ms cubic-bezier(0,0,0.2,1)" }}>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-inset border border-subtle flex items-center justify-center mono text-[13px] font-medium text-accent shrink-0">
            {student.name.slice(0, 2).toUpperCase()}
          </div>
          <div>
            <p className="hud-label mb-0.5">student inspector</p>
            <h3 className="font-display font-semibold text-xl leading-none">
              {student.name}
              {student.live && (
                <span className="mono text-[10px] px-1.5 py-0.5 rounded bg-signal/10 text-signal border border-signal/30 ml-2 align-middle">
                  LIVE JOIN
                </span>
              )}
            </h3>
          </div>
        </div>
        <button
          onClick={onClose}
          aria-label="Close student case"
          className="relative mono text-[10px] px-2.5 py-1.5 rounded border border-subline text-faint hover:text-ink hover:border-strongline transition-colors active:scale-95 after:absolute after:content-[''] after:-inset-y-2 after:-inset-x-1"
        >
          esc ✕
        </button>
      </div>

      <div className="grid md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-5">
        <div>
          <p className="hud-label mb-2">mastery posteriors (bkt)</p>
          <div className="space-y-2">
            {mastery.map(([skill, m]) => (
              <div key={skill}>
                <div className="flex justify-between mono text-[10px] mb-1">
                  <span className="text-faint">{SKILL_LABELS[skill] ?? skill}</span>
                  <span className="text-dim">{Math.round(m * 100)}%</span>
                </div>
                <div className="h-1 rounded bg-inset overflow-hidden">
                  <div
                    className={`h-full rounded origin-left transition-transform duration-500 ease-out ${
                      m >= 0.7 ? "bg-ok" : m >= 0.4 ? "bg-warn" : "bg-bad"
                    }`}
                    style={{ transform: `scaleX(${m})` }}
                  />
                </div>
              </div>
            ))}
          </div>
          <p className="mono text-[10px] text-faint mt-3">
            {student.correct}/{student.items} correct · {student.undetected} undetected misses
          </p>
        </div>
        <div>
          <p className="hud-label mb-2">misconception signatures</p>
          {Object.keys(student.misconceptions).length === 0 ? (
            <p className="text-[13px] text-dim leading-relaxed inset p-3">
              No documented misconception matched {student.name}&apos;s reasoning
              {student.undetected > 0
                ? ` — ${student.undetected} miss${student.undetected === 1 ? "" : "es"} stayed honestly unclassified.`
                : "."}
            </p>
          ) : (
            <div className="space-y-1.5">
              {Object.entries(student.misconceptions)
                .sort((a, b) => b[1] - a[1])
                .map(([id, n]) => (
                  <div key={id} className="inset px-3 py-2 flex items-center justify-between">
                    <span className="text-[13px] text-dim">{MISCONCEPTION_BY_ID[id]?.name ?? id}</span>
                    <span className="mono text-[10px] text-bad">×{n}</span>
                  </div>
                ))}
            </div>
          )}
          {storms.length > 0 && (
            <p className="mono text-[10px] text-faint mt-3 leading-relaxed">
              in {storms.length} class storm{storms.length === 1 ? "" : "s"}:{" "}
              {storms.map((s) => s.misconceptionName).join(", ")}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
