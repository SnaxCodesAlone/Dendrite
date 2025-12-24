/**
 * render-report-sample — builds a realistic synthetic DEN-4721 snapshot and
 * paints the analysis pdf so the layout can be inspected by hand.
 *
 * deterministic end to end: fixed roster, fixed timestamps, no randomness.
 * run: bun run scripts/render-report-sample.ts
 * writes dendrite-report-sample.pdf into the working directory.
 *
 * buildSampleSnap + SAMPLE_EXTRAS are also the fixture the vitest suite
 * runs against (src/lib/report/analysisPdf.test.ts imports them).
 */
import { buildAnalysisPdf } from "../src/lib/report/analysisPdf";
import type {
  Snap,
  SnapEvent,
  SnapHerald,
  SnapPlan,
  SnapReview,
  SnapStorm,
  SnapStudent,
} from "../src/lib/types/console";

// room 214, grade 7 fractions — apr 11 2025, 14:32 utc
const T0 = Date.UTC(2025, 3, 11, 14, 32, 0);

const SKILLS = [
  { id: "s1-simplify", name: "Equivalent fractions & simplifying", short: "simplify" },
  { id: "s2-add-unlike", name: "Adding fractions with unlike denominators", short: "add unlike" },
  { id: "s3-multiply", name: "Multiplying fractions & whole numbers", short: "multiply" },
  { id: "s4-divide", name: "Dividing by a fraction", short: "divide" },
  { id: "s5-compare", name: "Comparing & ordering fractions", short: "compare" },
];

// ---------------------------------------------------------------------------
// roster — 28 students: [name, items, correct, mastery s1..s5, misconceptions, undetected]
// mastery values are bkt posteriors (0-1); live stragglers have fewer items.
// ---------------------------------------------------------------------------

type Row = [string, number, number, [number, number, number, number, number], Record<string, number>, number];

const ROSTER: Row[] = [
  ["Amara Okafor", 8, 8, [0.93, 0.95, 0.9, 0.88, 0.92], {}, 0],
  ["Diego Fuentes", 8, 7, [0.55, 0.78, 0.82, 0.7, 0.5], { "M-WNB": 2 }, 0],
  ["Priya Sharma", 8, 7, [0.9, 0.86, 0.88, 0.35, 0.85], { "M-FLIP": 1 }, 0],
  ["Noah Kim", 7, 6, [0.8, 0.75, 0.82, 0.7, 0.78], {}, 0],
  ["Zainab Hassan", 8, 8, [0.9, 0.92, 0.88, 0.86, 0.9], {}, 0],
  ["Liam Chen", 8, 7, [0.72, 0.7, 0.75, 0.68, 0.74], {}, 0],
  ["Maya Thompson", 8, 7, [0.85, 0.82, 0.8, 0.78, 0.84], {}, 0],
  ["Ethan Park", 8, 6, [0.7, 0.45, 0.4, 0.72, 0.68], { "M-OPCONF": 1 }, 0],
  ["Sofia Rossi", 8, 6, [0.3, 0.72, 0.8, 0.75, 0.7], { "M-REDSUB": 1 }, 0],
  ["Andre Johnson", 8, 5, [0.6, 0.28, 0.3, 0.55, 0.62], { "M-MEDIANT": 1 }, 0],
  ["Yuki Tanaka", 8, 6, [0.78, 0.8, 0.82, 0.3, 0.35], { "M-FLIP": 1, "M-GAP": 1 }, 0],
  ["Omar Haddad", 8, 6, [0.65, 0.3, 0.75, 0.7, 0.72], { "M-TOPS": 2 }, 0],
  ["Grace Liu", 8, 6, [0.82, 0.8, 0.78, 0.75, 0.32], { "M-UNIT": 1 }, 0],
  ["Kwame Mensah", 8, 4, [0.6, 0.42, 0.2, 0.25, 0.65], { "M-OPCONF": 3 }, 0],
  ["Isabella Cruz", 8, 6, [0.75, 0.78, 0.22, 0.7, 0.72], { "M-XMULT": 1 }, 0],
  ["Rohan Gupta", 8, 6, [0.7, 0.72, 0.75, 0.68, 0.5], {}, 0],
  ["Marcus Reed", 8, 3, [0.25, 0.1, 0.12, 0.5, 0.2], { "M-MEDIANT": 3, "M-WNB": 2 }, 0],
  ["Leah Fischer", 8, 3, [0.5, 0.15, 0.2, 0.45, 0.18], { "M-MEDIANT": 3, "M-UNIT": 1 }, 0],
  ["Jamal Wright", 8, 3, [0.3, 0.12, 0.28, 0.4, 0.3], { "M-MEDIANT": 2, "M-REDSUB": 1 }, 0],
  ["Chloe Nguyen", 8, 2, [0.4, 0.1, 0.15, 0.35, 0.12], { "M-MEDIANT": 2, "M-WNB": 2 }, 0],
  ["Tomas Nowak", 7, 3, [0.35, 0.2, 0.3, 0.4, 0.25], { "M-TOPS": 1 }, 1],
  ["Aisha Diallo", 8, 4, [0.25, 0.3, 0.5, 0.55, 0.6], { "M-REDSUB": 2 }, 0],
  ["Nina Petrova", 8, 2, [0.2, 0.15, 0.18, 0.12, 0.1], { "M-WNB": 2, "M-GAP": 1, "M-XMULT": 1 }, 1],
  ["Carlos Silva", 6, 1, [0.15, 0.1, 0.12, 0.08, 0.1], { "M-WNB": 2, "M-XMULT": 1 }, 2],
  ["Hannah Baker", 8, 3, [0.4, 0.5, 0.2, 0.25, 0.55], { "M-OPCONF": 2 }, 1],
  ["Jonas Weber", 8, 2, [0.2, 0.15, 0.2, 0.15, 0.15], { "M-WNB": 2 }, 1],
  ["Ben Foster", 8, 1, [0.1, 0.08, 0.1, 0.15, 0.2], { "M-FLIP": 1, "M-REDSUB": 1 }, 2],
  ["Fatima Zahra", 8, 3, [0.45, 0.2, 0.25, 0.3, 0.5], { "M-MEDIANT": 2 }, 0],
];

