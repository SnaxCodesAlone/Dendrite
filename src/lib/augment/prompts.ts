/**
 * augment — prompt builders. PURE: every string is deterministic from the
 * inputs (a fixed prompt for the same snapshot, never a coin flip). The
 * voice is a plain-language teacher-facing analyst — warm, concrete, and
 * structurally incapable of ranking or shaming students.
 */
import type { AugmentPrompt } from "./call";
import type { Snap, SnapPlan, SnapStorm } from "@/lib/types/console";

/** shared voice — same analyst for the storm read and the class read */
const SYSTEM_VOICE =
  "You are a plain-language classroom analyst writing directly to one teacher about their own students. " +
  "You describe thinking, never people: you never rank students, never grade them as people, and never " +
  "shame anyone. You are warm and concrete, you write plain sentences with no markdown and no headings, " +
  "and you always treat every student as capable of growth.";

/** severity tiers — the same words the deterministic HUD uses */
function severityWord(sev: number): string {
  if (sev >= 0.66) return "severe";
  if (sev >= 0.33) return "elevated";
  return "minor";
}

/** the room one-liner both prompts open with */
function roomLine(snap: Snap): string {
  return (
    `class "${snap.className}" — topic ${snap.topic}, kit "${snap.kit.name}" ` +
    `(${snap.kit.itemCount} items), ${snap.metrics.students} students scanned, accuracy ` +
    `${Math.round(snap.metrics.accuracy * 100)}%` +
    (snap.ablated ? ", core-only mode (the class-level diagnostic layer is ablated)" : "")
  );
}

/** "adding fractions" for a skill id, falling back to the raw id */
function skillName(snap: Snap, skill: string): string {
  return snap.kit.skills.find((s) => s.id === skill)?.name ?? skill;
}

/**
 * the storm deep-dive — evidence in, one teacher-sized paragraph out.
 * everything the model needs rides the user brief: the exact quotes, the
 * numbers, and the deterministic plan it builds on.
 */
export function stormReadPrompt(
  storm: SnapStorm,
  plan: SnapPlan | null,
  snap: Snap
): AugmentPrompt {
  const lines: string[] = [];

  lines.push(`room: ${roomLine(snap)}`);
  lines.push("");
  lines.push(`shared misconception: ${storm.misconceptionName} (signature ${storm.misconceptionId})`);
  lines.push(`skill: ${skillName(snap, storm.skill)}`);
  lines.push("");
  lines.push(`students caught — ${storm.students.length} — with their exact written answers:`);
  for (const s of storm.students) {
    lines.push(`- ${s.name}: "${s.quote || "(no written reasoning)"}"`);
  }
  lines.push("");
  lines.push(`severity: ${severityWord(storm.severity)} (${storm.severity.toFixed(2)})`);
  lines.push(`engine confidence in the match: ${(storm.confidence * 100).toFixed(0)}%`);
  lines.push("");
  lines.push(
    plan
      ? "deterministic plan from the engine (build on this, don't repeat it):"
      : "deterministic plan: none yet — the storm is still forming."
  );
  if (plan) {
    lines.push(`- headline: ${plan.headline}`);
    lines.push(`- strategy: ${plan.strategy}`);
    if (plan.citation) lines.push(`- documented basis: ${plan.citation}`);
  }

  const user =
    lines.join("\n") +
    "\n\n" +
    "Write 3-5 sentences for this teacher. Explain the misconception and why these students " +
    "produce these exact wrong answers (use their own words as evidence). Name one concrete " +
    "reteach move for tomorrow. Frame everything as growth — these students are reasoning, " +
    "just along the wrong line. Never rank or shame students. No markdown, no headings, " +
    "plain sentences only.";

  return { system: SYSTEM_VOICE, user };
}

/**
 * the class executive read — the whole snapshot distilled into a short
 * teacher-facing brief (used for the report's opening read).
 */
export function classSummaryPrompt(snap: Snap): AugmentPrompt {
  const lines: string[] = [];

  lines.push(`room: ${roomLine(snap)}`);
  lines.push("");

  lines.push("per-skill mastery (share of students at mastery):");
  for (const [id, m] of Object.entries(snap.metrics.skillMastery)) {
    lines.push(`- ${skillName(snap, id)}: ${m === null ? "no data yet" : `${Math.round(m * 100)}%`}`);
  }
  lines.push("");

  if (snap.storms.length === 0) {
    lines.push("storms: none — no shared misconception has surfaced yet.");
  } else {
    lines.push("storms (every shared misconception, most severe first):");
    const storms = [...snap.storms].sort(
      (a, b) => b.severity - a.severity || a.id.localeCompare(b.id)
    );
    for (const s of storms) {
      lines.push(
        `- ${s.misconceptionName} on ${skillName(snap, s.skill)}: ${severityWord(s.severity)} ` +
          `(${s.severity.toFixed(2)}) · ${s.students.length} students · confidence ` +
          `${(s.confidence * 100).toFixed(0)}%`
      );
    }
  }
  lines.push("");

  const pct = (n: number) => `${Math.round(n * 100)}%`;
  lines.push(`engine numbers: ${snap.metrics.itemsScored} written explanations scored · ` +
    `${snap.metrics.diagnosedMisconceptions} misconceptions diagnosed · ` +
    `${snap.metrics.uninterpretable} uninterpretable · ${snap.metrics.storms} storms · ` +
    `${pct(snap.metrics.detRatio)} of pipeline events deterministic`);
  if (snap.ablated) {
    lines.push("core-only mode: ON — the diagnostic layer is ablated; storms and plans are suppressed.");
  }

  const user =
    lines.join("\n") +
    "\n\n" +
    "Write a 4-6 sentence executive read for this teacher: the class story so far, what is " +
    "solid, the two most urgent storms and why they are urgent, and one concrete move for " +
    "tomorrow. Frame everything as growth. Never rank or shame students. No markdown, " +
    "no headings, plain sentences only.";

  return { system: SYSTEM_VOICE, user };
}
