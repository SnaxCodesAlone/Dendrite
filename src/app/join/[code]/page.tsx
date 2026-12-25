"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ITEMS } from "@/lib/data/items";
import type { StudentItem } from "@/lib/data/kits";
import HudPanel from "@/components/ui/HudPanel";
import Magnetic from "@/components/ui/Magnetic";
import ProgressRing, { type RingAccent } from "@/components/ui/ProgressRing";
import Reveal from "@/components/ui/Reveal";
import TypeLine from "@/components/ui/TypeLine";

interface JoinResult {
  name: string;
  correct: number;
  total: number;
  strongest: string | null;
  weakest: string | null;
  diagnosis: {
    name: string;
    short: string;
    description: string;
    quote: string;
  } | null;
  undetected: number;
}

interface RoomInfo {
  className: string;
  topic: string;
  itemCount: number;
  minutes: number;
}

const draftKey = (code: string) => `dendrite:draft:${code}`;

/*
 * The cinematic layer of the student mission run. Everything this page adds
 * visually is namespaced .mr-* and lives here — globals.css and the Tailwind
 * config stay untouched.
 */
const MISSION_CSS = `
/* ===== DENDRITE · student mission run ===== */

/* --- fields: inset glass with a cyan focus ring --- */
.mr-field {
  background: rgba(17,24,48,0.55); border: 1px solid rgba(125,145,255,0.18); border-radius: 12px;
  caret-color: #22d3ee;
  transition: border-color 200ms var(--ease-out), box-shadow 200ms var(--ease-out), background-color 200ms var(--ease-out);
}
.mr-field:hover { border-color: rgba(125,145,255,0.36); }
.mr-field:focus {
  border-color: rgba(34,211,238,0.5); outline: none; background: rgba(17,24,48,0.85);
  box-shadow: 0 0 0 4px rgba(34,211,238,0.10), 0 0 28px rgba(34,211,238,0.16);
}

/* the writing surface: a faint blueprint grid under mono ink */
.mr-answer textarea.mr-field {
  background-image:
    linear-gradient(rgba(125,145,255,0.08) 1px, transparent 1px),
    linear-gradient(90deg, rgba(125,145,255,0.08) 1px, transparent 1px);
  background-size: 26px 26px;
}
.mr-caret {
  position: absolute; left: 18px; right: 18px; bottom: 3px; height: 2px; border-radius: 2px;
  background: linear-gradient(90deg, #22d3ee, rgba(34,211,238,0.12));
  opacity: 0; transition: opacity 200ms; pointer-events: none;
}
.mr-answer:focus-within .mr-caret { opacity: 1; animation: pulseGlow 1.3s ease-in-out infinite; }

/* --- choice pills: huge touch targets --- */
.mr-pill {
  flex: 1 1 0; min-height: 68px; display: inline-flex; align-items: center; justify-content: center;
  border-radius: 14px; border: 1px solid rgba(125,145,255,0.22);
  background: rgba(13,19,34,0.5); color: #97a3c4;
  transition: transform 160ms var(--ease-out), border-color 160ms, box-shadow 160ms,
    background-color 160ms, color 160ms;
}
.mr-pill:hover {
  transform: translateY(-1px); color: #edf1fd; border-color: rgba(125,145,255,0.45);
  background: rgba(13,19,34,0.78);
}
.mr-pill:active { transform: translateY(0) scale(0.98); }
.mr-pill.is-on {
  color: #edf1fd; border-color: rgba(34,211,238,0.75); background: rgba(34,211,238,0.10);
  box-shadow: inset 0 0 26px rgba(34,211,238,0.14), 0 0 26px rgba(34,211,238,0.25);
}

/* --- station rail: a lit line between station nodes --- */
.mr-rail-track {
  position: absolute; top: 50%; height: 1px; background: rgba(125,145,255,0.16);
  left: calc(var(--seg) / 2); right: calc(var(--seg) / 2);
}
.mr-rail-fill {
  position: absolute; top: 50%; height: 1px;
  left: calc(var(--seg) / 2); right: calc(var(--seg) / 2);
  transform-origin: left center;
  background: linear-gradient(90deg, #22d3ee, #8b5cf6);
  box-shadow: 0 0 12px rgba(34,211,238,0.45);
  transition: transform 600ms var(--ease-reveal);
}
.mr-node {
  width: 10px; height: 10px; border-radius: 50%; background: rgba(125,145,255,0.22);
  box-shadow: 0 0 0 3px rgba(5,7,15,0.9);
  transition: background-color 300ms, box-shadow 300ms;
}
.mr-node.is-done { background: #a3e635; box-shadow: 0 0 0 3px rgba(5,7,15,0.9), 0 0 12px rgba(163,230,53,0.55); }
.mr-node.is-now {
  background: #22d3ee; box-shadow: 0 0 0 3px rgba(5,7,15,0.9), 0 0 14px rgba(34,211,238,0.8);
  animation: pulseGlow 1.6s ease-in-out infinite;
}

/* --- the station card: one question at a time, slides in from the right --- */
.mr-card-in { animation: mr-card-in 560ms var(--ease-reveal) both; }
@keyframes mr-card-in { from { opacity: 0; transform: translateX(42px); } to { opacity: 1; transform: none; } }
.mr-card.is-confirming {
  box-shadow: 0 0 0 1px rgba(163,230,53,0.4), 0 0 46px rgba(163,230,53,0.20),
    inset 0 1px 0 rgba(160,180,255,0.08) !important;
}

/* --- the confirm micro-burst --- */
.mr-confirm {
  position: absolute; inset: 0; z-index: 6; display: flex; align-items: center; justify-content: center;
  pointer-events: none; border-radius: inherit; overflow: hidden;
}
.mr-confirm-flash {
  position: absolute; inset: 0;
  background: radial-gradient(circle at 50% 58%, rgba(163,230,53,0.16), transparent 62%);
  animation: mr-flash 480ms var(--ease-out) both;
}
@keyframes mr-flash { from { opacity: 0; } 35% { opacity: 1; } to { opacity: 0; } }
.mr-check {
  width: 78px; height: 78px; border-radius: 50%;
  display: flex; align-items: center; justify-content: center;
  color: #a3e635; border: 1px solid rgba(163,230,53,0.6); background: rgba(8,12,22,0.92);
  box-shadow: 0 0 44px rgba(163,230,53,0.35), inset 0 0 26px rgba(163,230,53,0.10);
  animation: mr-check 480ms var(--ease-spring) both;
}
@keyframes mr-check { from { opacity: 0; transform: scale(0.55); } 40% { opacity: 1; } to { opacity: 0; transform: scale(1.14); } }

/* --- CTA: cyan beam with a sheen sweep --- */
.mr-cta {
  position: relative; overflow: hidden; isolation: isolate;
  display: inline-flex; align-items: center; justify-content: center; gap: 8px;
  color: #04121a; font-weight: 600; border-radius: 12px;
  background: linear-gradient(135deg, #67e8f9 0%, #22d3ee 55%, #06b6d4 100%);
  border: 1px solid rgba(34,211,238,0.6);
  box-shadow: 0 0 26px rgba(34,211,238,0.26), inset 0 1px 0 rgba(255,255,255,0.28);
  transition: transform 180ms var(--ease-out), box-shadow 180ms var(--ease-out), opacity 180ms;
}
.mr-cta::after {
  content: ""; position: absolute; top: 0; bottom: 0; left: -70%; width: 45%;
  background: linear-gradient(105deg, transparent, rgba(255,255,255,0.4), transparent);
  transform: skewX(-18deg); pointer-events: none;
}
.mr-cta:hover:not(:disabled) { transform: translateY(-1px);
  box-shadow: 0 0 42px rgba(34,211,238,0.42), inset 0 1px 0 rgba(255,255,255,0.28); }
.mr-cta:hover:not(:disabled)::after { animation: mr-sheen 0.85s var(--ease-reveal); }
.mr-cta:active:not(:disabled) { transform: translateY(0) scale(0.98); }
.mr-cta:disabled { opacity: 0.45; cursor: not-allowed; box-shadow: none; }
@keyframes mr-sheen { to { left: 135%; } }

/* --- skill chips --- */
.mr-chip {
  display: inline-flex; align-items: center; gap: 8px; padding: 7px 14px; border-radius: 9999px;
  border: 1px solid; font-family: var(--font-mono); font-size: 11px;
  letter-spacing: 0.1em; text-transform: uppercase;
}
.mr-chip.is-lime { color: #d9f99d; border-color: rgba(163,230,53,0.35); background: rgba(163,230,53,0.07); }
.mr-chip.is-amber { color: #fde68a; border-color: rgba(245,158,11,0.35); background: rgba(245,158,11,0.07); }

/* --- the radar (agents-analyzing interstitial) --- */
.mr-radar {
  position: relative; width: 124px; height: 124px; border-radius: 50%;
  border: 1px solid rgba(139,92,246,0.3); flex: none;
  box-shadow: inset 0 0 28px rgba(139,92,246,0.10), 0 0 32px rgba(139,92,246,0.14);
}
.mr-radar::before, .mr-radar::after { content: ""; position: absolute; background: rgba(139,92,246,0.22); }
.mr-radar::before { left: 9%; right: 9%; top: 50%; height: 1px; }
.mr-radar::after { top: 9%; bottom: 9%; left: 50%; width: 1px; }
.mr-radar-ring { position: absolute; inset: 19%; border-radius: 50%; border: 1px solid rgba(139,92,246,0.22); }
.mr-radar-sweep {
  position: absolute; inset: 1px; border-radius: 50%;
  background: conic-gradient(from 0deg, rgba(139,92,246,0.55), rgba(34,211,238,0.2) 55deg, transparent 120deg);
  animation: mr-sweep 1.5s linear infinite;
}
@keyframes mr-sweep { to { transform: rotate(360deg); } }
.mr-sat {
  position: absolute; left: 50%; top: 50%; width: 7px; height: 7px; margin: -3.5px 0 0 -3.5px;
  border-radius: 50%; background: #67e8f9; box-shadow: 0 0 10px rgba(103,232,249,0.85);
  animation: orbit 3.4s linear infinite;
}

/* --- staged status lines --- */
.mr-stage {
  display: flex; align-items: center; gap: 9px;
  font-family: var(--font-mono); font-size: 11.5px; letter-spacing: 0.04em; color: #97a3c4;
  animation: mr-stage-in 420ms var(--ease-reveal) both;
}
@keyframes mr-stage-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
.mr-stage .mr-stage-dot { width: 6px; height: 6px; border-radius: 50%; background: currentColor; flex: none; }
.mr-stage.is-done { color: rgba(151,163,196,0.62); }
.mr-stage.is-done .mr-stage-dot { background: #a3e635; box-shadow: 0 0 7px rgba(163,230,53,0.5); }
.mr-stage.is-active { color: #edf1fd; }
.mr-stage.is-active .mr-stage-dot {
  background: #22d3ee; box-shadow: 0 0 9px rgba(34,211,238,0.8);
  animation: pulseGlow 1.1s ease-in-out infinite;
}

/* --- verdict stamp on the case file --- */
.mr-stamp {
  position: absolute; top: 14px; right: 16px; transform: rotate(-8deg);
  padding: 4px 10px; border: 1.5px solid rgba(244,63,94,0.55); border-radius: 6px;
  color: #fda4af; font-family: var(--font-mono); font-size: 10px; font-weight: 600;
  letter-spacing: 0.3em; text-transform: uppercase;
  text-shadow: 0 0 12px rgba(244,63,94,0.4);
}

/* --- motion budget: the run holds still when asked to --- */
@media (prefers-reduced-motion: reduce) {
  .mr-card-in, .mr-confirm-flash, .mr-check, .mr-radar-sweep, .mr-sat,
  .mr-stage, .mr-node.is-now, .mr-caret { animation: none !important; }
  .mr-rail-fill { transition: none; }
  .mr-cta:hover:not(:disabled)::after { animation: none !important; }
}
`;