// the two live stragglers (fewer items streamed so far)
const LIVE = new Set(["s21", "s24"]);

// ---------------------------------------------------------------------------
// storms — 11 clusters across all 5 skills, ids in the engine's
// `${skill}::${mcId}` format. every member also carries the mc in their
// roster row above, so the report stays internally consistent.
// ---------------------------------------------------------------------------

const STORMS: SnapStorm[] = [
  {
    id: "s2-add-unlike::M-MEDIANT",
    skill: "s2-add-unlike",
    misconceptionId: "M-MEDIANT",
    misconceptionName: "Mediant addition",
    severity: 0.85,
    confidence: 0.9,
    evidenceQuote: "I added the tops and the bottoms: 2/3 + 1/4 = 3/7",
    students: [
      { studentId: "s17", name: "Marcus Reed", quote: "I added the tops and the bottoms: 2/3 + 1/4 = 3/7" },
      { studentId: "s18", name: "Leah Fischer", quote: "you just add the top numbers then the bottom numbers" },
      { studentId: "s19", name: "Jamal Wright", quote: "2+1 = 3 and 3+4 = 7, so it's 3/7" },
      { studentId: "s20", name: "Chloe Nguyen", quote: "add the tops, add the bottoms — it works every time" },
      { studentId: "s10", name: "Andre Johnson", quote: "3/7 because 2+1 and then 3+4" },
      { studentId: "s28", name: "Fatima Zahra", quote: "I added them straight across and got 3/7" },
    ],
    size: 6,
  },
  {
    id: "s5-compare::M-WNB",
    skill: "s5-compare",
    misconceptionId: "M-WNB",
    misconceptionName: "Whole-number bias",
    severity: 0.75,
    confidence: 0.88,
    evidenceQuote: "3/11 is bigger because 11 is bigger than 7",
    students: [
      { studentId: "s17", name: "Marcus Reed", quote: "3/11 is bigger because 11 is bigger than 7" },
      { studentId: "s20", name: "Chloe Nguyen", quote: "the bottom number is bigger so the fraction is bigger" },
      { studentId: "s23", name: "Nina Petrova", quote: "11 is more than 7 so 3/11 wins" },
      { studentId: "s24", name: "Carlos Silva", quote: "3/11 since 11 > 7 so it's more" },
      { studentId: "s26", name: "Jonas Weber", quote: "2/3 because the numbers are lower... no wait, 3/11" },
    ],
    size: 5,
  },
  {
    id: "s1-simplify::M-REDSUB",
    skill: "s1-simplify",
    misconceptionId: "M-REDSUB",
    misconceptionName: "Subtractive reduction",
    severity: 0.62,
    confidence: 0.81,
    evidenceQuote: "I took 2 off the top and 2 off the bottom: 4/6 = 2/4",
    students: [
      { studentId: "s09", name: "Sofia Rossi", quote: "I took 2 off the top and 2 off the bottom: 4/6 = 2/4" },
      { studentId: "s22", name: "Aisha Diallo", quote: "I subtracted 2 from each number — 2/4 is smaller" },
      { studentId: "s19", name: "Jamal Wright", quote: "took 2 off each part, looks simpler" },
      { studentId: "s27", name: "Ben Foster", quote: "2/4 — you take 2 away from the top and the bottom" },
    ],
    size: 4,
  },
  {
    id: "s4-divide::M-FLIP",
    skill: "s4-divide",
    misconceptionId: "M-FLIP",
    misconceptionName: "Inverted flip",
    severity: 0.6,
    confidence: 0.8,
    evidenceQuote: "I flipped the first one: 3 ÷ 1/2 = 1/6",
    students: [
      { studentId: "s05", name: "Priya Sharma", quote: "I flipped the first one: 3 ÷ 1/2 = 1/6" },
      { studentId: "s11", name: "Yuki Tanaka", quote: "flip 3 into 1/3, then multiply across" },
      { studentId: "s27", name: "Ben Foster", quote: "you flip the first number and times it" },
    ],
    size: 3,
  },
  {
    id: "s3-multiply::M-OPCONF",
    skill: "s3-multiply",
    misconceptionId: "M-OPCONF",
    misconceptionName: "Operation confusion",
    severity: 0.55,
    confidence: 0.82,
    evidenceQuote: "5/6? I added them: 1/2 + 1/3",
    students: [
      { studentId: "s14", name: "Kwame Mensah", quote: "5/6? I added them: 1/2 + 1/3" },
      { studentId: "s25", name: "Hannah Baker", quote: "I added it: 3 plus a half" },
      { studentId: "s08", name: "Ethan Park", quote: "added together — I didn't read the sign" },
    ],
    size: 3,
  },
  {
    id: "s3-multiply::M-XMULT",
    skill: "s3-multiply",
    misconceptionId: "M-XMULT",
    misconceptionName: "Cross-multiplication overextension",
    severity: 0.48,
    confidence: 0.74,
    evidenceQuote: "Cross-multiply: 1×3 on top and 2×1 on the bottom, so 3/2",
    students: [
      { studentId: "s15", name: "Isabella Cruz", quote: "cross-multiply: 1×3 on top and 2×1 on the bottom, so 3/2" },
      { studentId: "s23", name: "Nina Petrova", quote: "butterfly method gives 3/2" },
      { studentId: "s24", name: "Carlos Silva", quote: "I multiplied across the diagonals" },
    ],
    size: 3,
  },
  {
    id: "s2-add-unlike::M-TOPS",
    skill: "s2-add-unlike",
    misconceptionId: "M-TOPS",
    misconceptionName: "Numerator-only addition",
    severity: 0.45,
    confidence: 0.72,
    evidenceQuote: "3/4 — add the tops, keep the bottom",
    students: [
      { studentId: "s12", name: "Omar Haddad", quote: "3/4 — add the tops, keep the bottom" },
      { studentId: "s21", name: "Tomas Nowak", quote: "2+1 = 3 and the bottom stays the same" },
    ],
    size: 2,
  },
  {
    id: "s5-compare::M-GAP",
    skill: "s5-compare",
    misconceptionId: "M-GAP",
    misconceptionName: "Gap thinking",
    severity: 0.4,
    confidence: 0.68,
    evidenceQuote: "They are equal — both are one away from the whole",
    students: [
      { studentId: "s11", name: "Yuki Tanaka", quote: "they are equal, both are one away from the whole" },
      { studentId: "s23", name: "Nina Petrova", quote: "same — both are missing one piece" },
    ],
    size: 2,
  },
  {
    id: "s5-compare::M-UNIT",
    skill: "s5-compare",
    misconceptionId: "M-UNIT",
    misconceptionName: "Unit confusion",
    severity: 0.38,
    confidence: 0.66,
    evidenceQuote: "2/3 is bigger because thirds are bigger than fourths",
    students: [
      { studentId: "s13", name: "Grace Liu", quote: "2/3 is bigger because thirds are bigger than fourths" },
      { studentId: "s18", name: "Leah Fischer", quote: "the pieces are bigger, so 2/3" },
    ],
    size: 2,
  },
  {
    id: "s4-divide::M-OPCONF",
    skill: "s4-divide",
    misconceptionId: "M-OPCONF",
    misconceptionName: "Operation confusion",
    severity: 0.35,
    confidence: 0.7,
    evidenceQuote: "3 minus a half is 2 and a half",
    students: [
      { studentId: "s14", name: "Kwame Mensah", quote: "3 minus a half is 2 and a half" },
      { studentId: "s25", name: "Hannah Baker", quote: "I took the half away from the 3" },
    ],
    size: 2,
  },
  {
    id: "s1-simplify::M-WNB",
    skill: "s1-simplify",
    misconceptionId: "M-WNB",
    misconceptionName: "Whole-number bias",
    severity: 0.3,
    confidence: 0.6,
    evidenceQuote: "4/5 — I took one off the top and one off the bottom",
    students: [
      { studentId: "s02", name: "Diego Fuentes", quote: "4/5 — I took one off the top and one off the bottom" },
      { studentId: "s24", name: "Carlos Silva", quote: "smaller numbers: 4/5 must be simpler" },
    ],
    size: 2,
  },
];

