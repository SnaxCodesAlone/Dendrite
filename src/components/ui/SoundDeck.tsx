"use client";

/**
 * SoundDeck — the root shell's audio cockpit. A fixed glass pill
 * (bottom-right) that gates the entire synthesized sound layer from
 * @/lib/sfx: OFF by default, the choice persisted in localStorage under
 * "dendrite-sound".
 *
 * Why delegation instead of per-button wiring: while ON, one document-level
 * click listener retro-fits the whole UI — any <button>, <a> or
 * [role=button] gets the uiClick blip and every form submit gets the
 * confirm chord. Components stay clean, nothing can leak sound while OFF
 * (the listeners simply aren't attached), and cleanup is one effect.
 *
 * Why the CustomEvent bridge: any component, however deep, can emit a named
 * cue without importing deck state or threading props —
 *   window.dispatchEvent(new CustomEvent(SFX_EVENT, { detail: "success" }))
 * lands here, gets validated, and plays only while ON. Emitters need no
 * cleanup and no enabled-check; when sound is off the event finds no
 * listener and dies for free.
 *
 * The deck's own wrapper is marked data-sfx-skip so the toggle never
 * double-fires through the delegated click path — its one deliberate cue
 * (the confirm chord, played when going live) also guarantees the
 * AudioContext is created inside a real user gesture. Powering down is
 * silent by design: muting shouldn't announce itself.
 */
import { useEffect, useState } from "react";
import { isSfxName, play, setEnabled, SFX_EVENT, type SfxName } from "@/lib/sfx";

const STORAGE_KEY = "dendrite-sound";

/* EQ meter geometry for the glyph — all three bars share the y=17 baseline,
   so collapsing (scaleY→0.12, bottom-anchored) reads as one clean power-down */
const BARS = [
  { x: 14.2, y: 12, h: 5 },
  { x: 17.1, y: 9, h: 8 },
  { x: 20, y: 6, h: 11 },
] as const;

export default function SoundDeck() {
  const [on, setOn] = useState(false);

  /* hydrate the persisted choice after mount — SSR renders the safe OFF
     default and the real preference lands before the first interaction */
  useEffect(() => {
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(STORAGE_KEY);
    } catch {
      /* storage blocked (private mode) — keep the session default */
    }
    if (stored === "on") {
      setOn(true);
      setEnabled(true);
    }
    return () => setEnabled(false); // unmount safety: never leave audio live
  }, []);

  /* the whole sound layer hangs off this single effect — attach while ON,
     detach on OFF and on unmount */
  useEffect(() => {
    if (!on) return;

    const onClick = (e: MouseEvent) => {
      if (!(e.target instanceof Element)) return;
      /* nearest interactive ancestor wins; clicks inside the deck itself
         are excluded — the toggle plays its own deliberate cue */
      const el = e.target.closest("button, a, [role='button']");
      if (!el || el.closest("[data-sfx-skip]")) return;
      play("uiClick");
    };
    const onSubmit = () => play("confirm");
    const onCue = (e: Event) => {
      /* detail arrives untrusted — validate before it reaches the engine */
      const name: unknown = (e as CustomEvent<SfxName>).detail;
      if (isSfxName(name)) play(name);
    };

    document.addEventListener("click", onClick);
    document.addEventListener("submit", onSubmit);
    window.addEventListener(SFX_EVENT, onCue);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("submit", onSubmit);
      window.removeEventListener(SFX_EVENT, onCue);
    };
  }, [on]);

  const toggle = () => {
    const next = !on;
    setOn(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next ? "on" : "off");
    } catch {
      /* storage blocked — sound becomes session-only */
    }
    /* flip the engine flag inline so this very click's cue can sound; the
       effect above catches up on the listener side */
    setEnabled(next);
    if (next) play("confirm");
  };

  return (
    <div className="fixed bottom-4 right-4 z-[70]" data-sfx-skip="">
      <button
        type="button"
        aria-pressed={on}
        aria-label="Interface sound"
        title={
          on
            ? "Sound live — synthesized cues on every interaction"
            : "Sound off — enable synthesized interaction cues"
        }
        onClick={toggle}
        className="glass group relative flex h-11 w-11 items-center justify-center rounded-full transition-transform duration-150 ease-out hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300/60"
      >
        {/* live-state halo — an overlay ring so it can tint above .glass */}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 rounded-full border transition-[border-color,box-shadow] duration-200 ${
            on
              ? "border-cyan-300/35 shadow-[0_0_18px_rgba(34,211,238,0.22)]"
              : "border-transparent"
          }`}
        />
        {/* speaker glyph + EQ bars; bars collapse (staggered, bottom-anchored)
            when muted — GPU-only transform/opacity, so the global
            reduced-motion kill-switch neutralizes it for free */}
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          aria-hidden="true"
          className={on ? "text-cyan-300" : "text-dim"}
        >
          <path
            d="M11 4.75 6.2 9H3.5A1.5 1.5 0 0 0 2 10.5v3A1.5 1.5 0 0 0 3.5 15h2.7L11 19.25Z"
            fill="currentColor"
          />
          {BARS.map((b, i) => (
            <rect
              key={b.x}
              x={b.x}
              y={b.y}
              width="1.7"
              height={b.h}
              rx="0.85"
              fill="currentColor"
              className="origin-bottom [transform-box:fill-box] transition-[transform,opacity] duration-200 ease-out"
              style={{
                transform: on ? "scaleY(1)" : "scaleY(0.12)",
                opacity: on ? 1 : 0.28,
                transitionDelay: `${i * 35}ms`,
              }}
            />
          ))}
        </svg>
      </button>
    </div>
  );
}
