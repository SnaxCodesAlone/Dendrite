"use client";

/**
 * The Room Builder — mission prep for a live scan.
 * One HUD rail, three stages: BUILD (target + kit) → ARM (config, custom
 * items) → LAUNCH (the code-reveal moment: scramble → DEN-XXXX chip, ring
 * arming to 100, success burst, console link). A custom kit is authored
 * right here: prompts, exact answers, and the distractors-with-labels that
 * teach the Pathologist what to look for. Client-side validation mirrors
 * the server's zod schema exactly; the POST body is unchanged.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { parseRationalInput } from "@/lib/data/kits";
import GlowCard from "@/components/ui/GlowCard";
import HudPanel from "@/components/ui/HudPanel";
import Magnetic from "@/components/ui/Magnetic";
import ProgressRing from "@/components/ui/ProgressRing";
import TypeLine from "@/components/ui/TypeLine";

interface Distractor {
  value: string;
  label: string;
}
interface DraftItem {
  id: number;
  prompt: string;
  answer: string;
  distractors: Distractor[];
}

const KITS = [
  {
    id: "fractions-full",
    name: "Fractions — full diagnostic",
    stat: "8 items · ~3 min",
    blurb: "The original research bank: 5 skills, 9 documented misconceptions, full storm detection.",
    glyph: "⅗",
    bars: 5,
    caption: "5 skills · 9 traps mapped",
    accent: "cyan" as const,
  },
  {
    id: "fractions-pulse",
    name: "Fractions — quick pulse",
    stat: "4 items · ~90 s",
    blurb: "Exit-ticket depth on the four core fraction skills. Same engine, half the class time.",
    glyph: "⏱",
    bars: 4,
    caption: "4 core skills · 9-trap bank",
    accent: "violet" as const,
  },
  {
    id: "integers",
    name: "Integer operations",
    stat: "6 items · ~3 min",
    blurb: "Signed arithmetic: adding, subtracting, multiplying and dividing negatives — 4 sign misconceptions.",
    glyph: "±",
    bars: 4,
    caption: "4 operations · 4 traps mapped",
    accent: "amber" as const,
  },
];

const ACCENT_HEX: Record<string, string> = {
  cyan: "#22D3EE",
  violet: "#8B5CF6",
  amber: "#F59E0B",
  lime: "#A3E635",
};

/** the code alphabet on the server — lookalike-free (no 0/O, 1/I/L) */
const SCRAMBLE_GLYPHS = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

let uid = 1;
const blankItem = (): DraftItem => ({ id: uid++, prompt: "", answer: "", distractors: [] });

const wait = (ms: number) => new Promise<void>((res) => setTimeout(res, ms));

/* ── the designation scramble — the "DEN-" prefix holds, the four suffix
   reels flicker, then lock in left-to-right into the real code ─────────── */
function CodeScramble({ code }: { code: string | null }) {
  const [tick, setTick] = useState(0);
  const [locked, setLocked] = useState(0);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    if (mq.matches) {
      setLocked(code ? code.length : 0);
      return;
    }
    let raf = 0;
    let last = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      if (code) {
        const suffixLen = code.length - (code.indexOf("-") + 1);
        const l = Math.min(suffixLen, Math.floor(Math.max(0, now - t0 - 240) / 110));
        setLocked(l);
        if (l >= suffixLen) return; // fully resolved — stop the reels
      }
      if (now - last >= 45) {
        last = now;
        setTick((t) => t + 1);
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [code]);

  const slots = (code ?? "DEN-0000").split("");
  const prefixLen = slots.indexOf("-") + 1; // "DEN-" holds from the first frame
  return (
    <span className="tabular">
      {slots.map((ch, i) => {
        if (i < prefixLen)
          return (
            <span key={i} className={ch === "-" ? "opacity-40" : undefined}>
              {ch}
            </span>
          );
        if (code && i - prefixLen < locked) return <span key={i}>{ch}</span>;
        if (reduced && !code) return <span key={i} className="opacity-45">•</span>;
        return (
          <span key={i} className="opacity-45">
            {SCRAMBLE_GLYPHS[(tick * 7 + i * 13 + 1) % SCRAMBLE_GLYPHS.length]}
          </span>
        );
      })}
    </span>
  );
}

