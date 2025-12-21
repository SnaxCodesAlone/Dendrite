/**
 * Architect — intervention design from a deterministic policy table.
 * Gardener — FSRS (open-spaced-repetition) retrieval scheduling.
 * Herald — parent/student updates behind a Flesch-Kincaid readability gate.
 *
 * All three produce structured drafts that a teacher reviews before anything
 * is published — the policy, schedule, and gate are pure, rule-based code.
 */
import { Storm, StudentDiagnosis } from "./pathologist";
import { MISCONCEPTION_BY_ID, Misconception } from "../data/taxonomy";
import { FRACTIONS_FULL, Kit, kitMcById } from "../data/kits";
import { SKILL_BY_ID } from "../data/items";
import { createEmptyCard, fsrs, Rating } from "ts-fsrs";

// ---------------------------------------------------------------------------
// Architect
// ---------------------------------------------------------------------------

export interface StationPlan {
  station: "reteach" | "practice" | "extend";
  title: string;
  minutes: number;
  grouping: "whole-class" | "small-group" | "independent";
  steps: string[];
}

export interface InterventionPlan {
  stormId: string;
  skill: string;
  misconceptionId: string;
  headline: string;
  strategy: string;
  citation?: string;
  stations: StationPlan[];
  students: string[];
}

export function designIntervention(
  storm: Storm,
  kit: Kit = FRACTIONS_FULL
): InterventionPlan {
  const MC = kitMcById(kit);
  const mc = MC[storm.misconceptionId];
  if (!mc) return planFromUnknownMc(storm, kit);
  const skill = kit.skills.find((s) => s.id === storm.skill) ??
    SKILL_BY_ID[storm.skill] ?? { id: storm.skill, name: storm.skill, short: storm.skill };
  const small = storm.size <= 4;

  const stations: StationPlan[] = [
    {
      station: "reteach",
      title: `Re-teach: ${mc.name} — ${skill.short}`,
      minutes: 12,
      grouping: small ? "small-group" : "whole-class",
      steps: [
        `Cold-open with the diagnostic item (${storm.evidenceQuote ? "the exact item students missed" : "the missed item"}) — collect predictions before teaching.`,
        mc.strategy,
        "Check for transfer: one fresh item, same trap, new numbers.",
      ],
    },
    {
      station: "practice",
      title: `Deliberate practice: ${skill.short}`,
      minutes: 15,
      grouping: small ? "independent" : "small-group",
      steps: [
        "6-item set that isolates THIS misconception (distractors engineered with the same signature).",
        "Self-check with answer-explanations; flag remaining misses for Gardener follow-up.",
      ],
    },
    {
      station: "extend",
      title: `Extend: apply ${skill.short} to a real context`,
      minutes: 10,
      grouping: "independent",
      steps: [
        "One open problem where the misconception produces a visibly wrong real-world answer.",
        "Write-your-reasoning exit ticket → becomes the re-scan item.",
      ],
    },
  ];

  return {
    stormId: storm.id,
    skill: storm.skill,
    misconceptionId: storm.misconceptionId,
    headline: `${mc.name} × ${storm.size} students on ${skill.name}`,
    strategy: mc.strategy,
    citation: mc.citation,
    stations,
    students: storm.students.map((s) => s.name),
  };
}

/** A storm whose misconception left the taxonomy (e.g. a kit rebuilt mid-scan).
 * The plan still generates — honest, generic, teacher-editable. */
function planFromUnknownMc(storm: Storm, kit: Kit): InterventionPlan {
  const skill = kit.skills.find((s) => s.id === storm.skill) ??
    { id: storm.skill, name: storm.skill, short: storm.skill };
  return {
    stormId: storm.id,
    skill: storm.skill,
    misconceptionId: storm.misconceptionId,
    headline: `${storm.misconceptionName} × ${storm.size} students on ${skill.name}`,
    strategy: "Group re-explain: students verbalize their steps; contrast with the correct method.",
    citation: undefined,
    stations: [
      {
        station: "reteach",
        title: `Re-teach: ${storm.misconceptionName} — ${skill.short}`,
        minutes: 12,
        grouping: storm.size <= 4 ? "small-group" : "whole-class",
        steps: [
          "Students re-explain their steps aloud; the teacher names the gap.",
          "Contrast the wrong path with the correct method, side by side.",
          "Check for transfer: one fresh item, same trap, new numbers.",
        ],
      },
      {
        station: "practice",
        title: `Deliberate practice: ${skill.short}`,
        minutes: 15,
        grouping: "independent",
        steps: ["6-item set isolating the same wrong pattern.", "Self-check with answer-explanations."],
      },
      {
        station: "extend",
        title: `Extend: apply ${skill.short} to a real context`,
        minutes: 10,
        grouping: "independent",
        steps: ["One open problem where the wrong pattern produces a visibly wrong real-world answer."],
      },
    ],
    students: storm.students.map((s) => s.name),
  };
}

