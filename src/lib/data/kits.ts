/**
 * Kits — the item banks a room runs on.
 *
 * A room is no longer "the fractions demo with your name on it": the teacher
 * picks a curated diagnostic kit or BUILDS one. Every kit is honest about
 * what the engine can do with it — a custom kit carries its own
 * teacher-labeled distractor signatures, so the whole pipeline (Scribe →
 * Rubric → BKT → storms → plans) runs on the teacher's own questions.
 */
import { Item, Skill, ITEMS } from "./items";
import { Misconception, MISCONCEPTION_BY_ID } from "./taxonomy";
import { Rational, rat, Rational as R } from "../engine/rational";

export interface Kit {
  id: string;
  name: string;
  blurb: string;
  /** student-facing minutes estimate */
  minutes: number;
  skills: Skill[];
  items: Item[];
  /** kit-scoped misconceptions (teacher-labeled distractors, integer-bank
   * entries). Looked up AFTER the global taxonomy — kits extend it. */
  misconceptions: Misconception[];
  isCustom?: boolean;
}

// ---------------------------------------------------------------------------
// teacher answer input → exact Rational (what the builder accepts)
// ---------------------------------------------------------------------------

/** "-6" | "11/12" | "3 1/2" | "0.75" | "−4" (unicode minus) | "-3 1/2" */
export function parseRationalInput(raw: string): Rational | null {
  const s = raw.trim().replace(/[–—−]/g, "-").replace(/\s+/g, " ");
  if (!s) return null;
  const m = s.match(/^(-?\d+)\s+(\d+)\/(\d+)$/); // mixed: -3 1/2
  if (m) {
    const [, w, a, b] = m;
    if (+b === 0) return null;
    const sign = w.startsWith("-") ? -1 : 1;
    return rat(sign * (Math.abs(+w) * +b + +a), +b);
  }
  const f = s.match(/^(-?\d+)\s*\/\s*(-?\d+)$/); // fraction: 11/12
  if (f) {
    const [, a, b] = f;
    if (+b === 0) return null;
    return rat(+a, +b);
  }
  const d = s.match(/^-?\d+(\.\d+)?$/); // integer or decimal
  if (d) {
    const v = parseFloat(s);
    if (!isFinite(v) || Math.abs(v) > 1e9) return null;
    if (s.includes(".")) {
      const decs = s.split(".")[1].length;
      return rat(Math.round(v * 10 ** decs), 10 ** decs);
    }
    return rat(v);
  }
  return null;
}

// ---------------------------------------------------------------------------
// kit-aware lookups (global taxonomy first, kit entries extend it)
// ---------------------------------------------------------------------------

export function kitItemById(kit: Kit): Record<string, Item> {
  return Object.fromEntries(kit.items.map((i) => [i.id, i]));
}

export function kitMcById(kit: Kit): Record<string, Misconception> {
  return Object.fromEntries([...kit.misconceptions.map((m) => [m.id, m]), ...Object.entries(MISCONCEPTION_BY_ID)]);
}

// ---------------------------------------------------------------------------
// curated kit 1 — the full fractions diagnostic (the original bank)
// ---------------------------------------------------------------------------

const FRACTIONS_SKILLS: Skill[] = [
  { id: "s1-simplify", name: "Equivalent fractions & simplifying", short: "simplify" },
  { id: "s2-add-unlike", name: "Adding fractions with unlike denominators", short: "add unlike" },
  { id: "s3-multiply", name: "Multiplying fractions & whole numbers", short: "multiply" },
  { id: "s4-divide", name: "Dividing by a fraction", short: "divide" },
  { id: "s5-compare", name: "Comparing & ordering fractions", short: "compare" },
];

export const FRACTIONS_FULL: Kit = {
  id: "fractions-full",
  name: "Fractions — full diagnostic",
  blurb: "8 open-response items across all 5 fraction skills, 9 documented misconceptions.",
  minutes: 3,
  skills: FRACTIONS_SKILLS,
  items: ITEMS,
  misconceptions: [],
};

/** Quick pulse: 4 items, 4 skills — the 5-minute class-ender. */
export const FRACTIONS_PULSE: Kit = {
  id: "fractions-pulse",
  name: "Fractions — quick pulse",
  blurb: "4 items · ~90 seconds. Exit-ticket depth on the four core skills.",
  minutes: 2,
  skills: FRACTIONS_SKILLS,
  items: ["q1", "q3", "q4", "q5"]
    .map((id) => ITEMS.find((i) => i.id === id))
    .filter((i): i is Item => !!i),
  misconceptions: [],
};