// ---------------------------------------------------------------------------
// reteach plans — architect output for the four biggest storms. strategies
// and citations are the real ones from the taxonomy policy table.
// ---------------------------------------------------------------------------

const PLANS: SnapPlan[] = [
  {
    stormId: "s2-add-unlike::M-MEDIANT",
    skill: "s2-add-unlike",
    misconceptionId: "M-MEDIANT",
    headline: "Mediant addition × 6 students on Adding fractions with unlike denominators",
    strategy:
      "Length model: both fractions drawn as bars on the SAME unit; students literally see 3/7 land outside both originals. Then the 'common denominator rescue' routine.",
    citation:
      "Stigler, Givvin & Thompson (2010), 'What Community College Developmental Mathematics Students Understand About Mathematics', MathAMATYC Educator",
    stations: [
      {
        station: "reteach",
        title: "Fraction-bar rebuild",
        minutes: 12,
        grouping: "whole-class",
        steps: [
          "Cold-open with the exact item students missed (2/3 + 1/4) — collect predictions before teaching.",
          "Draw both fractions as bars on the same unit; the class watches 3/7 land outside both originals.",
          "Name the trap: adding tops and bottoms makes the mediant (an average of rates), not the sum.",
          "Check for transfer: one fresh item, same trap, new numbers.",
        ],
      },
      {
        station: "practice",
        title: "Common-denominator rescue",
        minutes: 10,
        grouping: "pairs",
        steps: [
          "6-item unlike-denominator set with the mediant distractor engineered into every item.",
          "Pairs justify each step aloud; the listener's only job is to check the unit stayed the same.",
          "Self-check with answer explanations; remaining misses get flagged for Gardener follow-up.",
        ],
      },
      {
        station: "extend",
        title: "Recipe math",
        minutes: 8,
        grouping: "independent",
        steps: [
          "Half a cup plus a third of a cup — does 2/5 of a cup make sense? Measure it.",
          "Write-your-reasoning exit ticket becomes the re-scan item.",
        ],
      },
    ],
    students: ["Marcus Reed", "Leah Fischer", "Jamal Wright", "Chloe Nguyen", "Andre Johnson", "Fatima Zahra"],
  },
  {
    stormId: "s5-compare::M-WNB",
    skill: "s5-compare",
    misconceptionId: "M-WNB",
    headline: "Whole-number bias × 5 students on Comparing & ordering fractions",
    strategy:
      "Number-line placement task: student physically places 1/2, 3/7, 3/11 — smaller denominators stretch longer. Magnitude before procedure.",
    citation:
      "Ni & Zhou (2005), 'Teaching and learning fraction and rational numbers: the origins and implications of whole number bias', Educational Psychologist 40(1)",
    stations: [
      {
        station: "reteach",
        title: "Number-line doubles",
        minutes: 10,
        grouping: "small-group",
        steps: [
          "Place 1/2, 3/7 and 3/11 on a physical number line — smaller denominators stretch longer.",
          "Magnitude talk: 'how many' vs 'how big' — the two questions these five students keep merging.",
        ],
      },
      {
        station: "practice",
        title: "Magnitude sort",
        minutes: 10,
        grouping: "pairs",
        steps: [
          "20 fraction cards sorted least to greatest against benchmark anchors 0, 1/2 and 1.",
          "Pairs defend two placements each using benchmarks only — no common denominators allowed.",
        ],
      },
      {
        station: "extend",
        title: "Benchmark card game",
        minutes: 8,
        grouping: "pairs",
        steps: [
          "War-style: flip two fractions, bigger magnitude takes the trick; a wrong claim loses it.",
          "Loser explains the benchmark they ignored — that sentence is the point of the game.",
        ],
      },
    ],
    students: ["Marcus Reed", "Chloe Nguyen", "Nina Petrova", "Carlos Silva", "Jonas Weber"],
  },
  {
    stormId: "s4-divide::M-FLIP",
    skill: "s4-divide",
    misconceptionId: "M-FLIP",
    headline: "Inverted flip × 3 students on Dividing by a fraction",
    strategy:
      "Keep-Change-Flip chant with visual: 'How many halves fit in 3?' — count them on a number line (6). Meaning before mantra.",
    stations: [
      {
        station: "reteach",
        title: "How many halves fit?",
        minutes: 12,
        grouping: "small-group",
        steps: [
          "Keep-change-flip chant with a visual: how many halves fit in 3? Count them on the number line (6).",
          "Meaning before mantra — every flip is justified by the model, never memorized.",
        ],
      },
      {
        station: "practice",
        title: "Keep-change-flip drills",
        minutes: 8,
        grouping: "pairs",
        steps: [
          "10 division items where the wrong flip produces a visibly absurd answer (1/6 instead of 6).",
          "Pairs swap papers and circle the flip each partner actually performed.",
        ],
      },
      {
        station: "extend",
        title: "Measuring-cup math",
        minutes: 10,
        grouping: "independent",
        steps: [
          "A recipe needs 3 cups and the cup holds 1/2 — write the division sentence and solve it.",
          "Exit ticket: one sentence on WHY the flip works.",
        ],
      },
    ],
    students: ["Priya Sharma", "Yuki Tanaka", "Ben Foster"],
  },
  {
    stormId: "s1-simplify::M-REDSUB",
    skill: "s1-simplify",
    misconceptionId: "M-REDSUB",
    headline: "Subtractive reduction × 4 students on Equivalent fractions & simplifying",
    strategy:
      "Balancing scale: show 4/6 and 2/4 as different pizza remainders. Equivalence must preserve value: divide, never subtract.",
    stations: [
      {
        station: "reteach",
        title: "Balancing scale",
        minutes: 12,
        grouping: "whole-class",
        steps: [
          "Show 4/6 and 2/4 as pizza remainders — same amount of pizza or different?",
          "Equivalence must preserve value: divide, never subtract. Contrast both paths side by side.",
        ],
      },
      {
        station: "practice",
        title: "Divide-never-subtract set",
        minutes: 10,
        grouping: "pairs",
        steps: [
          "8-item simplify set with the subtractive distractor engineered into every item.",
          "Pairs mark each other's work against a printed answer-explanation sheet.",
        ],
      },
      {
        station: "extend",
        title: "Paper-folding equivalence",
        minutes: 8,
        grouping: "independent",
        steps: [
          "Fold a paper strip into 6 parts, shade 4; refold the same strip into 3 — what happened to the shading?",
          "Write the equivalence sentence the fold proves.",
        ],
      },
    ],
    students: ["Sofia Rossi", "Aisha Diallo", "Jamal Wright", "Ben Foster"],
  },
];