/** the agents report in a fixed order — deterministic copy, no surprises */
const AGENT_STAGES = [
  { who: "scribe", text: "parsing your written reasoning" },
  { who: "tracer", text: "tracing skill signals across items" },
  { who: "pathologist", text: "cross-referencing documented misconceptions" },
  { who: "pattern engine", text: "compiling your case file" },
] as const;

/** celebration burst geometry (reuses .burst-dot from globals) */
const BURST: { x: string; y: string; c: string }[] = [
  { x: "96px", y: "-18px", c: "rgba(163,230,53,0.9)" },
  { x: "44px", y: "-88px", c: "rgba(34,211,238,0.9)" },
  { x: "-52px", y: "-74px", c: "rgba(139,92,246,0.9)" },
  { x: "-104px", y: "-10px", c: "rgba(163,230,53,0.9)" },
  { x: "-64px", y: "58px", c: "rgba(34,211,238,0.9)" },
  { x: "10px", y: "92px", c: "rgba(139,92,246,0.9)" },
  { x: "70px", y: "64px", c: "rgba(163,230,53,0.9)" },
  { x: "108px", y: "34px", c: "rgba(34,211,238,0.9)" },
];

export default function Join() {
  const pathname = usePathname();
  const code = pathname?.split("/").pop() ?? "DEN-4721";
  const [phase, setPhase] = useState<"name" | "scan" | "sending" | "done">("name");
  const [room, setRoom] = useState<RoomInfo | null>(null);
  const [dead, setDead] = useState(false);
  const [items, setItems] = useState<StudentItem[]>(ITEMS);
  const [name, setName] = useState("");
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [value, setValue] = useState("");
  const [result, setResult] = useState<JoinResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [stage, setStage] = useState(0);
  const resultHeadingRef = useRef<HTMLHeadingElement>(null);
  const confirmingRef = useRef(false);

  // a refresh on gym-floor wifi must not eat a kid's eight answers
  useEffect(() => {
    // preflight: a dead room code must fail NOW, not after 8 questions —
    // but a room created seconds ago can 404 on one isolate while it lives
    // on another (serverless sharding), so look a few times before calling
    // the code dead
    (async () => {
      try {
        let r: Response | null = null;
        for (let attempt = 0; attempt < 3; attempt++) {
          r = await fetch(`/api/scan/${code}`, { cache: "no-store" });
          if (r.status !== 404) break;
          if (attempt < 2) await new Promise((res) => setTimeout(res, 400 * (attempt + 1)));
        }
        if (r?.status === 404) {
          setDead(true);
          return;
        }
        const d = r ? await r.json() : null;
        if (d && typeof d.className === "string") {
          setRoom({
            className: d.className,
            topic: d.topic,
            itemCount: d.kit?.itemCount ?? ITEMS.length,
            minutes: d.kit?.minutes ?? 3,
          });
          if (Array.isArray(d.items) && d.items.length) setItems(d.items);
        }
      } catch {
        /* offline — let the submit path surface the real error */
      }
    })();
    try {
      const raw = sessionStorage.getItem(draftKey(code));
      if (raw) {
        const d = JSON.parse(raw);
        setName(d.name ?? "");
        setAnswers(d.answers ?? {});
        setIdx(d.idx ?? 0);
        if ((d.name ?? "").trim().length >= 2) setPhase("scan");
      }
    } catch {
      /* corrupted draft — start fresh */
    }
  }, [code]);
  useEffect(() => {
    if (phase === "scan")
      try {
        sessionStorage.setItem(draftKey(code), JSON.stringify({ name, answers, idx, value }));
      } catch {
        /* private mode — no persistence */
      }
  }, [phase, code, name, answers, idx, value]);

  // the interstitial's staged status lines march while the agents work
  useEffect(() => {
    if (phase !== "sending") return;
    setStage(0);
    const t = window.setInterval(() => {
      setStage((s) => Math.min(s + 1, AGENT_STAGES.length - 1));
    }, 720);
    return () => window.clearInterval(t);
  }, [phase]);

  // announce the result and move focus to it
  useEffect(() => {
    if (phase === "done") resultHeadingRef.current?.focus();
  }, [phase]);

  const item = items[idx];
  // rail fill reaches the CURRENT station; the last station lights it fully
  const railFill = items.length > 1 ? idx / (items.length - 1) : 1;
  // Enter-to-advance is a desktop convention — on touch, the return key must newline
  const coarse =
    typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

  async function submitAll(final: Record<string, string>) {
    setPhase("sending");
    const ctrl = new AbortController();
    const to = setTimeout(() => ctrl.abort(), 20000);
    try {
      let r = await fetch(`/api/scan/${code}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, answers: final }),
        signal: ctrl.signal,
      });
      // a fresh room can 404 on one isolate while living on another —
      // retry the submit rather than bounce eight answered questions
      for (let attempt = 0; attempt < 3 && r.status === 404; attempt++) {
        await new Promise((res) => setTimeout(res, 500 * (attempt + 1)));
        r = await fetch(`/api/scan/${code}/join`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, answers: final }),
          signal: ctrl.signal,
        });
      }
      if (!r.ok) {
        // surface the server's honest reason (class full, throttled) — never mask it
        const why = await r.json().catch(() => null);
        throw new Error(why?.error || "couldn't reach the scan — check your connection and try again");
      }
      const data = await r.json();
      setResult(data);
      setPhase("done");
      try {
        sessionStorage.removeItem(draftKey(code));
      } catch {
        /* ignore */
      }
    } catch (e) {
      setError(
        e instanceof Error && e.name === "AbortError"
          ? "the scan is taking too long — check your connection and try again"
          : e instanceof Error
          ? e.message
          : "couldn't reach the scan — try again"
      );
      setValue(final[item.id] ?? ""); // restore what they wrote — retry isn't a blank box
      setPhase("scan");
    } finally {
      clearTimeout(to);
    }
  }

  function next() {
    if (confirmingRef.current) return;
    const final = { ...answers };
    if (value.trim()) final[item.id] = value.trim();
    setValue("");
    if (idx + 1 >= items.length) {
      setAnswers(final);
      void submitAll(final);
    } else {
      setAnswers(final);
      setIdx(idx + 1);
    }
  }

  /** a submitted station earns a confirm micro-burst, then the run slides on */
  function confirmNext() {
    if (confirmingRef.current) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      next();
      return;
    }
    confirmingRef.current = true;
    setConfirming(true);
    window.setTimeout(() => {
      confirmingRef.current = false;
      setConfirming(false);
      next();
    }, 480);
  }

  /** tap a completed station to revisit that answer */
  function revisit(i: number) {
    if (i >= idx || confirmingRef.current) return;
    const merged = { ...answers };
    if (value.trim()) merged[item.id] = value.trim();
    setAnswers(merged);
    setIdx(i);
    setValue(answers[items[i].id] ?? "");
  }

  if (dead) {
    return (
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-5 sm:px-6 py-8">
        <style dangerouslySetInnerHTML={{ __html: MISSION_CSS }} />
        <Reveal className="w-full max-w-md">
          <HudPanel accent="rose" label="signal lost" className="rounded-2xl text-center p-8 sm:p-10">
            <h1 className="font-display font-bold text-4xl sm:text-[44px] leading-[1.05] tracking-[-0.03em] mt-2">
              No scan is open under
              <span className="block serif-accent text-signal font-normal mt-2">{code}</span>
            </h1>
            <p className="text-dim mt-5 leading-relaxed text-[15px]">
              Check the code on the board — or ask your teacher to reopen the room.
              The live demo is always open at <span className="mono text-signal">DEN-4721</span>.
            </p>
            <div className="mt-7">
              <Magnetic strength={5} radius={110}>
                <Link
                  href="/join/DEN-4721"
                  className="mr-cta px-8 py-4 mono text-[13px] tracking-[0.2em] uppercase"
                >
                  join the live demo instead →
                </Link>
              </Magnetic>
            </div>
          </HudPanel>
        </Reveal>
      </main>
    );
  }

  return (
    <main className="relative z-10 flex-1 flex flex-col">
      <style dangerouslySetInnerHTML={{ __html: MISSION_CSS }} />
      <h1 className="sr-only">Student scan · {code}</h1>

      {phase === "name" && (
        <section className="relative z-10 flex-1 flex flex-col items-center justify-center px-5 sm:px-6 py-8">
          <Reveal className="w-full max-w-md">
            <HudPanel accent="lime" label="mission briefing" className="rounded-2xl">
              <p className="hud-label-sm mt-1">
                {room ? `${room.className} · ${room.topic}` : "grade 7 fractions"}
              </p>
              <h1 className="font-display font-bold text-[38px] sm:text-[50px] leading-[1.04] tracking-[-0.03em] mt-3">
                {(room?.itemCount ?? items.length)} question{(room?.itemCount ?? items.length) === 1 ? "" : "s"}.
                <span className="block serif-accent text-signal font-normal mt-1">
                  about {room?.minutes ?? 3} minute{(room?.minutes ?? 3) === 1 ? "" : "s"}.
                </span>
              </h1>
              <p className="text-dim mt-5 leading-relaxed text-[15px]">
                No grades. No right-answer pressure. Write your answer and how you got it —
                even a guess helps your teacher see how the class thinks.
              </p>
              <input
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && name.trim().length >= 2 && setPhase("scan")}
                placeholder="your first name…"
                aria-label="Your first name"
                autoComplete="given-name"
                enterKeyHint="go"
                spellCheck={false}
                className="mr-field w-full mt-6 px-5 py-4 text-[17px] outline-none placeholder:text-faint"
                maxLength={24}
              />
              <div className="mt-3">
                <Magnetic strength={5} radius={100} className="w-full">
                  <button
                    onClick={() => name.trim().length >= 2 && setPhase("scan")}
                    disabled={name.trim().length < 2}
                    className="mr-cta w-full py-4 mono text-[13px] tracking-[0.22em] uppercase"
                  >
                    begin the run →
                  </button>
                </Magnetic>
              </div>
              <p className="mono text-[10px] text-faint mt-4 text-center tracking-[0.08em]">
                answers are read by 8 diagnostic agents in real time
              </p>
            </HudPanel>
          </Reveal>
        </section>
      )}

      {phase === "scan" && (
        <section className="relative z-10 flex-1 flex flex-col px-4 sm:px-6 pb-6 max-w-lg w-full mx-auto">
          {/* the station rail: how far you've come, and the way back */}
          <div className="mt-2 px-0.5">
            <div className="flex items-center justify-between" aria-live="polite">
              <span className="mono text-[11px] font-medium tracking-[0.14em] uppercase text-dim">
                station {idx + 1} / {items.length}
              </span>
              <span className="mono text-[11px] text-faint flex items-center gap-2">
                <span className="live-dot flat" aria-hidden="true" />
                ⟨scribe⟩ is listening
              </span>
            </div>
            {/* station nodes — tap a lit station to revisit that answer.
                The 10px nodes sit inside 44px-tall hit areas so phone thumbs work. */}
            <div
              className="relative flex mt-1"
              role="group"
              aria-label="mission progress — tap a lit station to revisit that answer"
              style={{ "--seg": `${100 / items.length}%` } as CSSProperties}
            >
              <span className="mr-rail-track" aria-hidden="true" />
              <span
                className="mr-rail-fill"
                aria-hidden="true"
                style={{ transform: `scaleX(${railFill})` }}
              />
              {items.map((it, i) => (
                <button
                  key={it.id}
                  aria-label={`back to station ${i + 1}`}
                  disabled={i >= idx}
                  onClick={() => revisit(i)}
                  className="relative h-11 flex-1 flex items-center justify-center group disabled:cursor-default"
                >
                  <span
                    className={`mr-node ${
                      i < idx ? "is-done" : i === idx ? "is-now" : ""
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>

          {/* the station card: one question at a time */}
          <HudPanel
            key={item.id}
            accent="cyan"
            label={`station ${idx + 1} · transmit`}
            className={`mr-card mr-card-in rounded-2xl mt-4 flex-1 flex flex-col justify-center ${
              confirming ? "is-confirming" : ""
            }`}
          >
            <h2 className="serif-accent text-[32px] sm:text-[44px] leading-[1.08] text-ink text-balance break-words">
              {item.prompt}
            </h2>
            <p className="font-display text-[16px] text-dim mt-3 leading-relaxed">{item.ask}</p>
            {item.type === "choice" && item.options && (
              <div className="flex flex-col sm:flex-row gap-2.5 mt-6">
                {item.options.map((o) => (
                  <button
                    key={o}
                    onClick={() => setValue(value.startsWith(o) ? value : `${o} — `)}
                    className={`mr-pill mono text-lg ${value.startsWith(o) ? "is-on" : ""}`}
                  >
                    {o}
                  </button>
                ))}
              </div>
            )}
            <div className="mr-answer relative mt-5">
              <textarea
                autoFocus
                value={value}
                onChange={(e) => setValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !coarse) {
                    e.preventDefault();
                    confirmNext();
                  }
                }}
                enterKeyHint="next"
                aria-label="Your answer and reasoning"
                placeholder={"e.g. 11/12 — i made the bottoms the same first…"}
                rows={3}
                className="mr-field w-full mono text-[16px] px-5 py-4 outline-none resize-none placeholder:text-faint"
              />
              <span className="mr-caret" aria-hidden="true" />
            </div>
            <button
              onClick={confirmNext}
              disabled={confirming}
              className="mr-cta w-full mt-4 py-4 mono text-[13px] tracking-[0.22em] uppercase"
            >
              {confirming
                ? "locked in — advancing"
                : idx + 1 >= items.length
                ? "transmit answers →"
                : "confirm & advance →"}
            </button>
            <button
              onClick={() => {
                setValue("");
                next();
              }}
              className="mono text-[11px] text-faint mt-3 mx-auto block hover:text-dim transition-colors py-2 px-3"
            >
              not sure — skip this one
            </button>
            {error && (
              <p role="alert" className="text-bad text-[13px] mt-3 text-center">
                {error}
              </p>
            )}

            {/* the confirm micro-burst: flash, check, dots — then the next station */}
            {confirming && (
              <div className="mr-confirm" aria-hidden="true">
                <span className="mr-confirm-flash" />
                <span className="mr-check">
                  <svg width="30" height="30" viewBox="0 0 24 24" fill="none">
                    <path
                      d="M4.5 12.5l5 5 10-11"
                      stroke="currentColor"
                      strokeWidth="2.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </span>
                {BURST.map((d, i) => (
                  <i
                    key={i}
                    className="burst-dot"
                    style={
                      {
                        "--bx": d.x,
                        "--by": d.y,
                        background: d.c,
                        boxShadow: `0 0 10px ${d.c}`,
                        animationDelay: `${i * 30}ms`,
                      } as CSSProperties
                    }
                  />
                ))}
              </div>
            )}
          </HudPanel>
        </section>
      )}

      {phase === "sending" && (
        <section className="relative z-10 flex-1 flex flex-col items-center justify-center px-5 sm:px-6 py-8">
          <Reveal className="w-full max-w-md">
            <HudPanel accent="violet" label="uplink active" className="rounded-2xl">
              <div className="flex items-center gap-6">
                <div className="mr-radar" aria-hidden="true">
                  <span className="mr-radar-ring" />
                  <span className="mr-radar-sweep" />
                  <span className="mr-sat" style={{ "--orbit-r": "56px" } as CSSProperties} />
                </div>
                <div className="min-w-0">
                  <p className="mono text-[12px] text-dim leading-relaxed">
                    <span className="text-faint">$</span> transmitting{" "}
                    {Object.keys(answers).length || "…"} answers…
                  </p>
                  <div className="mt-3 space-y-1.5">
                    {AGENT_STAGES.slice(0, stage + 1).map((s, i) => (
                      <p
                        key={s.who}
                        className={`mr-stage ${i === stage ? "is-active" : "is-done"}`}
                      >
                        <span className="mr-stage-dot" aria-hidden="true" />
                        <span>
                          ⟨{s.who}⟩ {s.text}
                          {i === stage ? "…" : " · done"}
                        </span>
                      </p>
                    ))}
                  </div>
                </div>
              </div>
              <p className="mono text-[11px] text-faint mt-6 text-center min-h-[16px]">
                <TypeLine text="agents analyzing — hold this channel open" speed={22} />
              </p>
            </HudPanel>
          </Reveal>
        </section>
      )}

      {phase === "done" && result && (
        <section
          aria-live="polite"
          className="relative z-10 flex-1 flex flex-col items-center justify-center px-5 sm:px-6 py-10"
        >
          <div className="relative w-full max-w-md">
            {/* score ring + one-shot celebration burst */}
            <Reveal className="flex flex-col items-center text-center">
              <div className="relative">
                <div
                  className="absolute left-1/2 top-1/2 pointer-events-none"
                  aria-hidden="true"
                >
                  {BURST.map((d, i) => (
                    <i
                      key={i}
                      className="burst-dot"
                      style={
                        {
                          "--bx": d.x,
                          "--by": d.y,
                          background: d.c,
                          boxShadow: `0 0 10px ${d.c}`,
                          animationDelay: `${i * 40}ms`,
                        } as CSSProperties
                      }
                    />
                  ))}
                </div>
                <ProgressRing
                  value={result.total > 0 ? (result.correct / result.total) * 100 : 0}
                  size={136}
                  stroke={9}
                  accent={
                    (result.total > 0
                      ? (result.correct / result.total) * 100 >= 70
                        ? "lime"
                        : (result.correct / result.total) * 100 >= 40
                        ? "cyan"
                        : "amber"
                      : "cyan") as RingAccent
                  }
                  duration={1100}
                  label={
                    <span className="flex flex-col items-center leading-none">
                      <span className="font-semibold text-[30px]">
                        {result.correct}
                        <span className="text-[16px] text-dim">/{result.total}</span>
                      </span>
                      <span className="mt-1.5 font-mono text-[9px] uppercase tracking-[0.24em] text-faint">
                        on target
                      </span>
                    </span>
                  }
                />
              </div>
              <p className="hud-label mt-5">scan complete · station log closed</p>
              <h1
                ref={resultHeadingRef}
                tabIndex={-1}
                className="font-display font-bold text-[34px] sm:text-[42px] leading-[1.06] tracking-[-0.03em] mt-3 outline-none"
              >
                {result.name}, the scan found{" "}
                <span className="serif-accent grad-text animate-gradShift">
                  {result.diagnosis ? "your pattern" : "your next step"}
                </span>
                .
              </h1>
              <div className="flex flex-wrap items-center justify-center gap-2.5 mt-5">
                {result.strongest && (
                  <span className="mr-chip is-lime">
                    <span
                      className="inline-block h-1.5 w-1.5 rounded-full bg-lime-400 shadow-[0_0_8px_rgba(163,230,53,0.8)]"
                      aria-hidden="true"
                    />
                    strongest signal · {result.strongest.toLowerCase()}
                  </span>
                )}
                {result.weakest && (
                  <span className="mr-chip is-amber">
                    <span
                      className="inline-block h-1.5 w-1.5 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(245,158,11,0.8)]"
                      aria-hidden="true"
                    />
                    practice target · {result.weakest.toLowerCase()}
                  </span>
                )}
              </div>
            </Reveal>

            {/* THE VERDICT — the case file, stamped */}
            {result.diagnosis ? (
              <Reveal delay={140}>
                <HudPanel
                  accent="rose"
                  scan
                  label="case file · misconception verdict"
                  className="rounded-2xl mt-6 text-left"
                >
                  <span className="mr-stamp" aria-hidden="true">
                    confirmed
                  </span>
                  <h2 className="font-display font-bold text-[26px] sm:text-[28px] tracking-[-0.02em] leading-tight mt-1 pr-24">
                    {result.diagnosis.name}
                  </h2>
                  <p className="text-[13px] text-dim mt-2 leading-relaxed">
                    {result.diagnosis.short}.
                  </p>
                  <div className="mt-4 rounded-lg border border-rose-400/20 bg-rose-400/[0.05] px-4 py-3.5">
                    <p className="serif-accent text-[19px] leading-snug text-ink">
                      &ldquo;{result.diagnosis.quote}&rdquo;
                    </p>
                    <p className="mono text-[10px] text-faint mt-2.5 tracking-[0.08em]">
                      — your own words, from the scan
                    </p>
                  </div>
                </HudPanel>
              </Reveal>
            ) : (
              <Reveal delay={140}>
                <HudPanel
                  accent="cyan"
                  label="case file · verdict"
                  className="rounded-2xl mt-6 text-left"
                >
                  <p className="text-[14px] text-dim leading-relaxed">
                    No documented misconception matched your reasoning —{" "}
                    {result.undetected > 0 ? "your misses look like one-off slips." : "clean scan."}
                  </p>
                </HudPanel>
              </Reveal>
            )}

            {/* the recap — what to show your teacher */}
            <Reveal delay={220}>
              <HudPanel
                accent="lime"
                label="after-action · share with your teacher"
                className="rounded-2xl mt-4 text-left"
              >
                <p className="text-[14px] text-dim leading-relaxed">
                  {result.strongest ? (
                    <>
                      Your strongest skill:{" "}
                      <span className="text-ink">{result.strongest.toLowerCase()}</span>.
                      {result.weakest && (
                        <>
                          {" "}Next up in practice:{" "}
                          <span className="text-ink">{result.weakest.toLowerCase()}</span>.
                        </>
                      )}
                    </>
                  ) : (
                    `The next scan will map your strengths${
                      result.weakest
                        ? ` — right now the agents are focused on ${result.weakest.toLowerCase()}`
                        : ""
                    }.`
                  )}
                </p>
                <p className="text-[14px] text-dim leading-relaxed mt-3">
                  You answered {result.correct} of {result.total} on target — but the
                  number matters less than the pattern above. A 2-minute practice card is
                  scheduled for you in a couple of days, and your teacher gets the full
                  picture.
                </p>
                <div className="h-px bg-subline my-4" />
                <p className="mono text-[10px] text-faint leading-relaxed tracking-[0.08em]">
                  retrieval check scheduled · teacher briefing sent · show this screen to
                  your teacher
                </p>
              </HudPanel>
            </Reveal>

            <Reveal delay={300} className="mt-6 flex justify-center">
              <Magnetic strength={5} radius={110}>
                <Link
                  href="/app"
                  target="_blank"
                  rel="noopener"
                  className="mr-cta px-8 py-4 mono text-[13px] tracking-[0.2em] uppercase"
                >
                  see the class map — best on the big screen →
                </Link>
              </Magnetic>
            </Reveal>
          </div>
        </section>
      )}
    </main>
  );
}