// ---------------------------------------------------------------------------
// curated kit 2 — integer operations (grade 6/7 signed arithmetic)
// ---------------------------------------------------------------------------

const INT_SKILLS: Skill[] = [
  { id: "k-int-add", name: "Adding integers", short: "integer add" },
  { id: "k-int-sub", name: "Subtracting integers", short: "integer subtract" },
  { id: "k-int-mul", name: "Multiplying integers", short: "integer multiply" },
  { id: "k-int-div", name: "Dividing integers", short: "integer divide" },
];

const INT_MISCONCEPTIONS: Misconception[] = [
  {
    id: "M-INT-ABS",
    name: "Magnitude-only arithmetic",
    short: "Ignores signs and subtracts the smaller number from the bigger one",
    description:
      "The student works entirely with magnitudes and finishes with the 'natural' difference: bigger minus smaller, positive. Signed addition and subtraction collapse into one whole-number habit — the classic integer obstacle documented across the integers literature.",
    tells: [
      /bigger (number )?(minus|take|take away|subtracted)/i,
      /smaller (number )?(from|minus)/i,
      /took the bigger/i,
      /just (did|subtracted) .* (minus|difference)/i,
    ],
    citation:
      "Bishop, Lamb, Philipp, Whitacre & Schappelle, 'Obstacles and Affordances for Integer Reasoning' (Springer, 2018)",
    skills: ["k-int-add", "k-int-sub"],
    strategy:
      "Number-line walks: the student physically steps −7 then −6 and lands on −13 — the direction of travel beats the magnitude habit.",
  },
  {
    id: "M-INT-DBLNEG",
    name: "Double-negative collapse",
    short: "Reads a − (−b) as a − b — the second minus never flips anything",
    description:
      "Confronted with a minus of a negative, the student keeps subtracting: 3 − (−5) becomes 3 − 5. The 'two minus signs' are seen as redundant marks, not an instruction to reverse direction twice.",
    tells: [
      /two (minus|negative)s?/i,
      /minus (a )?negative/i,
      /negative.{0,16}negative.{0,24}(positive|cancel)/i,
      /keeps? (the )?(minus|negative)/i,
    ],
    citation:
      "Bofferding, L., 'Addition and subtraction with negatives: Waiving the right-of-zero rule' (Ph.D. dissertation, Stanford, 2010)",
    skills: ["k-int-sub"],
    strategy:
      "Cancel-the-cancellation ritual: circle BOTH minus signs, slash through the pair, replace with one plus. Then debt analogies: 'taking away a $5 debt raises your balance by 5.'",
  },
  {
    id: "M-INT-DROPSIGN",
    name: "Sign drop on products",
    short: "Gets the magnitude right, loses the sign rule on multiply/divide",
    description:
      "The multiplication itself is fine — the student just never applies the sign rule, or applies it to only one of the two factors. −12 ÷ (−3) comes back −4, −2 × 6 comes back 12.",
    tells: [/forgot (the )?sign/i, /sign (rule|flip)/i, /times .* always (positive|negative)/i],
    citation:
      "Bishop, Lamb, Philipp, Whitacre & Schappelle, 'Obstacles and Affordances for Integer Reasoning' (Springer, 2018)",
    skills: ["k-int-mul", "k-int-div", "k-int-add"],
    strategy:
      "Sign-sort drill: 20 cards, student sorts PRODUCT SIGN first (pos/pos, pos/neg, neg/neg), computes magnitude second. Sign is a decision, magnitude is arithmetic.",
  },
  {
    id: "M-INT-OPCONF",
    name: "Operation confusion (integers)",
    short: "Reaches for the wrong operation — adds on a multiply item",
    description:
      "Under time pressure the student substitutes the most familiar procedure: −2 × 6 comes back 4 because the numbers got added. The written work usually shows the original sign untouched.",
    tells: [/add(ed)? (it|them|the)/i, /plus|added together/i, /subtract(ed)?|took away|minused/i],
    skills: ["k-int-mul", "k-int-div"],
    strategy:
      "Operation sort: 20 flashcards, student names the OPERATION aloud before computing. Circle the sign, say it, then compute.",
  },
];