// gardener queue — fsrs cards for the students who missed the most
const REVIEWS: SnapReview[] = [
  { studentName: "Marcus Reed", skill: "s2-add-unlike", dueInDays: 2, stability: 1.2, difficulty: 8.1 },
  { studentName: "Chloe Nguyen", skill: "s2-add-unlike", dueInDays: 2, stability: 0.9, difficulty: 8.6 },
  { studentName: "Nina Petrova", skill: "s3-multiply", dueInDays: 1, stability: 0.4, difficulty: 9.2 },
  { studentName: "Ben Foster", skill: "s4-divide", dueInDays: 1, stability: 0.5, difficulty: 8.9 },
  { studentName: "Leah Fischer", skill: "s5-compare", dueInDays: 3, stability: 1.6, difficulty: 7.4 },
  { studentName: "Kwame Mensah", skill: "s4-divide", dueInDays: 4, stability: 2.8, difficulty: 6.7 },
  { studentName: "Aisha Diallo", skill: "s1-simplify", dueInDays: 3, stability: 1.9, difficulty: 7.1 },
  { studentName: "Diego Fuentes", skill: "s1-simplify", dueInDays: 5, stability: 3.4, difficulty: 5.9 },
];

// ---------------------------------------------------------------------------
// snapshot assembly — metrics are derived from the roster so the report can
// never disagree with the numbers it prints.
// ---------------------------------------------------------------------------

