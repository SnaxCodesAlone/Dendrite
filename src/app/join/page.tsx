"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import HudPanel from "@/components/ui/HudPanel";
import Magnetic from "@/components/ui/Magnetic";
import Reveal from "@/components/ui/Reveal";
import TypeLine from "@/components/ui/TypeLine";

/**
 * /join — the student uplink. The bare route used to 404; now it is the
 * code-entry gate: a big DEN-XXXX keypad (auto-uppercase, per-char boxes
 * that glow as typed, auto-advance, paste-aware), a live room preflight,
 * and a hand-off to /join/[code]. Also accepts a prefilled ?code= query.
 */

const SUFFIX_RE = /^[A-Z0-9]{4}$/;

/** "den-7g4k" | "DEN7G4K" | "7g4k" → "7G4K" (or null when it can't be 4). */
function suffixOf(raw: string): string {
  const s = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return (s.startsWith("DEN") ? s.slice(3) : s).slice(0, 4);
}

/** the codes-entry layer — everything visual is namespaced .je-* and lives here */
const ENTRY_CSS = `
/* per-char boxes — glow as they fill, caret bar on the focused one */
.je-box {
  position: relative; display: flex; align-items: center; justify-content: center;
  width: clamp(54px, 15vw, 66px); height: clamp(68px, 18vw, 82px);
  border-radius: 12px; border: 1px solid rgba(125,145,255,0.20);
  background: rgba(13,19,34,0.62);
  box-shadow: inset 0 1px 0 rgba(160,180,255,0.07);
  transition: border-color 180ms var(--ease-out), box-shadow 180ms var(--ease-out),
    background-color 180ms var(--ease-out), transform 180ms var(--ease-out);
}
.je-box:hover { border-color: rgba(125,145,255,0.40); }
.je-box input {
  width: 100%; height: 100%; text-align: center; background: transparent;
  border: 0; outline: 0; padding: 0; caret-color: transparent;
  color: #edf1fd; font-family: var(--font-mono);
  font-size: clamp(26px, 7vw, 34px); font-weight: 600;
  text-transform: uppercase; border-radius: inherit;
}
.je-box.is-filled {
  border-color: rgba(34,211,238,0.55); background: rgba(34,211,238,0.07);
  box-shadow: inset 0 0 22px rgba(34,211,238,0.10), 0 0 24px rgba(34,211,238,0.22),
    inset 0 1px 0 rgba(160,180,255,0.07);
}
.je-box.is-filled input { text-shadow: 0 0 14px rgba(34,211,238,0.55); }
.je-box.is-focus {
  border-color: rgba(34,211,238,0.75); background: rgba(34,211,238,0.05);
  box-shadow: 0 0 0 4px rgba(34,211,238,0.10), 0 0 30px rgba(34,211,238,0.18);
  transform: translateY(-2px);
}
.je-caret {
  position: absolute; left: 26%; right: 26%; bottom: 12px; height: 2px; border-radius: 2px;
  background: #22d3ee; box-shadow: 0 0 10px rgba(34,211,238,0.8);
  animation: je-caret-blink 1.05s steps(1) infinite;
}
@keyframes je-caret-blink { 0%,100% { opacity: 1; } 50% { opacity: 0; } }
.je-ghost {
  display: flex; align-items: center; justify-content: center;
  height: clamp(68px, 18vw, 82px); padding: 0 clamp(10px, 3vw, 14px);
  border-radius: 12px; border: 1px dashed rgba(125,145,255,0.20);
  color: rgba(237,241,253,0.34);
  font-family: var(--font-mono); font-size: clamp(20px, 5.5vw, 26px); font-weight: 600;
  letter-spacing: 0.06em;
}

/* CTA — cyan beam, dark ink, sheen on hover */
.je-cta {
  position: relative; overflow: hidden; isolation: isolate;
  display: inline-flex; align-items: center; justify-content: center; gap: 10px;
  width: 100%; padding: 18px 24px; border-radius: 12px;
  color: #04121a; font-family: var(--font-mono); font-weight: 600;
  font-size: 14px; letter-spacing: 0.22em; text-transform: uppercase;
  background: linear-gradient(135deg, #67e8f9 0%, #22d3ee 55%, #06b6d4 100%);
  border: 1px solid rgba(34,211,238,0.65);
  box-shadow: 0 0 30px rgba(34,211,238,0.28), inset 0 1px 0 rgba(255,255,255,0.28);
  transition: transform 180ms var(--ease-out), box-shadow 180ms var(--ease-out), filter 180ms;
}
.je-cta::after {
  content: ""; position: absolute; top: 0; bottom: 0; left: -70%; width: 45%;
  background: linear-gradient(105deg, transparent, rgba(255,255,255,0.4), transparent);
  transform: skewX(-18deg); pointer-events: none;
}
.je-cta:hover:not(:disabled) { transform: translateY(-1px);
  box-shadow: 0 0 46px rgba(34,211,238,0.44), inset 0 1px 0 rgba(255,255,255,0.28); }
.je-cta:hover:not(:disabled)::after { animation: je-sheen 0.85s var(--ease-reveal); }
.je-cta:active:not(:disabled) { transform: translateY(0) scale(0.98); }
.je-cta:disabled { opacity: 0.55; cursor: wait; }
@keyframes je-sheen { to { left: 135%; } }

@media (prefers-reduced-motion: reduce) {
  .je-caret { animation: none; }
  .je-cta, .je-box { transition: none; }
  .je-cta:hover:not(:disabled)::after { animation: none; }
}
`;

