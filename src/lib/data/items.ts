/**
 * The item bank — Grade 7 fraction scan.
 *
 * Every item is open-response: students must WRITE their answer and their
 * reasoning. Diagnosis lives in the words, not the checkbox.
 *
 * For each item we precompute the CORRECT answer and the characteristic
 * WRONG answer for every misconception signature. This numeric evidence +
 * the student's own words = Pathologist's deterministic diagnosis core.
 */
import { rat, Rational } from "../engine/rational";

export interface Skill {
  id: string;
  name: string;
  short: string;
}

export const SKILLS: Skill[] = [
  { id: "s1-simplify", name: "Equivalent fractions & simplifying", short: "simplify" },
  { id: "s2-add-unlike", name: "Adding fractions with unlike denominators", short: "add unlike" },
  { id: "s3-multiply", name: "Multiplying fractions & whole numbers", short: "multiply" },
  { id: "s4-divide", name: "Dividing by a fraction", short: "divide" },
  { id: "s5-compare", name: "Comparing & ordering fractions", short: "compare" },
];

export const SKILL_BY_ID: Record<string, Skill> = Object.fromEntries(
  SKILLS.map((s) => [s.id, s])
);

export interface Item {
  id: string;
  skill: string;
  prompt: string;
  /** how the question is phrased in the student UI */
  ask: string;
  type: "numeric" | "choice";
  options?: string[]; // for choice items
  correct: Rational;
  correctLabel?: string; // for choice items
  /**
   * characteristic wrong answers per misconception.
   * Numeric evidence: if the student's parsed answer equals one of these,
   * the listed misconception is (provisionally) the diagnosis.
   */
  signatures: Record<string, Rational[]>;
}

export const ITEMS: Item[] = [
  {
    id: "q1",
    skill: "s2-add-unlike",
    prompt: "2/3 + 1/4 = ___",
    ask: "Work it out and write your answer. Then explain HOW you got it.",
    type: "numeric",
    correct: rat(11, 12),
    signatures: {
      "M-MEDIANT": [rat(3, 7)],
      "M-TOPS": [rat(3, 3), rat(3, 4)],
      "M-OPCONF": [rat(11, 24)], // converted (8/12, 3/12) then added tops AND bottoms -> 11/24
    },
  },
  {
    id: "q2",
    skill: "s5-compare",
    prompt: "Which is bigger: 3/7 or 3/11?",
    ask: "Pick the bigger one and explain how you know.",
    type: "choice",
    options: ["3/7", "3/11"],
    correct: rat(3, 7),
    correctLabel: "3/7",
    signatures: {
      // WNB: "3/11 is bigger because 11 > 7"
      "M-WNB": [rat(3, 11)],
      "M-GAP": [rat(3, 11)],
    },
  },
  {
    id: "q3",
    skill: "s3-multiply",
    prompt: "1/2 × 1/3 = ___",
    ask: "Work it out and write your answer. Then explain HOW you got it.",
    type: "numeric",
    correct: rat(1, 6),
    signatures: {
      "M-OPCONF": [rat(5, 6)], // added instead of multiplying
      "M-MEDIANT": [rat(2, 5)], // "multiplied" by adding tops and bottoms
      "M-XMULT": [rat(3, 2)], // cross-multiplied: (1×3)/(2×1)
    },
  },
  {
    id: "q4",
    skill: "s4-divide",
    prompt: "3 ÷ 1/2 = ___",
    ask: "Work it out and write your answer. Then explain HOW you got it.",
    type: "numeric",
    correct: rat(6, 1),
    signatures: {
      "M-FLIP": [rat(1, 6), rat(1, 3)], // flipped the first / flipped & multiplied
      "M-OPCONF": [rat(5, 2)], // subtracted: 3 - 1/2 = 2 1/2
      "M-WNB": [rat(3, 2)], // multiplied straight across without flip
    },
  },
  {
    id: "q5",
    skill: "s1-simplify",
    prompt: "Write a fraction equal to 4/6 using smaller numbers.",
    ask: "Simplify 4/6. Then explain what you did.",
    type: "numeric",
    correct: rat(2, 3),
    signatures: {
      "M-REDSUB": [rat(2, 4), rat(2, 6)], // subtracted same off top & bottom / top only
      "M-WNB": [rat(4, 5)], // "took 1 off each": 3/5? — accepted variants live here
    },
  },
  {
    id: "q6",
    skill: "s2-add-unlike",
    prompt: "2/5 + 1/2 = ___",
    ask: "Work it out and write your answer. Then explain HOW you got it.",
    type: "numeric",
    correct: rat(9, 10),
    signatures: {
      "M-MEDIANT": [rat(3, 7)],
      "M-TOPS": [rat(3, 5), rat(3, 2)],
      "M-OPCONF": [rat(9, 20)], // converted (4/10, 5/10) then added tops AND bottoms
    },
  },
  {
    id: "q7",
    skill: "s3-multiply",
    prompt: "2 × 1/5 = ___",
    ask: "Work it out and write your answer. Then explain HOW you got it.",
    type: "numeric",
    correct: rat(2, 5),
    signatures: {
      "M-WNB": [rat(2, 10)], // multiplied top AND bottom by 2
      "M-OPCONF": [rat(3, 5)], // added
    },
  },
  {
    id: "q8",
    skill: "s5-compare",
    prompt: "Which is bigger: 3/4 or 2/3?",
    ask: "Pick the bigger one and explain how you know.",
    type: "choice",
    options: ["3/4", "2/3"],
    correct: rat(3, 4),
    correctLabel: "3/4",
    signatures: {
      "M-GAP": [rat(1, 1)], // "equal" -> encoded as 1/1
      "M-UNIT": [rat(2, 3)], // "thirds are bigger than fourths"
      "M-WNB": [rat(2, 3)], // "2/3 because the numbers are closer" / denominators
    },
  },
];

export const ITEM_BY_ID: Record<string, Item> = Object.fromEntries(
  ITEMS.map((i) => [i.id, i])
);