export function buildSampleSnap(): Snap {
  const students: SnapStudent[] = ROSTER.map((r, i) => {
    const [name, items, correct, mastery, misconceptions, undetected] = r;
    const [s1, s2, s3, s4, s5] = mastery;
    return {
      id: `s${String(i + 1).padStart(2, "0")}`,
      name,
      live: LIVE.has(`s${String(i + 1).padStart(2, "0")}`),
      items,
      correct,
      mastery: { "s1-simplify": s1, "s2-add-unlike": s2, "s3-multiply": s3, "s4-divide": s4, "s5-compare": s5 },
      misconceptions,
      undetected,
      scannedAt: T0 + 210_000 + i * 173_000,
    };
  });

  const itemsScored = students.reduce((a, s) => a + s.items, 0);
  const correctTotal = students.reduce((a, s) => a + s.correct, 0);
  const diagnosed = students.reduce((a, s) => a + Object.values(s.misconceptions).reduce((x, n) => x + n, 0), 0);
  const uninterpretable = 5; // blank/illegible answers across the wave
  const skillMastery = Object.fromEntries(
    SKILLS.map((sk) => {
      const vals = students.map((st) => st.mastery[sk.id]).filter((v) => typeof v === "number");
      const avg = vals.length
        ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) / 100
        : null;
      return [sk.id, avg];
    })
  );

  const events: SnapEvent[] = [
    { seq: 1, ts: T0 + 1200, agent: "maestro", level: "ok", engine: "sys", ms: 3, message: "room DEN-4721 opened — kit fractions-full, 32 seats" },
    { seq: 2, ts: T0 + 5100, agent: "scribe", level: "ok", engine: "det", ms: 41, message: "parsed 28 handwritten scans — 27 exact rationals, 1 flagged for review" },
    { seq: 3, ts: T0 + 5400, agent: "tracer", level: "ok", engine: "det", ms: 12, message: "bkt posteriors updated for 28 students across 5 skills" },
    { seq: 4, ts: T0 + 6100, agent: "pathologist", level: "warn", engine: "det", ms: 88, message: "signature cluster: mediant addition × 6 on add-unlike — storm ST-01 formed" },
    { seq: 5, ts: T0 + 6400, agent: "architect", level: "ok", engine: "det", ms: 54, message: "reteach plan drafted — fraction-bar rebuild (3 stations, 30 min)" },
    { seq: 6, ts: T0 + 6600, agent: "gardener", level: "ok", engine: "det", ms: 9, message: "8 retrieval checks scheduled (fsrs)" },
    { seq: 7, ts: T0 + 6900, agent: "herald", level: "warn", engine: "det", ms: 21, message: "parent note held at gate — grade 8.4 > 8.0, simplified and re-checked" },
    { seq: 8, ts: T0 + 7200, agent: "maestro", level: "ok", engine: "sys", ms: 380, message: "pipeline complete — 28 scans, 152 events, 380 ms avg" },
  ];

  const heralds: SnapHerald[] = [
    {
      studentName: "Marcus Reed",
      channel: "parent",
      text: "Dear family — a quick note on Marcus's math work. One idea keeps tripping him up: he adds the tops and the bottoms when adding fractions. His number sense is strong otherwise; a 2-minute practice card went home. — the Room 214 math team",
      gradeLevel: 6.8,
      passed: true,
      engine: "template",
    },
    {
      studentName: "Nina Petrova",
      channel: "parent",
      text: "Dear family — a quick note on Nina's math work. This scan is still mapping her strengths; several fraction ideas need another look. A 2-minute practice card went home. — the Room 214 math team",
      gradeLevel: 7.4,
      passed: true,
      engine: "template",
    },
  ];

  return {
    code: "DEN-4721",
    className: "Room 214",
    topic: "Grade 7 fractions",
    isDemo: false,
    createdAt: T0,
    status: "complete",
    replaying: false,
    ablated: false,
    wave: 3,
    totalExpected: null,
    seats: 32,
    liveCount: students.filter((s) => s.live).length,
    kit: {
      id: "fractions-full",
      name: "Fractions — full diagnostic",
      isCustom: false,
      itemCount: 8,
      minutes: 3,
      skills: SKILLS,
    },
    students,
    storms: STORMS,
    plans: PLANS,
    reviews: REVIEWS,
    heralds,
    narratives: {
      "s2-add-unlike::M-MEDIANT":
        "6 students produced the same signature of 'Mediant addition' across independent items — a conceptual gap, not careless slips. The mediant answer 'looks like' a fraction should, which is why it survives teaching.",
      "s5-compare::M-WNB":
        "5 students read fractions as two independent whole numbers — the single most documented misconception in fraction learning. Every one of them also missed the benchmark comparison, so start with magnitude, not procedure.",
    },
    tips: {
      "s2-add-unlike::M-MEDIANT":
        "ask for a prediction before the cold-open — mediant students are confident, and being visibly wrong on the board is what opens the door.",
      "s5-compare::M-WNB": "keep the number line taped to the desk for the whole week, not just the station.",
    },
    events,
    metrics: {
      students: students.length,
      itemsScored,
      accuracy: itemsScored ? Math.round((correctTotal / itemsScored) * 100) / 100 : 0,
      diagnosedMisconceptions: diagnosed,
      uninterpretable,
      storms: STORMS.length,
      plans: PLANS.length,
      reviewsScheduled: REVIEWS.length,
      detEvents: 152,
      detRatio: 100,
      avgPipelineMs: 380,
      skillMastery,
    },
  };
}