const INT_ITEMS: Item[] = [
  {
    id: "i1",
    skill: "k-int-add",
    prompt: "−7 + (−6) = ___",
    ask: "Work it out and write your answer. Then explain HOW you got it.",
    type: "numeric",
    correct: rat(-13, 1),
    signatures: {
      "M-INT-ABS": [rat(-1, 1), rat(1, 1)], // 7 − 6, magnitude difference
      "M-INT-DROPSIGN": [rat(13, 1)], // added magnitudes, dropped the sign
    },
  },
  {
    id: "i2",
    skill: "k-int-sub",
    prompt: "3 − (−5) = ___",
    ask: "Work it out and write your answer. Then explain HOW you got it.",
    type: "numeric",
    correct: rat(8, 1),
    signatures: {
      "M-INT-DBLNEG": [rat(-2, 1), rat(-8, 1)], // treated −(−5) as −5
      "M-INT-ABS": [rat(2, 1)], // bigger minus smaller
    },
  },
  {
    id: "i3",
    skill: "k-int-mul",
    prompt: "−2 × 6 = ___",
    ask: "Work it out and write your answer. Then explain HOW you got it.",
    type: "numeric",
    correct: rat(-12, 1),
    signatures: {
      "M-INT-DROPSIGN": [rat(12, 1)], // magnitude right, sign lost
      "M-INT-OPCONF": [rat(4, 1), rat(-8, 1)], // added / subtracted instead
    },
  },
  {
    id: "i4",
    skill: "k-int-div",
    prompt: "−12 ÷ (−3) = ___",
    ask: "Work it out and write your answer. Then explain HOW you got it.",
    type: "numeric",
    correct: rat(4, 1),
    signatures: {
      "M-INT-DROPSIGN": [rat(-4, 1)], // applied the sign rule once, not twice
    },
  },
  {
    id: "i5",
    skill: "k-int-sub",
    prompt: "2 − 7 = ___",
    ask: "Work it out and write your answer. Then explain HOW you got it.",
    type: "numeric",
    correct: rat(-5, 1),
    signatures: {
      "M-INT-ABS": [rat(5, 1)], // bigger minus smaller, positive
      "M-INT-OPCONF": [rat(9, 1), rat(-9, 1)], // added instead
    },
  },
  {
    id: "i6",
    skill: "k-int-sub",
    prompt: "−3 − (−4) = ___",
    ask: "Work it out and write your answer. Then explain HOW you got it.",
    type: "numeric",
    correct: rat(1, 1),
    signatures: {
      "M-INT-DBLNEG": [rat(-7, 1), rat(7, 1)], // read as −3 − 4
      "M-INT-DROPSIGN": [rat(-1, 1)], // right magnitude, wrong side of zero
    },
  },
];

export const INTEGERS: Kit = {
  id: "integers",
  name: "Integer operations — signed arithmetic",
  blurb: "6 open-response items on negatives · 4 documented sign misconceptions.",
  minutes: 3,
  skills: INT_SKILLS,
  items: INT_ITEMS,
  misconceptions: INT_MISCONCEPTIONS,
};

export const CURATED_KITS: Kit[] = [FRACTIONS_FULL, FRACTIONS_PULSE, INTEGERS];

export const KIT_BY_ID: Record<string, Kit> = Object.fromEntries(
  CURATED_KITS.map((k) => [k.id, k])
);

// ---------------------------------------------------------------------------
// the custom kit — teacher-authored items with teacher-labeled distractors
// ---------------------------------------------------------------------------

export interface DraftDistractor {
  value: string; // "3/7" | "-2" | "0.75"
  label: string; // "added the tops and the bottoms"
}

export interface DraftItem {
  prompt: string; // "2/3 + 1/4 = ___"
  ask?: string; // default ask if omitted
  answer: string; // teacher's correct answer
  distractors: DraftDistractor[];
}

export interface BuiltCustomKit {
  kit: Kit;
  /** rejections — the builder UI surfaces these next to the field */
  errors: { itemIndex: number; field: "prompt" | "answer" | "distractor"; message: string }[];
}

const cleanText = (s: string, max: number) =>
  s.replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, max);

/**
 * Build a Kit from teacher drafts. Validation is total: any bad field is
 * reported and dropped — the kit that comes back is always safe to run
 * through the pipeline. Skills are one-per-item (BKT posteriors per item
 * concept); every distractor becomes a kit-scoped misconception the
 * Pathologist can match and cluster into storms.
 */
