"use client";

/**
 * The storm case file — evidence, diagnosis, plan, follow-up queue, parent
 * notes. Tabs keep the teacher's decision surface to one question at a time.
 */
import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import type { Snap, SnapPlan, SnapStorm } from "@/lib/types/console";
import { MISCONCEPTION_BY_ID } from "@/lib/data/taxonomy";
import { getAugmentConfig, onAugmentChange } from "@/lib/augment/keys";
import { AugmentError } from "@/lib/augment/call";
import {
  augmentStormRead,
  getCachedStormRead,
  stormReadSig,
  type StormRead,
} from "@/lib/augment/reads";
import HudPanel from "@/components/ui/HudPanel";
import Ticker from "@/components/ui/Ticker";
import TypeLine from "@/components/ui/TypeLine";

type TabId = "evidence" | "diagnosis" | "plan" | "follow-up";

const TABS: { id: TabId; label: string }[] = [
  { id: "evidence", label: "evidence" },
  { id: "diagnosis", label: "diagnosis" },
  { id: "plan", label: "plan" },
  { id: "follow-up", label: "follow-up" },
];

/** the plain student chip — same classes wherever a name appears; the
    button variant carries a 44px invisible hit pad */
const CHIP =
  "mono text-[11px] px-2 py-1 rounded bg-inset border border-subline text-dim";
const CHIP_HIT =
  "relative after:absolute after:content-[''] after:-inset-y-2 after:-inset-x-1";

/** "Maya Chen" → "MA" — matches the inspector avatar convention */
const initials = (name: string) => name.slice(0, 2).toUpperCase();

/** severity read-out — rose for severe, amber below it */
const severityWord = (sev: number) =>
  sev >= 0.66 ? "severe" : sev >= 0.33 ? "elevated" : "minor";
const severityText = (sev: number) =>
  sev >= 0.66 ? "text-rose-400" : "text-amber-400";

/** one painted frame, then flip — transitions get a real "from" state */
function useDrawIn(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setOn(true));
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, []);
  return on;
}

/** the copy-plan payload — clean plaintext: title, strategy, stations, students */
function buildPlanText(plan: SnapPlan, storm: SnapStorm, skillName: string): string {
  const skill = skillName;
  const out: string[] = [
    `DENDRITE reteach plan — ${plan.headline}`,
    `skill: ${skill} · signature: ${storm.misconceptionId} · ${plan.students.length} students`,
    "",
    `Strategy: ${plan.strategy}`,
    "",
  ];
  plan.stations.forEach((st, i) => {
    out.push(
      `${String(i + 1).padStart(2, "0")} ${st.station} — ${st.title} (${st.minutes} min · ${st.grouping})`
    );
    st.steps.forEach((x) => out.push(`  - ${x}`));
    out.push("");
  });
  out.push(`Students (${plan.students.length}): ${plan.students.join(", ")}`);
  return out.join("\n");
}