/* ── the success burst — expanding rings + particles, divs on GPU transforms */
const PARTICLES = Array.from({ length: 16 }, (_, i) => {
  const a = (i / 16) * Math.PI * 2 + (i % 3) * 0.35;
  const d = 74 + ((i * 37) % 58);
  return { x: Math.round(Math.cos(a) * d), y: Math.round(Math.sin(a) * d), delay: (i % 5) * 45, cyan: i % 4 === 0 };
});

function LaunchBurst() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="absolute rounded-full will-change-transform"
          style={{
            width: 84,
            height: 84,
            border: `1px solid ${i === 0 ? "rgba(163, 230, 53, 0.55)" : "rgba(34, 211, 238, 0.4)"}`,
            animation: `ripple ${950 + i * 240}ms cubic-bezier(.16,1,.3,1) ${i * 140}ms both`,
          }}
        />
      ))}
      {PARTICLES.map((p, i) => (
        <span
          key={i}
          className="burst-dot"
          style={
            {
              "--bx": `${p.x}px`,
              "--by": `${p.y}px`,
              animationDelay: `${p.delay}ms`,
              ...(p.cyan
                ? { background: "rgba(34, 211, 238, 0.9)", boxShadow: "0 0 10px rgba(34, 211, 238, 0.7)" }
                : {}),
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

type Phase = "idle" | "arming" | "code" | "burst";

export default function RoomBuilder() {
  const router = useRouter();
  const [stage, setStage] = useState(0); // 0 BUILD · 1 ARM · 2 LAUNCH
  const [className, setClassName] = useState("");
  const [topic, setTopic] = useState("");
  const [seats, setSeats] = useState(40);
  const [kitId, setKitId] = useState<string>("fractions-full");
  const [customName, setCustomName] = useState("");
  const [items, setItems] = useState<DraftItem[]>([blankItem(), blankItem()]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // the launch moment
  const [phase, setPhase] = useState<Phase>("idle");
  const [code, setCode] = useState<string | null>(null);
  const [logIdx, setLogIdx] = useState(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
    },
    []
  );

  // ---- client-side validation (mirrors the server zod schema) --------------
  const itemErrors = useMemo(() => {
    const errs: Record<number, { prompt?: string; answer?: string; distractors: string[] }> = {};
    if (kitId !== "custom") return errs;
    items.forEach((it, i) => {
      const e: { prompt?: string; answer?: string; distractors: string[] } = { distractors: [] };
      const answer = parseRationalInput(it.answer);
      if (it.prompt.trim().length < 3) e.prompt = "at least 3 characters";
      if (!answer) e.answer = "not an exact number yet";
      else
        it.distractors.forEach((d) => {
          const v = parseRationalInput(d.value);
          if (!v) e.distractors.push(`"${d.value}" is not a number`);
          else if (v.n === answer.n && v.d === answer.d)
            e.distractors.push(`"${d.value}" equals the answer`);
        });
      if (e.prompt || e.answer || e.distractors.length) errs[i] = e;
    });
    return errs;
  }, [kitId, items]);

  const validItems = kitId === "custom" ? items.filter((_, i) => !itemErrors[i]).length : 0;
  const canLaunch =
    className.trim().length >= 2 &&
    topic.trim().length >= 2 &&
    (kitId !== "custom" || validItems >= 2);

  // readouts (same strings the review has always shown)
  const chosenKit = kitId === "custom" ? null : KITS.find((k) => k.id === kitId)!;
  const scanWindow = chosenKit ? chosenKit.stat.split("· ")[1] : `~${Math.max(1, Math.round(validItems * 0.4))} min`;
  const itemCount = chosenKit ? chosenKit.stat.split(" ·")[0] : `${validItems} teacher-built`;

  const ARM_LOG = [
    `registering mission kit — ${chosenKit ? chosenKit.name.toLowerCase() : (customName.trim() || "custom kit").toLowerCase()}`,
    `seating ${seats} students`,
    "allocating room designation",
  ];

  // resolve → burst, one beat after the scramble lands
  useEffect(() => {
    if (phase !== "code" || !code) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = setTimeout(() => setPhase("burst"), reduced ? 80 : 980);
    timers.current.push(t);
    return () => clearTimeout(t);
  }, [phase, code]);

  async function launch() {
    if (!canLaunch) return;
    setBusy(true);
    setError(null);
    setCode(null);
    setLogIdx(0);
    setPhase("arming");
    try {
      const body: Record<string, unknown> = { action: "create", className, topic, seats };
      if (kitId === "custom") {
        body.kit = {
          id: "custom",
          name: customName,
          items: items.map((it) => ({
            prompt: it.prompt,
            answer: it.answer,
            distractors: it.distractors.filter((d) => d.value.trim()).map((d) => ({ value: d.value, label: d.label })),
          })),
        };
      } else {
        body.kit = { id: kitId };
      }
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const [r] = await Promise.all([
        fetch("/api/scan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
        wait(reduced ? 200 : 2200), // the arming beat — let the sequence read
      ]);
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "couldn't open the room — try again");
      setCode(data.code);
      setPhase("code");
    } catch (e) {
      setError(e instanceof Error ? e.message : "couldn't open the room — try again");
      setBusy(false);
      setPhase("idle");
    }
  }

  const RAIL = [
    { label: "BUILD", sub: "kit · target" },
    { label: "ARM", sub: kitId === "custom" ? "config · your items" : "config" },
    { label: "LAUNCH", sub: "code · console" },
  ];

  return (
    <main className="min-h-screen bg-void text-ink">
      <h1 className="sr-only">Room builder — open a scan</h1>
      <header className="glass-nav sticky top-0 z-40 min-h-14 flex items-center">
        <div className="max-w-[880px] mx-auto px-4 sm:px-6 w-full flex items-center justify-between gap-3 py-2">
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/app" title="back to mission control" className="mono text-[13px] font-medium tracking-[0.18em] shrink-0 hover:text-dim transition-colors">
              DENDRITE
            </Link>
            <span className="hidden sm:inline text-faint">/</span>
            <span className="hidden sm:inline mono text-[12px] text-dim">mission prep</span>
          </div>
          <Link href="/app" className="btn-ghost !py-2 !px-4 !text-[13px]">
            ← mission control
          </Link>
        </div>
      </header>

      <div className="max-w-[880px] mx-auto px-4 sm:px-6 py-8 sm:py-12">
        {/* ── the HUD progress rail — BUILD → ARM → LAUNCH ─────────────────── */}
        <div
          className="glass hud-corners rounded-lg px-2 sm:px-4 py-2 mb-10 flex items-center"
          role="tablist"
          aria-label="Prep stages"
        >
          {RAIL.map((s, i) => {
            const active = stage === i;
            const done = stage > i;
            return (
              <div key={s.label} className="flex items-center min-w-0 flex-1 last:flex-none">
                <button
                  onClick={() => done && setStage(i)}
                  role="tab"
                  aria-selected={active}
                  aria-label={`stage 0${i + 1} — ${s.label.toLowerCase()}`}
                  disabled={!done}
                  className={`group flex items-center gap-2.5 sm:gap-3 px-1.5 sm:px-3 py-2 rounded-md transition-colors ${
                    done ? "cursor-pointer hover:bg-white/5" : active ? "" : "opacity-45"
                  }`}
                >
                  <span
                    className={`w-8 h-8 shrink-0 rounded-md border flex items-center justify-center mono text-[11px] transition-all ${
                      active
                        ? "border-accent/70 bg-accent/10 text-accent shadow-glow-cyan animate-pulseGlow"
                        : done
                        ? "border-ok/50 bg-ok/10 text-ok"
                        : "border-subtle text-faint"
                    }`}
                  >
                    {done ? "✓" : `0${i + 1}`}
                  </span>
                  <span className="text-left min-w-0">
                    <span
                      className={`block mono text-[12px] font-medium tracking-[0.22em] ${
                        active ? "text-ink" : done ? "text-dim" : "text-faint"
                      }`}
                    >
                      {s.label}
                    </span>
                    <span className="hidden sm:block mono text-[9px] text-faint tracking-[0.08em] truncate">
                      {s.sub}
                    </span>
                  </span>
                </button>
                {i < RAIL.length - 1 && (
                  <span className="relative flex-1 h-px bg-subtle overflow-hidden mx-1 sm:mx-2">
                    <span
                      className="absolute inset-0 origin-left bg-gradient-to-r from-accent/70 to-violet-400/70 transition-transform duration-700 ease-reveal"
                      style={{ transform: `scaleX(${stage > i ? 1 : 0})` }}
                    />
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {/* ── stage 0 · BUILD — target + kit ───────────────────────────────── */}
        {stage === 0 && (
          <section key="build" className="animate-riseIn">
            <p className="hud-label mb-3">stage 01 · build</p>
            <h2 className="font-display font-semibold text-3xl sm:text-[38px] leading-[1.08] tracking-[-0.02em] max-w-[620px] text-balance">
              Choose the <span className="grad-text animate-gradShift">loadout</span><span className="serif-accent text-signal">.</span>
            </h2>
            <p className="text-dim mt-4 max-w-[540px] leading-relaxed text-[15px]">
              Curated banks run on the research taxonomy. Your own kit runs on <em className="serif-accent not-italic">your</em> labels:
              you write the questions and name the wrong answers — the agents diagnose against them.
            </p>

            <div className="mt-8 max-w-md">
              <label htmlFor="rb-topic" className="hud-label-sm block mb-1.5">topic on the board</label>
              <input
                id="rb-topic"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g. percents before break"
                maxLength={48}
                className="w-full bg-inset border border-subtle rounded-lg px-3.5 py-3 text-[15px] outline-none focus:border-accent/60 focus:shadow-glow-cyan hover:border-strongline transition-all"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-3 mt-6">
              {KITS.map((k) => {
                const on = kitId === k.id;
                return (
                  <div key={k.id} className={on ? "rounded-2xl shadow-glow-cyan" : ""}>
                    <GlowCard accent={k.accent} className="h-full">
                      <button
                        onClick={() => setKitId(k.id)}
                        aria-pressed={on}
                        className="w-full text-left p-4 sm:p-5"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <span
                            className="text-2xl leading-none transition-colors"
                            style={{ color: on ? ACCENT_HEX[k.accent] : undefined }}
                          >
                            {k.glyph}
                          </span>
                          <span className="mono text-[10px] px-2 py-0.5 rounded bg-inset border border-subtle text-faint">{k.stat}</span>
                        </div>
                        <p className="font-medium text-[15px] mt-3 leading-snug">{k.name}</p>
                        <p className="text-[12px] text-dim mt-1.5 leading-relaxed">{k.blurb}</p>
                        {/* mastery preview — bars fill when armed */}
                        <div className="mt-4">
                          <div className="flex gap-1.5" aria-hidden="true">
                            {Array.from({ length: k.bars }).map((_, b) => (
                              <span key={b} className="block h-1 flex-1 rounded-full bg-white/10 overflow-hidden relative">
                                <span
                                  className="absolute inset-0 origin-left rounded-full will-change-transform"
                                  style={{
                                    background: `linear-gradient(90deg, ${ACCENT_HEX[k.accent]}, rgba(139, 92, 246, 0.8))`,
                                    transform: `scaleX(${on ? 1 : 0.25})`,
                                    transition: `transform 550ms cubic-bezier(.16,1,.3,1) ${b * 70}ms`,
                                  }}
                                />
                              </span>
                            ))}
                          </div>
                          <div className="flex items-center justify-between mt-2">
                            <p className="mono text-[10px] text-faint">{k.caption}</p>
                            <p
                              className="mono text-[10px] tracking-[0.14em]"
                              style={{ color: on ? ACCENT_HEX[k.accent] : "rgba(138, 148, 184, 0.7)" }}
                            >
                              {on ? "◈ SELECTED" : "STANDBY"}
                            </p>
                          </div>
                        </div>
                      </button>
                    </GlowCard>
                  </div>
                );
              })}

              {/* the custom kit — full width */}
              <div className={kitId === "custom" ? "sm:col-span-2 rounded-2xl shadow-glow-lime" : "sm:col-span-2"}>
                <GlowCard accent="lime" className="h-full">
                  <button
                    onClick={() => setKitId("custom")}
                    aria-pressed={kitId === "custom"}
                    className="w-full text-left p-4 sm:p-5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span className={`text-2xl leading-none ${kitId === "custom" ? "text-signal" : "text-faint"}`}>✎</span>
                      <span className="mono text-[10px] px-2 py-0.5 rounded bg-signal/10 border border-signal/30 text-signal">2–10 items · yours</span>
                    </div>
                    <p className="font-medium text-[15px] mt-3 leading-snug">
                      Build your own kit
                      <span className="text-faint font-normal"> — any topic, your questions</span>
                    </p>
                    <p className="text-[12px] text-dim mt-1.5 leading-relaxed">
                      Write each item, its exact answer, and the wrong answers you EXPECT with a label for the
                      thinking behind each one. Students who write them get diagnosed and clustered — the full
                      pipeline on your content.
                    </p>
                    <div className="flex items-center justify-between mt-4">
                      <p className="mono text-[10px] text-faint">your prompts · your labeled traps</p>
                      <p className={`mono text-[10px] tracking-[0.14em] ${kitId === "custom" ? "text-signal" : "text-faint/70"}`}>
                        {kitId === "custom" ? "◈ SELECTED" : "STANDBY"}
                      </p>
                    </div>
                  </button>
                </GlowCard>
              </div>
            </div>

            <div className="flex gap-2 mt-10">
              <button
                onClick={() => setStage(1)}
                disabled={topic.trim().length < 2}
                className="btn-primary disabled:opacity-40 disabled:cursor-not-allowed"
              >
                arm the scan →
              </button>
            </div>
          </section>
        )}

        {/* ── stage 1 · ARM — config + custom items ────────────────────────── */}
        {stage === 1 && (
          <section key="arm" className="animate-riseIn">
            <p className="hud-label mb-3">stage 02 · arm</p>
            <h2 className="font-display font-semibold text-3xl sm:text-[38px] leading-[1.08] tracking-[-0.02em] max-w-[560px] text-balance">
              Set the <span className="grad-text animate-gradShift">room</span><span className="serif-accent text-signal">.</span>
            </h2>
            <p className="text-dim mt-4 max-w-[520px] leading-relaxed text-[15px]">
              Class name on the join screen, seats at the door, minutes on the clock.
            </p>

            <div className="grid sm:grid-cols-2 gap-4 mt-8">
              <div>
                <label htmlFor="rb-class" className="hud-label-sm block mb-1.5">class / period</label>
                <input
                  id="rb-class"
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  placeholder="e.g. 2nd period · room 118"
                  maxLength={48}
                  className="w-full bg-inset border border-subtle rounded-lg px-3.5 py-3 text-[15px] outline-none focus:border-accent/60 focus:shadow-glow-cyan hover:border-strongline transition-all"
                />
              </div>
              <div>
                <label htmlFor="rb-seats" className="hud-label-sm block mb-1.5">
                  seats — <span className="text-ink mono tabular">{seats}</span> can join
                </label>
                <input
                  id="rb-seats"
                  type="range"
                  min={10}
                  max={60}
                  step={5}
                  value={seats}
                  onChange={(e) => setSeats(Number(e.target.value))}
                  className="w-full mt-3 accent-[var(--accent-btn)]"
                />
                <div className="flex justify-between mono text-[10px] text-faint mt-1">
                  <span>10</span><span>60</span>
                </div>
              </div>
            </div>

            {/* mission readouts — scan window + item count */}
            <div className="grid grid-cols-2 gap-3 mt-4">
              <div className="inset hud-corners px-4 py-3.5">
                <p className="hud-label-sm mb-1">scan window</p>
                <p className="mono text-[18px] text-ink tabular tracking-[0.04em]">{scanWindow}</p>
              </div>
              <div className="inset hud-corners px-4 py-3.5">
                <p className="hud-label-sm mb-1">{kitId === "custom" ? "item count" : "loadout size"}</p>
                <p className="mono text-[18px] text-ink tabular tracking-[0.04em]">
                  {kitId === "custom" ? `${items.length} drafted · ${validItems} valid` : itemCount}
                </p>
              </div>
            </div>

            {/* the custom kit editor */}
            {kitId === "custom" && (
              <div className="mt-8">
                <div className="max-w-md">
                  <label htmlFor="rb-kitname" className="hud-label-sm block mb-1.5">kit name</label>
                  <input
                    id="rb-kitname"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="e.g. percents · unit 4"
                    maxLength={48}
                    className="w-full bg-inset border border-subtle rounded-lg px-3.5 py-3 text-[15px] outline-none focus:border-signal/60 focus:shadow-glow-lime hover:border-strongline transition-all"
                  />
                </div>
                <p className="text-dim mt-6 max-w-[540px] leading-relaxed text-[15px]">
                  Answers are exact — fractions (<span className="mono text-ink">11/12</span>), negatives
                  (<span className="mono text-ink">-6</span>), mixed (<span className="mono text-ink">3 1/2</span>),
                  decimals (<span className="mono text-ink">0.75</span>) all parse.
                </p>

                <div className="space-y-4 mt-6">
                  {items.map((it, i) => {
                    const errs = itemErrors[i];
                    const touched = it.prompt.length > 0 || it.answer.length > 0;
                    const ans = parseRationalInput(it.answer);
                    return (
                      <div key={it.id} className="panel p-4 sm:p-5 relative">
                        <div className="flex items-center justify-between mb-4">
                          <p className="mono text-[11px] text-faint">
                            item <span className="text-ink">0{i + 1}</span>
                          </p>
                          <div className="flex items-center gap-2">
                            {touched && !errs && <span className="mono text-[10px] text-ok">✓ valid</span>}
                            {items.length > 2 && (
                              <button
                                onClick={() => setItems((xs) => xs.filter((x) => x.id !== it.id))}
                                aria-label={`remove item ${i + 1}`}
                                className="mono text-[11px] px-2 py-1 rounded border border-subtle text-faint hover:text-bad hover:border-bad/40 transition-colors"
                              >
                                remove
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="grid sm:grid-cols-[minmax(0,1fr)_150px] gap-3">
                          <div>
                            <label htmlFor={`p-${it.id}`} className="hud-label-sm block mb-1.5">prompt</label>
                            <input
                              id={`p-${it.id}`}
                              value={it.prompt}
                              onChange={(e) => setItems((xs) => xs.map((x) => x.id === it.id ? { ...x, prompt: e.target.value } : x))}
                              placeholder="e.g. 30% of 90 = ___"
                              maxLength={140}
                              className="w-full bg-inset border border-subtle rounded-lg px-3 py-2.5 text-[14px] outline-none focus:border-signal/60 transition-colors"
                            />
                            {errs?.prompt && <p className="text-bad text-[11px] mt-1">{errs.prompt}</p>}
                          </div>
                          <div>
                            <label htmlFor={`a-${it.id}`} className="hud-label-sm block mb-1.5">exact answer</label>
                            <input
                              id={`a-${it.id}`}
                              value={it.answer}
                              onChange={(e) => setItems((xs) => xs.map((x) => x.id === it.id ? { ...x, answer: e.target.value } : x))}
                              placeholder="27"
                              maxLength={24}
                              className={`w-full bg-inset border rounded-lg px-3 py-2.5 text-[14px] mono outline-none focus:border-signal/60 transition-colors ${
                                it.answer && !ans ? "border-bad/60" : "border-subtle"
                              }`}
                            />
                            {it.answer && (
                              <p className={`mono text-[10px] mt-1 ${ans ? "text-ok" : "text-bad"}`}>
                                {ans ? (ans.d === 1 ? `= ${ans.n}` : `= ${ans.n}/${ans.d}`) : errs?.answer ?? "not a number"}
                              </p>
                            )}
                          </div>
                        </div>
                        {/* distractors */}
                        <div className="mt-4 pt-4 border-t border-subline">
                          <p className="hud-label-sm mb-2.5">
                            expected wrong answers <span className="text-faint normal-case tracking-normal">— label the thinking, get diagnoses</span>
                          </p>
                          <div className="space-y-2">
                            {it.distractors.map((d, j) => (
                              <div key={j} className="grid grid-cols-[110px_minmax(0,1fr)_auto] gap-2 items-center">
                                <input
                                  value={d.value}
                                  onChange={(e) =>
                                    setItems((xs) =>
                                      xs.map((x) =>
                                        x.id === it.id
                                          ? { ...x, distractors: x.distractors.map((dd, k) => (k === j ? { ...dd, value: e.target.value } : dd)) }
                                          : x
                                      )
                                    )
                                  }
                                  placeholder="45"
                                  aria-label={`item ${i + 1} expected wrong answer ${j + 1}`}
                                  maxLength={24}
                                  className="w-full bg-inset border border-subtle rounded-lg px-2.5 py-2 text-[13px] mono outline-none focus:border-signal/60"
                                />
                                <input
                                  value={d.label}
                                  onChange={(e) =>
                                    setItems((xs) =>
                                      xs.map((x) =>
                                        x.id === it.id
                                          ? { ...x, distractors: x.distractors.map((dd, k) => (k === j ? { ...dd, label: e.target.value } : dd)) }
                                          : x
                                      )
                                    )
                                  }
                                  placeholder="what the student who writes this is thinking…"
                                  aria-label={`item ${i + 1} wrong answer ${j + 1} label`}
                                  maxLength={60}
                                  className="w-full bg-inset border border-subtle rounded-lg px-2.5 py-2 text-[13px] outline-none focus:border-signal/60"
                                />
                                <button
                                  onClick={() =>
                                    setItems((xs) => xs.map((x) => x.id === it.id ? { ...x, distractors: x.distractors.filter((_, k) => k !== j) } : x))
                                  }
                                  aria-label={`remove wrong answer ${j + 1}`}
                                  className="mono text-[11px] px-2 py-2 rounded border border-subtle text-faint hover:text-bad hover:border-bad/40 transition-colors"
                                >
                                  ✕
                                </button>
                              </div>
                            ))}
                            {errs?.distractors.map((d, k) => (
                              <p key={k} className="text-bad text-[11px]">{d}</p>
                            ))}
                            {it.distractors.length < 4 && (
                              <button
                                onClick={() =>
                                  setItems((xs) => xs.map((x) => x.id === it.id ? { ...x, distractors: [...x.distractors, { value: "", label: "" }] } : x))
                                }
                                className="mono text-[11px] text-dim hover:text-ink px-2.5 py-1.5 rounded border border-dashed border-subtle hover:border-strongline transition-colors"
                              >
                                + expected wrong answer
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-3 mt-5">
                  <button
                    onClick={() => setItems((xs) => [...xs, blankItem()])}
                    disabled={items.length >= 10}
                    className="mono text-[12px] text-dim hover:text-ink px-3 py-2 rounded border border-dashed border-subtle hover:border-strongline transition-colors disabled:opacity-40"
                  >
                    + add item <span className="text-faint">({items.length}/10)</span>
                  </button>
                  <p className="mono text-[11px] text-faint">
                    {validItems} valid item{validItems === 1 ? "" : "s"}
                    {validItems > 0 &&
                      ` · ${items.filter((_, i) => !itemErrors[i]).reduce((a, x) => a + x.distractors.filter((d) => parseRationalInput(d.value)).length, 0)} labeled signatures`}
                  </p>
                </div>
              </div>
            )}

            <div className="flex gap-2 mt-10">
              <button onClick={() => setStage(0)} className="btn-ghost">← the kit</button>
              <button
                onClick={() => setStage(2)}
                disabled={!canLaunch}
                className="btn-primary disabled:opacity-40 disabled:cursor-not-allowed"
              >
                review →
              </button>
            </div>
          </section>
        )}

        {/* ── stage 2 · LAUNCH — review + the code-reveal moment ───────────── */}
        {stage === 2 && (
          <section key="launch" className="animate-riseIn">
            <p className="hud-label mb-3">stage 03 · launch</p>
            <h2 className="font-display font-semibold text-3xl sm:text-[38px] leading-[1.08] tracking-[-0.02em] max-w-[560px] text-balance">
              Put the code on the board<span className="serif-accent text-signal">.</span>
            </h2>

            {/* mission summary */}
            <HudPanel label="mission summary" accent="cyan" className="mt-8">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-display font-semibold text-2xl">{className.trim()}</h3>
                <span className="mono text-[11px] text-faint">{seats} seats · {scanWindow}</span>
              </div>
              <p className="text-dim text-[14px] mt-1">{topic.trim()}</p>
              <div className="grid grid-cols-3 gap-4 mt-5 pt-5 border-t border-subline">
                <div>
                  <p className="hud-label-sm mb-1">kit</p>
                  <p className="text-[13px] leading-snug">
                    {kitId === "custom" ? `Custom — ${customName.trim() || "my kit"}` : chosenKit!.name}
                  </p>
                </div>
                <div>
                  <p className="hud-label-sm mb-1">items</p>
                  <p className="text-[13px]">{itemCount}</p>
                </div>
                <div>
                  <p className="hud-label-sm mb-1">students do</p>
                  <p className="text-[13px]">write answers + reasoning · {scanWindow}</p>
                </div>
              </div>
              {kitId === "custom" && (
                <div className="mt-4 pt-4 border-t border-subline">
                  <p className="hud-label-sm mb-2">your items</p>
                  <ol className="space-y-1.5">
                    {items.filter((_, i) => !itemErrors[i]).map((x, i) => {
                      const a = parseRationalInput(x.answer);
                      return (
                        <li key={x.id} className="flex items-baseline gap-3 text-[13px]">
                          <span className="mono text-faint text-[11px] shrink-0">Q{i + 1}</span>
                          <span className="truncate">{x.prompt}</span>
                          <span className="mono text-faint text-[11px] ml-auto shrink-0">
                            = {a ? (a.d === 1 ? a.n : `${a.n}/${a.d}`) : "?"}
                            {x.distractors.filter((d) => parseRationalInput(d.value)).length > 0 &&
                              ` · ${x.distractors.filter((d) => parseRationalInput(d.value)).length} traps`}
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              )}
            </HudPanel>

            {error && <p role="alert" className="text-bad text-[13px] mt-4">{error}</p>}

            {/* ── the moment ── */}
            {phase === "idle" ? (
              <div className="flex gap-2 mt-8">
                <button onClick={() => setStage(1)} className="btn-ghost">← config</button>
                <button
                  onClick={launch}
                  disabled={!canLaunch || busy}
                  className="btn-primary disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {busy ? "opening…" : "arm & launch →"}
                </button>
              </div>
            ) : (
              <HudPanel label="launch sequence" accent={phase === "burst" ? "lime" : "cyan"} scan={phase === "arming"} className="mt-8 overflow-hidden">
                <div className="grid sm:grid-cols-[auto_minmax(0,1fr)] gap-6 sm:gap-8 items-center">
                  <div className="flex justify-center">
                    <ProgressRing
                      value={phase === "arming" ? 92 : 100}
                      size={116}
                      stroke={9}
                      duration={phase === "arming" ? 2000 : 600}
                      accent={phase === "burst" ? "lime" : "cyan"}
                      label={
                        phase === "arming" ? (
                          <span className="mono text-[11px] tracking-[0.24em] text-cyan-300 animate-pulseGlow">ARM</span>
                        ) : (
                          <span className="mono text-[11px] tracking-[0.24em] text-lime-300">100</span>
                        )
                      }
                    />
                  </div>

                  <div className="min-w-0">
                    {/* the designation chip — scramble resolving into DEN-XXXX */}
                    <div className="relative inline-flex flex-col items-start">
                      {phase === "burst" && <LaunchBurst />}
                      <p className="hud-label-sm mb-2">room designation</p>
                      <div
                        className={`inset hud-corners rounded-lg px-5 sm:px-6 py-3 mono text-[26px] sm:text-4xl font-semibold tracking-[0.16em] tabular transition-colors duration-300 ${
                          phase === "burst"
                            ? "text-signal glow-signal"
                            : "text-accent glow-accent"
                        }`}
                      >
                        <span className="sr-only">{code ? `room code ${code}` : "allocating room code"}</span>
                        <span aria-hidden="true">
                          <CodeScramble code={code} />
                        </span>
                      </div>
                    </div>

                    {/* arming log */}
                    <div className="mt-5 space-y-1 min-h-[72px]">
                      {ARM_LOG.slice(0, phase === "arming" ? logIdx : ARM_LOG.length).map((l, i) => (
                        <p key={i} className="mono text-[12px] text-faint">› {l}</p>
                      ))}
                      {phase === "arming" && logIdx < ARM_LOG.length && (
                        <p className="mono text-[12px] text-dim">
                          › <TypeLine text={ARM_LOG[logIdx]} speed={16} onDone={() => setLogIdx((n) => n + 1)} />
                        </p>
                      )}
                      {phase !== "arming" && (
                        <p className="mono text-[12px] text-signal animate-riseIn">› designation locked</p>
                      )}
                    </div>
                  </div>
                </div>

                {/* the reveal — room link + console */}
                {phase === "burst" && code && (
                  <div className="mt-6 pt-6 border-t border-subline">
                    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 animate-riseIn">
                      <p className="mono text-[12px] text-dim">
                        students join at <span className="text-ink">/join/{code}</span>
                      </p>
                      <p className="mono text-[12px] text-dim">
                        console at <span className="text-ink">/app/{code}</span>
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 mt-5 animate-riseIn" style={{ animationDelay: "90ms" }}>
                      <Magnetic>
                        <button
                          onClick={() => router.push(`/app/${code}`)}
                          className="btn-primary !text-[15px]"
                        >
                          open console <span aria-hidden="true">→</span>
                        </button>
                      </Magnetic>
                      <Link href="/app" className="btn-ghost !py-2.5 !px-4 !text-[13px]">back to mission control</Link>
                    </div>
                  </div>
                )}
              </HudPanel>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