// ---------------------------------------------------------------------------
// Gardener (FSRS)
// ---------------------------------------------------------------------------

export interface ReviewTask {
  studentId: string;
  studentName: string;
  skill: string;
  misconceptionId?: string;
  dueInDays: number;
  prompt: string;
  stability: number;
  difficulty: number;
  retrievability: number;
}

/**
 * Schedule a 2-minute retrieval check per (student, missed skill).
 * The rating comes from the rubric: wrong -> Again, partial -> Hard, correct -> Easy.
 */
/** FSRS scheduler with day-scale intervals (short-term steps disabled). */
const gardener = fsrs({ enable_short_term: false });

export function scheduleReview(
  studentId: string,
  name: string,
  skillId: string,
  score: number,
  prompt: string,
  misconceptionId?: string
): ReviewTask {
  const rating: Rating = score >= 1 ? Rating.Easy : score >= 0.5 ? Rating.Hard : Rating.Again;
  const card = createEmptyCard(new Date());
  const item = gardener.repeat(card, new Date())[rating];
  const due = item.card.due;
  const dueInDays = Math.max(1, Math.round((due.getTime() - Date.now()) / 86400000));
  return {
    studentId,
    studentName: name,
    skill: skillId,
    misconceptionId,
    dueInDays,
    prompt,
    stability: Math.round(item.card.stability * 100) / 100,
    difficulty: Math.round(item.card.difficulty * 100) / 100,
    retrievability: 0.9,
  };
}

// ---------------------------------------------------------------------------
// Herald (readability-gated communication)
// ---------------------------------------------------------------------------

/** Flesch-Kincaid Grade Level. */
export function fleschKincaid(text: string): number {
  const sentences = Math.max(1, (text.match(/[.!?]+/g) || []).length);
  const words = text.split(/\s+/).filter(Boolean);
  const syllables = words.reduce((a, w) => a + countSyllables(w), 0);
  if (!words.length) return 99;
  return (
    0.39 * (words.length / sentences) + 11.8 * (syllables / words.length) - 15.59
  );
}

function countSyllables(word: string): number {
  const w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!w) return 0;
  if (w.length <= 3) return 1;
  const groups = w
    .replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "")
    .replace(/^y/, "")
    .match(/[aeiouy]{1,2}/g);
  return groups ? groups.length : 1;
}

export interface HeraldDraft {
  studentName: string;
  channel: "parent" | "student";
  text: string;
  gradeLevel: number;
  passed: boolean; // grade-level gate
  engine: "template";
}

/** Deterministic template — always passes the gate. */
export function heraldTemplate(
  diag: StudentDiagnosis,
  channel: "parent" | "student",
  kit: Kit = FRACTIONS_FULL
): HeraldDraft {
  const MC = kitMcById(kit);
  const first = diag.name.split(" ")[0];
  const top = Object.entries(diag.misconceptions).sort((a, b) => b[1] - a[1])[0];
  const mc = top ? MC[top[0]] : null;
  // STRENGTH FLOOR: never call a skill a "strength" below p >= 0.6 —
  // a 0/8 scan must not tell parents the kid is "strong" at anything.
  const STRONG_FLOOR = 0.6;
  const strongestSkill = Object.entries(diag.mastery)
    .filter(([, v]) => v.p >= STRONG_FLOOR)
    .sort((a, b) => b[1].p - a[1].p)[0];
  const strongName = strongestSkill
    ? kit.skills.find((s) => s.id === strongestSkill[0])?.name ?? SKILL_BY_ID[strongestSkill[0]]?.name
    : null;
  const strongLine = strongName
    ? `${first} is strong on ${strongName.toLowerCase()}. `
    : `We are still mapping ${first}'s strengths — the next scan will show them. `;

  const parentText =
    `Dear family — a quick note on ${first}'s math work. ` +
    (mc
      ? `One idea keeps tripping ${first} up: ${mc.name.toLowerCase()} (${mc.short.toLowerCase()}). `
      : `No single misconception stood out this scan — we are watching the details in class. `) +
    strongLine +
    (mc
      ? `A 2-minute practice card went home; the next class scan will show the change. `
      : `Keep up the practice at home. `) +
    `— the Room 214 math team`;

  const studentText =
    `Hey ${first}! ` +
    (strongName
      ? `Your scan shows you are strong on ${strongName.toLowerCase()}. `
      : `Your scan shows exactly what to practice next — that is good news. `) +
    (mc
      ? `One thing to watch: ${mc.short.toLowerCase()}. Try the 2-minute practice card — it fixes exactly that.`
      : `Keep going on the practice card!`);

  const text = channel === "parent" ? parentText : studentText;
  const grade = fleschKincaid(text);
  return {
    studentName: diag.name,
    channel,
    text,
    gradeLevel: Math.round(grade * 10) / 10,
    passed: grade <= 8,
    engine: "template",
  };
}