function CodeEntry() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [chars, setChars] = useState<string[]>(["", "", "", ""]);
  const [focusIdx, setFocusIdx] = useState(0);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const boxRefs = useRef<(HTMLInputElement | null)[]>([]);

  // ?code=DEN-7G4K (or den-7g4k, or 7g4k) prefills the pad
  useEffect(() => {
    const q = searchParams.get("code");
    if (!q) return;
    const suffix = suffixOf(q);
    if (suffix) setChars(["", "", "", ""].map((_, k) => suffix[k] ?? ""));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // the pad starts hot — the only reason to be here is to type
  useEffect(() => {
    boxRefs.current[0]?.focus();
  }, []);

  function setChar(i: number, ch: string) {
    setChars((cs) => cs.map((c, k) => (k === i ? ch : c)));
  }

  function onBoxChange(i: number, raw: string) {
    const ch = raw.replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(-1);
    setChar(i, ch);
    setError(null);
    if (ch && i < 3) boxRefs.current[i + 1]?.focus();
  }

  function onBoxKeyDown(i: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace") {
      e.preventDefault();
      if (chars[i]) {
        setChar(i, "");
      } else if (i > 0) {
        setChar(i - 1, "");
        boxRefs.current[i - 1]?.focus();
      }
    } else if (e.key === "ArrowLeft" && i > 0) {
      boxRefs.current[i - 1]?.focus();
    } else if (e.key === "ArrowRight" && i < 3) {
      boxRefs.current[i + 1]?.focus();
    } else if (e.key === "Enter") {
      e.preventDefault();
      void enterMission();
    }
  }

  /** paste anywhere on the pad: full "DEN-7G4K" or bare "7g4K" both land */
  function onPaste(e: React.ClipboardEvent) {
    e.preventDefault();
    const suffix = suffixOf(e.clipboardData.getData("text"));
    if (!suffix) return;
    setChars(["", "", "", ""].map((_, k) => suffix[k] ?? ""));
    setError(null);
    boxRefs.current[Math.min(suffix.length, 3)]?.focus();
  }

  /** the row rejects bad news with a physical shudder (WAAPI, reduced-motion aware) */
  function shake() {
    const el = rowRef.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.animate(
      [
        { transform: "translateX(0)" },
        { transform: "translateX(-12px)" },
        { transform: "translateX(11px)" },
        { transform: "translateX(-8px)" },
        { transform: "translateX(6px)" },
        { transform: "translateX(-3px)" },
        { transform: "translateX(0)" },
      ],
      { duration: 460, easing: "cubic-bezier(0.36,0.07,0.19,0.97)" }
    );
  }

  function reject(msg: string) {
    setError(msg);
    setChecking(false);
    shake();
  }

  async function enterMission() {
    if (checking) return;
    const suffix = chars.join("");
    if (!SUFFIX_RE.test(suffix)) {
      reject("a code is 4 characters — check the board");
      return;
    }
    const code = `DEN-${suffix}`;
    setChecking(true);
    setError(null);
    try {
      const r = await fetch(`/api/scan/${code}`, { cache: "no-store" });
      if (r.status === 404) {
        reject(`no live scan under ${code} — check the code on the board`);
        return;
      }
      if (!r.ok) {
        reject("mission control is busy — give it a second and try again");
        return;
      }
      router.push(`/join/${code}`);
    } catch {
      reject("couldn't reach mission control — check your connection");
    }
  }

  return (
    <main className="relative flex-1 flex flex-col items-center justify-center px-5 sm:px-6 py-10">
      <style dangerouslySetInnerHTML={{ __html: ENTRY_CSS }} />
      <Reveal className="w-full max-w-md">
        <HudPanel accent="cyan" label="student uplink" className="rounded-2xl p-7 sm:p-9">
          <h1 className="font-display font-bold tracking-[-0.03em] leading-[1.02] text-[42px] sm:text-[54px] mt-1">
            Enter the{" "}
            <span className="grad-text animate-gradShift">mission</span>.
          </h1>
          <p className="mono text-[13px] text-dim mt-3 min-h-[20px]">
            <TypeLine text="type your teacher's scan code to join the room" speed={24} />
          </p>

          {/* the code pad: DEN- is fixed, the four boxes do the work */}
          <div
            ref={rowRef}
            className="flex items-center justify-center gap-2 sm:gap-2.5 mt-8"
            role="group"
            aria-label="room code — the last 4 characters after DEN"
          >
            <span className="je-ghost" aria-hidden="true">D</span>
            <span className="je-ghost" aria-hidden="true">E</span>
            <span className="je-ghost" aria-hidden="true">N</span>
            <span className="je-ghost" aria-hidden="true" style={{ padding: "0 clamp(6px,2vw,9px)" }}>–</span>
            {chars.map((ch, i) => (
              <div
                key={i}
                className={`je-box ${ch ? "is-filled" : ""} ${i === focusIdx ? "is-focus" : ""}`}
              >
                <input
                  ref={(el) => {
                    boxRefs.current[i] = el;
                  }}
                  value={ch}
                  onChange={(e) => onBoxChange(i, e.target.value)}
                  onKeyDown={(e) => onBoxKeyDown(i, e)}
                  onFocus={() => setFocusIdx(i)}
                  onPaste={onPaste}
                  aria-label={`code character ${i + 1} of 4`}
                  inputMode="text"
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                  autoComplete="off"
                  maxLength={2}
                />
                {i === focusIdx && !ch && <span className="je-caret" aria-hidden="true" />}
              </div>
            ))}
          </div>

          <p className="min-h-[20px] mt-4 text-center" aria-live="polite">
            {error && (
              <span role="alert" className="mono text-[12px] leading-relaxed text-bad">
                <span className="text-bad/70">{"// "}</span>
                {error}
              </span>
            )}
          </p>

          <div className="mt-2">
            <Magnetic strength={6} radius={110} className="w-full">
              <button
                type="button"
                onClick={() => void enterMission()}
                disabled={checking}
                className="je-cta"
              >
                {checking ? (
                  <>
                    <span
                      className="inline-block h-1.5 w-1.5 rounded-full bg-[#04121a] animate-tick"
                      aria-hidden="true"
                    />
                    verifying
                  </>
                ) : (
                  <>
                    enter mission
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      aria-hidden="true"
                    >
                      <path
                        d="M5 12h14m0 0l-6-6m6 6l-6 6"
                        stroke="currentColor"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </>
                )}
              </button>
            </Magnetic>
          </div>

          <p className="mono text-[11px] tracking-[0.14em] uppercase text-faint mt-5 text-center">
            no code? ask your teacher for the room code
          </p>
        </HudPanel>

        <p className="mono text-[11px] text-faint mt-5 text-center">
          or beam into the{" "}
          <Link
            href="/join/DEN-4721"
            className="text-cyan-300/90 hover:text-cyan-300 underline decoration-subline underline-offset-4 transition-colors"
          >
            live demo room →
          </Link>
        </p>
      </Reveal>
    </main>
  );
}

