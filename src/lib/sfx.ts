/**
 * sfx.ts — DENDRITE's sound layer. A tiny WebAudio engine with ZERO audio
 * assets: every cue is an oscillator+gain recipe scheduled on demand, so the
 * whole instrument kit costs a couple of kilobytes instead of megabytes of
 * samples. Master volume 0.15, exponential ramps throughout, every cue under
 * 250ms except boot (a 400ms swell by design — each envelope ramp inside it
 * still stays under 250ms).
 *
 * House rules (this backs the root shell — it must never break a page):
 *   · Lazy AudioContext: constructed only after a real user gesture, so
 *     autoplay policies are respected and nothing can ever fire on load.
 *   · Off until setEnabled(true) — play() is a total no-op while disabled.
 *   · Decorative cues (boot swell, success arpeggio) honor
 *     prefers-reduced-motion; interaction feedback and the alarm stay
 *     audible because they confirm actions or carry operational signal.
 *   · Every entry point is guarded — audio failures degrade to silence,
 *     never to a thrown exception.
 */

export type SfxName =
  | "uiClick"
  | "uiTick"
  | "confirm"
  | "alarm"
  | "boot"
  | "success";

/** CustomEvent bridge name — any component can dispatch
 *  `new CustomEvent(SFX_EVENT, { detail: "success" })` on window and the
 *  SoundDeck picks it up. See SoundDeck.tsx for the full rationale. */
export const SFX_EVENT = "dendrite:sfx";

const MASTER_VOLUME = 0.15;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let enabled = false;
let gestureSeen = false;
let latchArmed = false;

/* ── gesture gate ────────────────────────────────────────────────────── */

/* Browsers only let an AudioContext start inside or after a user gesture,
   so we never construct one until a gesture has been observed. The one-shot
   window latch trips on the first pointerdown/keydown — both of which
   always precede any click/submit we'd be reacting to — and
   navigator.userActivation covers modules that load mid-session after the
   visitor has already interacted. Until then, play() is a silent no-op. */
function armLatch(): void {
  if (latchArmed || typeof window === "undefined") return;
  latchArmed = true;
  const trip = () => {
    gestureSeen = true;
  };
  window.addEventListener("pointerdown", trip, { once: true, capture: true });
  window.addEventListener("keydown", trip, { once: true, capture: true });
}
armLatch();

function heardGesture(): boolean {
  if (!gestureSeen) {
    try {
      const ua = (
        navigator as Navigator & { userActivation?: { hasBeenActive?: boolean } }
      ).userActivation;
      gestureSeen = ua?.hasBeenActive === true;
    } catch {
      /* exotic sandboxes — stay closed */
    }
  }
  return gestureSeen;
}