/** ai reads that ship with the sample — teacher-review tooling, clearly labeled */
export const SAMPLE_EXTRAS = {
  aiSummary: {
    provider: "anthropic",
    model: "claude-sonnet-4-5",
    text: "Twenty-eight of 32 seats scanned in wave 3, median pipeline 380 ms. Class accuracy is just under 60%, but the average hides a clean split: ten students sit at 85%+ on every skill while two documented clusters carry the class — mediant addition on unlike-denominator addition (6 students) and whole-number bias on comparison (5 students). Both have ready reteach plans. Priority: run Fraction-bar rebuild with the mediant group tomorrow while the number-line placement task runs for the comparison group, then re-scan both skills in one week. The remaining signatures are scattered singles; two uninterpretable scans are worth a quick handwriting check.",
  },
  stormReads: {
    "s2-add-unlike::M-MEDIANT": {
      provider: "anthropic",
      model: "claude-sonnet-4-5",
      text: "Textbook mediant behavior: six students added numerators and denominators straight across, which produces the average of two rates, not their sum. This is procedure-seeking, not random error — the answer 'looks like' a fraction should, which is exactly why it survives teaching. The fraction-bar station attacks the unit directly; expect the rescue routine to need a second pass for Marcus, Leah and Chloe, whose signatures repeated across independent items.",
    },
    "s5-compare::M-WNB": {
      provider: "anthropic",
      model: "claude-sonnet-4-5",
      text: "The classic magnitude error from the Ni & Zhou literature: these five students read fractions as two independent whole numbers, so a bigger denominator reads as 'more'. Note the overlap — Marcus and Chloe also carry mediant signatures, so their comparison errors may be collateral. Start with physical number-line placement before any symbolic procedure.",
    },
  } as Record<string, { provider: string; model: string; text: string }>,
};

// ---------------------------------------------------------------------------
// main — paint the pdf, write it, report size + page count
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  const snap = buildSampleSnap();
  const doc = buildAnalysisPdf(snap, SAMPLE_EXTRAS);
  const bytes = new Uint8Array(doc.output("arraybuffer"));
  const bun = globalThis as unknown as {
    Bun: { write(dest: string, data: Uint8Array): Promise<number | Uint8Array> };
  };
  const written = await bun.Bun.write("dendrite-report-sample.pdf", bytes);
  console.log(
    `dendrite-report-sample.pdf — ${bytes.byteLength} bytes · ${doc.getNumberOfPages()} pages · ${written} written`
  );
}

const meta = import.meta as ImportMeta & { main?: boolean };
if (meta.main) {
  await main();
}