export default function JoinEntryPage() {
  return (
    <div className="relative min-h-[100svh] flex flex-col bg-void text-ink overflow-x-clip">
      {/* uplink atmosphere — a cyan beam from below, dotted grid, grain */}
      <div className="fixed inset-0 z-0 pointer-events-none" aria-hidden="true">
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(680px 420px at 50% 118%, rgba(34,211,238,0.10), transparent 62%)," +
              "radial-gradient(760px 500px at 82% -10%, rgba(99,102,241,0.13), transparent 60%)," +
              "radial-gradient(640px 420px at -12% 34%, rgba(139,92,246,0.09), transparent 60%)",
          }}
        />
        <div
          className="absolute inset-0 dotted-bg opacity-60"
          style={{
            maskImage:
              "radial-gradient(ellipse 90% 70% at 50% 42%, black 28%, transparent 74%)",
            WebkitMaskImage:
              "radial-gradient(ellipse 90% 70% at 50% 42%, black 28%, transparent 74%)",
          }}
        />
        <div className="absolute inset-0 noise" />
      </div>

      {/* minimal nav — wordmark only; the code chip appears once there is a code */}
      <header className="relative z-10 flex items-center px-5 sm:px-8 py-4">
        <Link
          href="/"
          className="mono text-[12px] font-medium tracking-[0.22em] py-2 hover:text-cyan-300 transition-colors"
        >
          DENDRITE
        </Link>
      </header>

      <Suspense
        fallback={
          <main className="relative z-10 flex-1 flex items-center justify-center px-6">
            <p className="hud-label animate-tick">opening the uplink…</p>
          </main>
        }
      >
        <CodeEntry />
      </Suspense>
    </div>
  );
}