function ensureContext(): AudioContext | null {
  if (ctx) return ctx;
  if (!heardGesture() || typeof window === "undefined") return null;
  const AC =
    window.AudioContext ??
    (window as Window & { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = MASTER_VOLUME;
  master.connect(ctx.destination);
  return ctx;
}

/* ── voice primitives ────────────────────────────────────────────────── */

/** One voice: an oscillator through an exponential attack/release envelope.
 *  Ramps never target 0 (exponential ramps need > 0) — we floor at 0.0001,
 *  which is inaudible. The graph is fire-and-forget: stop() schedules the
 *  teardown and the nodes are collected when they fall silent. */
function tone(
  c: AudioContext,
  dest: AudioNode,
  t0: number,
  freq: number,
  dur: number,
  opts: { type?: OscillatorType; peak?: number; attack?: number } = {},
): void {
  const { type = "sine", peak = 1, attack = Math.min(0.006, dur * 0.35) } = opts;
  const osc = c.createOscillator();
  const env = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(peak, t0 + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(env);
  env.connect(dest);
  osc.start(t0);
  osc.stop(t0 + dur + 0.01);
}

type Recipe = (c: AudioContext, dest: AudioNode, t0: number) => void;

/* C5 = 523.25 · E5 = 659.25 · G5 = 783.99 */
const RECIPES: Record<SfxName, Recipe> = {
  /* the default interaction blip — a short 1.2kHz sine, 30ms */
  uiClick: (c, d, t) => tone(c, d, t, 1200, 0.03),
  /* a 2.4kHz needle, 12ms — for fine-grained ticks */
  uiTick: (c, d, t) => tone(c, d, t, 2400, 0.012, { peak: 0.7 }),
  /* two ascending notes C5 → G5 — 90ms end to end */
  confirm: (c, d, t) => {
    tone(c, d, t, 523.25, 0.045);
    tone(c, d, t + 0.045, 783.99, 0.045);
  },
  /* soft 220Hz sawtooth double-pulse — an operational warning, kept gentle */
  alarm: (c, d, t) => {
    tone(c, d, t, 220, 0.07, { type: "sawtooth", peak: 0.5 });
    tone(c, d, t + 0.09, 220, 0.07, { type: "sawtooth", peak: 0.5 });
  },
  /* low 110Hz swell, 400ms — the one long cue by design; a quiet perfect
     fifth (165Hz) rides underneath for body */
  boot: (c, d, t) => {
    tone(c, d, t, 110, 0.4, { peak: 0.9, attack: 0.16 });
    tone(c, d, t, 165, 0.34, { peak: 0.3, attack: 0.16 });
  },
  /* C5-E5-G5 arpeggio, 60ms per note — 180ms end to end */
  success: (c, d, t) => {
    tone(c, d, t, 523.25, 0.06);
    tone(c, d, t + 0.06, 659.25, 0.06);
    tone(c, d, t + 0.12, 783.99, 0.06);
  },
};

/** Type guard for untrusted payloads (the CustomEvent bridge detail). */
export function isSfxName(v: unknown): v is SfxName {
  return (
    typeof v === "string" &&
    Object.prototype.hasOwnProperty.call(RECIPES, v)
  );
}

/* Cues that are pure flourish ride on animations, so they follow the same
 * reduced-motion kill-switch as the visuals. Interaction feedback (clicks,
 * ticks, form confirms) and the alarm remain audible under
 * prefers-reduced-motion: they confirm actions or carry information. */
const DECORATIVE: ReadonlySet<SfxName> = new Set<SfxName>(["boot", "success"]);

function reducedMotion(): boolean {
  try {
    return (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  } catch {
    return false;
  }
}

/* ── public surface ───────────────────────────────────────────────────── */

/** Play a named cue. Safe to call from anywhere, at any time — silent (and
 *  never throwing) when disabled, unknown, pre-gesture, or blocked. */
export function play(name: SfxName): void {
  if (!enabled) return;
  const recipe = RECIPES[name];
  if (!recipe) return;
  if (DECORATIVE.has(name) && reducedMotion()) return;
  try {
    const c = ensureContext();
    if (!c || !master) return;
    /* if the browser handed us a suspended context, this call usually sits
       inside the gesture that triggered it — resume and carry on */
    if (c.state === "suspended") void c.resume().catch(() => {});
    /* +1ms lookahead so the first ramp never lands in the past */
    recipe(c, master, c.currentTime + 0.001);
  } catch {
    /* the sound layer is non-critical infrastructure — swallow, never throw */
  }
}

/** Master switch, driven by the SoundDeck toggle (persisted as
 *  "dendrite-sound" in localStorage). Flipping OFF ramps the master gain to
 *  zero so any cue still in flight tails out cleanly instead of clipping
 *  mid-wave; flipping ON restores full level. */
export function setEnabled(on: boolean): void {
  enabled = on;
  if (!ctx || !master) return;
  try {
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    if (on) {
      master.gain.setValueAtTime(0.0001, now);
      master.gain.exponentialRampToValueAtTime(MASTER_VOLUME, now + 0.03);
    } else {
      master.gain.setValueAtTime(Math.max(master.gain.value, 0.0001), now);
      master.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
    }
  } catch {
    /* never throw */
  }
}