export function buildCustomKit(draftName: string, drafts: DraftItem[]): BuiltCustomKit {
  const errors: BuiltCustomKit["errors"] = [];
  const items: Item[] = [];
  const skills: Skill[] = [];
  const misconceptions: Misconception[] = [];

  let kept = 0;
  drafts.forEach((d, itemIndex) => {
    const prompt = cleanText(d.prompt, 140);
    if (prompt.length < 3) {
      errors.push({ itemIndex, field: "prompt", message: "prompt must be at least 3 characters" });
      return;
    }
    const answer = parseRationalInput(d.answer);
    if (!answer) {
      errors.push({ itemIndex, field: "answer", message: `"${d.answer}" is not an exact number — fractions, decimals, and negatives are fine` });
      return;
    }
    // the teacher's correct answer must not collide with a distractor
    const seen = new Set<string>();
    const signatures: Record<string, R[]> = {};
    let dKept = 0;
    d.distractors.forEach((dis, dIndex) => {
      const value = parseRationalInput(dis.value);
      const label = cleanText(dis.label, 60);
      if (!value) {
        errors.push({ itemIndex, field: "distractor", message: `distractor "${dis.value}" is not an exact number` });
        return;
      }
      if (value.n === answer.n && value.d === answer.d) {
        errors.push({ itemIndex, field: "distractor", message: `"${dis.value}" equals the correct answer` });
        return;
      }
      const key = `${value.n}/${value.d}`;
      if (seen.has(key)) return;
      seen.add(key);
      const itemId = `c${kept + 1}`;
      const mcId = `X-${itemId}-${dKept + 1}`;
      misconceptions.push({
        id: mcId,
        name: label || `Expected wrong answer ${dKept + 1}`,
        short: label
          ? `${label} (→ ${dis.value.trim()})`
          : `Students who wrote ${dis.value.trim()}`,
        description: label
          ? `A wrong answer the teacher expects: "${dis.value.trim()}" — ${label}. Students who write it are grouped by signature, exactly like the research taxonomy.`
          : `A teacher-labeled wrong answer ("${dis.value.trim()}"). Every student who writes it is clustered into one storm.`,
        tells: [],
        citation: "teacher-labeled distractor",
        skills: [`x${kept + 1}`],
        strategy: `Small-group station: students who wrote "${dis.value.trim()}" re-explain their steps aloud; contrast with the correct method on the board, then a fresh item checks the transfer.`,
      });
      signatures[mcId] = [value];
      dKept++;
    });
    if (d.distractors.length > 0 && dKept === 0) {
      // distractors were offered but all invalid — the item still runs, it just
      // can't diagnose (honest: wrong answers become undetected-errors)
    }
    const itemId = `c${kept + 1}`;
    const skillId = `x${kept + 1}`;
    const ask = cleanText(d.ask ?? "", 140) || "Work it out and write your answer. Then explain HOW you got it.";
    skills.push({
      id: skillId,
      name: prompt.length > 48 ? prompt.slice(0, 45) + "…" : prompt,
      short: `Q${kept + 1}`,
    });
    items.push({
      id: itemId,
      skill: skillId,
      prompt,
      ask,
      type: "numeric",
      correct: answer,
      signatures,
    });
    kept++;
  });

  const name = cleanText(draftName, 48) || "My custom kit";
  const kit: Kit = {
    id: "custom",
    name: `Custom — ${name}`,
    blurb: `${kept} teacher-built item${kept === 1 ? "" : "s"} with teacher-labeled distractor signatures.`,
    minutes: Math.max(1, Math.round(kept * 0.4)),
    skills,
    items,
    misconceptions,
    isCustom: true,
  };
  return { kit, errors };
}

// ---------------------------------------------------------------------------
// student-facing serialization (what the join page renders)
// ---------------------------------------------------------------------------

export interface StudentItem {
  id: string;
  prompt: string;
  ask: string;
  type: "numeric" | "choice";
  options?: string[];
}

export function studentItems(kit: Kit): StudentItem[] {
  return kit.items.map((i) => ({
    id: i.id,
    prompt: i.prompt,
    ask: i.ask,
    type: i.type,
    options: i.type === "choice" ? i.options : undefined,
  }));
}