export default function Dossier({
  storm,
  plan,
  snap,
  onClose,
  onInspectStudent,
}: {
  storm: SnapStorm;
  plan: SnapPlan | null;
  snap: Snap;
  onClose: () => void;
  /** when wired, student name chips open the inspector for that student */
  onInspectStudent?: (name: string) => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedStormId = useRef(storm.id);
  const [tab, setTab] = useState<TabId>("evidence");
  const [copied, setCopied] = useState(false);
  const headerOn = useDrawIn();

  // the optional ai layer — exists only while a teacher has wired their own
  // key; without one the dossier stays exactly as it was
  const [augmentOn, setAugmentOn] = useState(false);
  const [read, setRead] = useState<StormRead | null>(null);
  const [readLoading, setReadLoading] = useState(false);
  const [readError, setReadError] = useState<string | null>(null);
  const readReq = useRef(0);

  useEffect(() => {
    setAugmentOn(getAugmentConfig() !== null);
    return onAugmentChange(() => setAugmentOn(getAugmentConfig() !== null));
  }, []);

  // switching storms: back to evidence, keep the panel top as the scroll anchor
  useEffect(() => {
    if (mountedStormId.current === storm.id) return;
    mountedStormId.current = storm.id;
    setTab("evidence");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    panelRef.current?.scrollIntoView({
      behavior: reduce ? "auto" : "smooth",
      block: "start",
    });
  }, [storm.id]);

  // the augment read follows the storm's shape: a cache hit renders instantly,
  // a changed storm (students/severity/confidence moved) invalidates the old
  // read and re-seeds from cache
  const readSig = stormReadSig(storm);
  useEffect(() => {
    readReq.current += 1; // any in-flight read from an older shape is now stale
    setReadLoading(false);
    setReadError(null);
    setRead(getCachedStormRead(storm.id, readSig));
  }, [storm.id, readSig]);

  async function loadRead(): Promise<void> {
    const req = ++readReq.current;
    setReadLoading(true);
    setReadError(null);
    try {
      const r = await augmentStormRead(storm, plan, snap);
      if (readReq.current !== req) return; // a newer request or storm owns the state
      setRead(r);
    } catch (err) {
      if (readReq.current !== req) return;
      setReadError(
        err instanceof AugmentError ? err.message : "the augment read failed — try again"
      );
    } finally {
      if (readReq.current === req) setReadLoading(false);
    }
  }

  useEffect(
    () => () => {
      if (copyTimer.current) clearTimeout(copyTimer.current);
    },
    []
  );

  // roving tabindex: arrows move focus and selection together
  function onTabKeyDown(e: ReactKeyboardEvent, idx: number) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const step = e.key === "ArrowRight" ? 1 : TABS.length - 1;
    const next = (idx + step) % TABS.length;
    setTab(TABS[next].id);
    tabRefs.current[next]?.focus();
  }

  async function copyPlan() {
    if (!plan) return;
    try {
      await navigator.clipboard.writeText(buildPlanText(plan, storm, skillName));
      setCopied(true);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard unavailable — leave the button untouched */
    }
  }

  /** plain chip until an inspector is wired; a button the moment it is */
  const StudentChip = ({ name }: { name: string }) =>
    onInspectStudent ? (
      <button
        type="button"
        onClick={() => onInspectStudent(name)}
        aria-label={`Inspect ${name}`}
        className={`${CHIP} ${CHIP_HIT} cursor-pointer hover:text-ink hover:border-strongline transition-colors duration-200`}
      >
        {name}
      </button>
    ) : (
      <span className={CHIP}>{name}</span>
    );

  const caseNo = `ST-${String(
    Math.max(0, snap.storms.findIndex((t) => t.id === storm.id)) + 1
  ).padStart(2, "0")}`;
  const sev = Math.min(1, Math.max(0, storm.severity));
  const mc = MISCONCEPTION_BY_ID[storm.misconceptionId];
  const narrative =
    snap.narratives[storm.id] ??
    `${storm.size} students produced the same signature of "${storm.misconceptionName}" across independent items — a conceptual gap, not careless slips.`;
  const skillName = snap.kit.skills.find((s) => s.id === storm.skill)?.name ?? storm.skill;
  const citation =
    mc?.citation ?? snap.kit.mcCitations?.[storm.misconceptionId];
  const queue = snap.reviews.filter((r) => r.skill === storm.skill);

  return (
    <div
      ref={panelRef}
      data-storm={storm.id}
      className="scroll-mt-24 motion-safe:animate-[feedin_240ms_cubic-bezier(0,0,0.2,1)]"
    >
      <HudPanel
        accent="rose"
        label={`case file · ${snap.code} / ${caseNo}`}
        className="rounded-xl"
      >
        {/* header — case number, severity, affected count */}
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3 mb-4">
          <div className="min-w-0">
            <h2 className="font-display font-semibold text-2xl leading-tight flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
              <span className="mono text-[10px] font-medium px-2 py-1 rounded bg-rose-500/15 text-rose-400 border border-rose-500/30 shrink-0 glow-error">
                CASE {caseNo}
              </span>
              <span>{storm.misconceptionName}</span>
              <span className="text-faint font-normal text-lg">
                × <Ticker value={storm.size} /> students
              </span>
            </h2>
            <p className="mono text-[11px] text-faint mt-1.5">
              {skillName} · signature {storm.misconceptionId} ·
              confidence {(storm.confidence * 100).toFixed(0)}%
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <div
              className="flex items-center gap-2"
              title={`severity — ${severityWord(sev)}`}
            >
              <span
                className={`mono text-[10px] uppercase tracking-hud ${severityText(sev)}`}
              >
                {severityWord(sev)}
              </span>
              <div
                className="w-20 h-1 rounded-full bg-inset overflow-hidden"
                role="meter"
                aria-label={`storm severity — ${severityWord(sev)}`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(sev * 100)}
              >
                <div
                  className="h-full w-full origin-left rounded-full bg-gradient-to-r from-amber-500 to-rose-500 transition-transform duration-700 ease-out"
                  style={{ transform: headerOn ? `scaleX(${sev})` : "scaleX(0)" }}
                />
              </div>
            </div>
            <button
              onClick={onClose}
              aria-label="Close case file"
              className="relative mono text-[10px] px-2.5 py-1.5 rounded border border-subline text-faint hover:text-ink hover:border-strongline transition-colors duration-200 active:scale-95 after:absolute after:content-[''] after:-inset-y-2 after:-inset-x-1"
            >
              esc ✕
            </button>
          </div>
        </div>

        {/* tab strip */}
        <div
          role="tablist"
          aria-label="Case file sections"
          className="flex items-end gap-5 border-b border-subline"
        >
          {TABS.map((t, i) => {
            const active = t.id === tab;
            return (
              <button
                key={t.id}
                ref={(el) => {
                  tabRefs.current[i] = el;
                }}
                role="tab"
                id={`dossier-tab-${t.id}`}
                aria-selected={active}
                aria-controls={`dossier-tabpanel-${t.id}`}
                tabIndex={active ? 0 : -1}
                onClick={() => setTab(t.id)}
                onKeyDown={(e) => onTabKeyDown(e, i)}
                className={`mono text-[11px] uppercase tracking-[0.08em] py-2 -mb-px border-b-2 transition-colors duration-200 relative after:absolute after:content-[''] after:-inset-y-2 after:inset-x-0 ${
                  active
                    ? "text-ink border-cyan-400"
                    : "text-faint border-transparent hover:text-dim"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {/* tab panel — remounts per tab so the settle animation replays */}
        <div
          key={tab}
          role="tabpanel"
          id={`dossier-tabpanel-${tab}`}
          aria-labelledby={`dossier-tab-${tab}`}
          className="pt-5 motion-safe:animate-[feedin_240ms_cubic-bezier(0,0,0.2,1)]"
        >
          {tab === "evidence" && (
            <div>
              <p className="hud-label mb-3">the students&apos; own words</p>
              <div className="grid sm:grid-cols-2 gap-3">
                {storm.students.slice(0, 4).map((s, i) => (
                  <div key={s.studentId} className="inset p-3.5 flex gap-3">
                    <span className="w-9 h-9 shrink-0 rounded-full bg-inset border border-strongline flex items-center justify-center mono text-[13px] font-medium text-cyan-400">
                      {initials(s.name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="serif-accent text-[14px] leading-relaxed text-ink">
                        {s.quote ? (
                          <>
                            &ldquo;
                            <TypeLine
                              text={s.quote}
                              speed={16}
                              startDelay={i * 260}
                              caret={i === 0}
                            />
                            &rdquo;
                          </>
                        ) : (
                          "—"
                        )}
                      </p>
                      <div className="mt-2.5">
                        <StudentChip name={s.name} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              {citation && (
                <p className="mono text-[10px] text-faint mt-3 leading-relaxed">
                  documented: {citation}
                </p>
              )}
              <div className="mt-4">
                <p className="hud-label mb-2">pathologist read-out</p>
                <div className="inset p-3.5">
                  <p className="text-[13px] text-dim leading-relaxed">{narrative}</p>
                </div>
              </div>

              {/* optional ai read — violet, only when a key is configured */}
              {augmentOn && (
                <div className="mt-4">
                  {read ? (
                    <div className="rounded-lg border border-violet-400/30 bg-violet-400/10 p-3.5 motion-safe:animate-[feedin_240ms_cubic-bezier(0,0,0.2,1)]">
                      <p className="mono text-[10px] uppercase tracking-hud text-violet-300/90 mb-2">
                        ✦ augment read
                      </p>
                      <p className="text-[13px] text-ink leading-relaxed">{read.text}</p>
                      <p className="mono text-[10px] text-faint mt-2.5">
                        ✦ {read.provider} · {read.model} — teacher-review tooling
                      </p>
                    </div>
                  ) : readLoading ? (
                    <p className="mono text-[11px] text-violet-300 flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        className="inline-block w-1.5 h-1.5 rounded-full bg-violet-400 animate-tick"
                      />
                      reading…
                    </p>
                  ) : readError ? (
                    <div className="flex flex-wrap items-center gap-3">
                      <p className="mono text-[11px] text-amber-400">{readError}</p>
                      <button
                        type="button"
                        onClick={() => void loadRead()}
                        className="relative mono text-[10px] px-2.5 py-1.5 rounded border border-subline text-faint hover:text-ink hover:border-strongline transition-colors duration-200 active:scale-95 after:absolute after:content-[''] after:-inset-y-2 after:-inset-x-1"
                      >
                        retry
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void loadRead()}
                      className="relative mono text-[11px] px-2.5 py-1.5 rounded-full border border-violet-400/40 bg-violet-400/5 text-violet-300 hover:bg-violet-400/15 hover:border-violet-400/60 transition-colors duration-200 active:scale-95 after:absolute after:content-[''] after:-inset-y-2 after:-inset-x-1"
                    >
                      ✦ augment read
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === "diagnosis" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="mono text-[11px] px-2 py-1 rounded bg-violet-500/10 text-violet-300 border border-violet-500/30">
                  {storm.misconceptionId}
                </span>
                <span className="text-[15px] font-medium leading-snug">
                  {mc?.name ?? storm.misconceptionName}
                </span>
              </div>

              {mc ? (
                <>
                  <div className="inset p-3.5">
                    <p className="hud-label-sm mb-1.5">what it sounds like</p>
                    <p className="serif-accent text-[14px] leading-relaxed text-ink">
                      {mc.short}
                    </p>
                    <p className="text-[13px] text-dim leading-relaxed mt-2.5">
                      {mc.description}
                    </p>
                  </div>
                  <div>
                    <p className="hud-label mb-2">poisons these skills</p>
                    <div className="flex flex-wrap gap-1.5">
                      {mc.skills.map((sk) => (
                        <span
                          key={sk}
                          className="mono text-[10px] px-1.5 py-0.5 rounded border border-subline text-dim"
                        >
                          {snap.kit.skills.find((k) => k.id === sk)?.name ?? sk}
                        </span>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <div className="inset p-3.5">
                  <p className="text-[13px] text-dim leading-relaxed">
                    A kit-labeled distractor signature — matched deterministically against
                    written reasoning on this kit&apos;s items.
                  </p>
                </div>
              )}

              {citation && (
                <p className="mono text-[10px] text-faint leading-relaxed">
                  documented: {citation}
                </p>
              )}
              <p className="mono text-[10px] text-faint leading-relaxed">
                pattern engine: signature matched deterministically across {storm.size}{" "}
                independent written explanations · confidence{" "}
                {(storm.confidence * 100).toFixed(0)}%
              </p>
            </div>
          )}

          {tab === "plan" &&
            (plan ? (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 mb-4">
                  <p className="hud-label">architect — tomorrow&apos;s reteach plan</p>
                  <div className="flex items-center gap-2.5">
                    <span className="mono text-[10px] text-faint">
                      {plan.students.length} students · {plan.stations.length} stations
                    </span>
                    <button
                      type="button"
                      onClick={copyPlan}
                      aria-label="Copy the reteach plan as plain text"
                      className={`relative mono text-[10px] px-2.5 py-1.5 rounded border transition-colors duration-200 active:scale-95 after:absolute after:content-[''] after:-inset-y-2 after:-inset-x-1 ${
                        copied
                          ? "bg-cyan-400/10 text-cyan-300 border-cyan-400/40"
                          : "border-subline text-faint hover:text-ink hover:border-strongline"
                      }`}
                    >
                      {copied ? "copied ✓" : "copy plan"}
                    </button>
                  </div>
                </div>

                <div className="inset p-3.5 mb-4">
                  <p className="text-[14px] font-medium leading-snug">{plan.headline}</p>
                  <p className="text-[13px] text-dim leading-relaxed mt-1.5">
                    {plan.strategy}
                  </p>
                </div>

                {/* numbered vertical timeline — 01/02/03 on a 1px spine */}
                <div className="mb-4">
                  {plan.stations.map((st, i) => (
                    <div key={i} className="relative flex gap-4 pb-4 last:pb-0">
                      {i < plan.stations.length - 1 && (
                        <span
                          aria-hidden="true"
                          className="absolute left-[13px] top-7 bottom-0 w-px bg-subline"
                        />
                      )}
                      <span className="relative z-[1] w-7 h-7 shrink-0 rounded-full bg-inset border border-strongline flex items-center justify-center mono text-[10px] text-cyan-400">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <div className="inset p-3.5 flex-1 min-w-0">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3 mb-1.5">
                          <span className="mono text-[10px] text-cyan-400 uppercase tracking-wider">
                            {st.station}
                          </span>
                          <span className="mono text-[10px] text-faint">
                            {st.minutes} min · {st.grouping}
                          </span>
                        </div>
                        <p className="text-[13px] font-medium mb-2 leading-snug">{st.title}</p>
                        <ul className="text-[12px] text-dim space-y-1.5">
                          {st.steps.map((x, j) => (
                            <li key={j} className="leading-relaxed">
                              · {x}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  ))}
                </div>

                {snap.tips[storm.id] && (
                  <div className="inset p-3 border-l-2 border-l-cyan-400/60 mb-4">
                    <p className="mono text-[10px] text-cyan-400 mb-1">coach tip</p>
                    <p className="text-[13px] text-dim leading-relaxed">
                      {snap.tips[storm.id]}
                    </p>
                  </div>
                )}

                <div>
                  <p className="hud-label mb-2">affected students</p>
                  <div className="flex flex-wrap gap-1.5">
                    {plan.students.map((name) => (
                      <StudentChip key={name} name={name} />
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="inset p-4">
                <p className="hud-label">
                  architect plan pending — storms finalize when the scan completes
                </p>
              </div>
            ))}

          {tab === "follow-up" && (
            <div className="space-y-5">
              <div>
                <p className="hud-label mb-2">gardener — fsrs retrieval queue (sample)</p>
                <div className="inset overflow-x-auto">
                  <table className="w-full">
                    <caption className="sr-only">
                      Gardener retrieval queue — upcoming memory checks for this group
                    </caption>
                    <thead>
                      <tr className="border-b border-subline">
                        <th scope="col" className="hud-label-sm font-medium text-left px-3 py-2">
                          student
                        </th>
                        <th scope="col" className="hud-label-sm font-medium text-right px-3 py-2">
                          due
                        </th>
                        <th scope="col" className="hud-label-sm font-medium text-right px-3 py-2">
                          stability
                        </th>
                        <th scope="col" className="hud-label-sm font-medium text-right px-3 py-2">
                          difficulty
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-subline">
                      {queue.slice(0, 4).map((r, i) => (
                        <tr key={i}>
                          <td className="px-3 py-2 text-[12px] text-dim whitespace-nowrap">
                            {r.studentName}
                          </td>
                          <td className="px-3 py-2 mono text-[11px] text-faint text-right whitespace-nowrap">
                            {r.dueInDays}d
                          </td>
                          <td className="px-3 py-2 mono text-[11px] text-faint text-right whitespace-nowrap">
                            {r.stability}
                          </td>
                          <td className="px-3 py-2 mono text-[11px] text-faint text-right whitespace-nowrap">
                            {r.difficulty}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {queue.length === 0 && (
                    <p className="px-3 py-2 text-[12px] text-faint">
                      queue forms as students finish
                    </p>
                  )}
                </div>
              </div>

              <div>
                <p className="hud-label mb-2">herald — parent note drafts</p>
                <p className="mono text-[10px] text-faint mb-3 leading-relaxed">
                  template drafts — each must pass a grade-&le;8 readability gate before it
                  ships
                </p>
                <div className="space-y-3">
                  {snap.heralds.slice(0, 2).map((h, i) => (
                    <div
                      key={i}
                      className="inset p-4 relative border-l-2 border-l-violet-400/50"
                    >
                      <span
                        aria-hidden="true"
                        className="mono text-violet-300/50 text-[20px] leading-none absolute top-3 right-3.5"
                      >
                        &rdquo;
                      </span>
                      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 mb-2 pr-6">
                        <p className="mono text-[10px] text-faint">
                          for {h.studentName}
                        </p>
                        <span
                          className={`mono text-[10px] px-1.5 py-0.5 rounded border ${
                            h.passed
                              ? "bg-lime-400/10 text-lime-300 border-lime-400/30"
                              : "bg-amber-500/10 text-amber-400 border-amber-500/30"
                          }`}
                        >
                          grade {h.gradeLevel} · gate {h.passed ? "passed" : "held"}
                        </span>
                      </div>
                      <p className="text-[12.5px] text-dim leading-relaxed">{h.text}</p>
                    </div>
                  ))}
                  {snap.heralds.length === 0 && (
                    <p className="inset p-3 text-[12px] text-faint">
                      notes draft when the scan completes
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </HudPanel>
    </div>
  );
}
