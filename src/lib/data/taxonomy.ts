/**
 * The misconception taxonomy — DENDRITE's diagnostic vocabulary.
 *
 * Every entry is a documented, named pattern from mathematics-education
 * research. Citations are only included where we verified the source.
 * Signature patterns are checked deterministically against the student's
 * parsed answer + written explanation.
 */

export interface Misconception {
  id: string;
  name: string;
  short: string; // one-line teacher description
  description: string;
  /** what the wrong thinking "sounds like" — used for lexical confirmation */
  tells: RegExp[];
  citation?: string;
  /** which skills it poisons */
  skills: string[];
  /** intervention strategy (Architect's policy input) */
  strategy: string;
}

export const MISCONCEPTIONS: Misconception[] = [
  {
    id: "M-MEDIANT",
    name: "Mediant addition",
    short: "Adds tops AND bottoms: 2/3 + 1/4 = 3/7",
    description:
      "When adding fractions, the student adds numerators together and denominators together, producing the mediant. The mediant is a real mathematical object (it is what you get when you average rates), which is why this error is so sticky — the answer 'looks like' a fraction should.",
    tells: [
      /add(ed)? (the )?(tops|numerators|top)( and| &) (the )?(bottoms|denominators|bottom)/i,
      /top.*bottom.*add|add.*top.*bottom/i,
      /\bmediant\b/i,
    ],
    citation:
      "Stigler, Givvin & Thompson (2010), 'What Community College Developmental Mathematics Students Understand About Mathematics', MathAMATYC Educator",
    skills: ["s2-add-unlike", "s2-add-same"],
    strategy:
      "Length model: both fractions drawn as bars on the SAME unit; students literally see 3/7 land outside both originals. Then 'common denominator rescue' routine.",
  },
  {
    id: "M-WNB",
    name: "Whole-number bias",
    short: "Treats numerators & denominators as independent whole numbers",
    description:
      "The student applies whole-number reasoning to fractions: bigger denominator means bigger fraction, or compares only numerators. This is the single most documented misconception in fraction learning — children treat the two integers as separate objects, not a single magnitude.",
    tells: [
      /\b\d+\s*is bigger (than|>)\s*\d+\b/i,
      /bigger (number|denominator|bottom)/i,
      /11 (is )?(bigger|greater|more)/i,
      /whole number/i,
    ],
    citation: "Ni & Zhou (2005), 'Teaching and learning fraction and rational numbers: the origins and implications of whole number bias', Educational Psychologist 40(1)",
    skills: ["s5-compare", "s1-simplify", "s2-add-unlike"],
    strategy:
      "Number-line placement task: student physically places 1/2, 3/7, 3/11 — smaller denominators stretch longer. Magnitude before procedure.",
  },
  {
    id: "M-GAP",
    name: "Gap thinking",
    short: "Compares by 'how far from the whole' instead of by ratio",
    description:
      "The student compares a fraction to 1 by counting the gap (denominator minus numerator) rather than reasoning about the ratio. Fails whenever two fractions have different denominators: 3/4 and 2/3 are both 'one away from the whole', so the student calls them equal.",
    tells: [
      /one (away|off|piece) (from|short of)/i,
      /both (are )?(only )?one (away|off)/i,
      /\d+\s*-\s*\d+\s*=\s*\d+.*(gap|away|left)/i,
      /gap/i,
    ],
    skills: ["s5-compare"],
    strategy:
      "Same-denominator re-write: convert 3/4 vs 2/3 to 9/12 vs 8/12 so the gap logic collapses; then benchmark against 1/2 and 1.",
  },
  {
    id: "M-UNIT",
    name: "Unit confusion",
    short: "'Thirds are bigger than fourths' — reasons about piece size only",
    description:
      "The student correctly notices that unit fractions get smaller as denominators grow, but forgets to weigh how MANY pieces there are. Concludes 2/3 > 3/4 because 'thirds are bigger than fourths'.",
    tells: [
      /thirds? (are|is) bigger/i,
      /bigger pieces?(,| so| because)/i,
      /pieces? (are|is) bigger/i,
    ],
    skills: ["s5-compare"],
    strategy:
      "Two-color fraction bars: count pieces AND measure piece size. Explicit vocabulary drill: 'how many' vs 'how big'.",
  },
  {
    id: "M-OPCONF",
    name: "Operation confusion",
    short: "Uses the wrong operation's procedure (adds on a multiplication item)",
    description:
      "Under time pressure, the student reaches for the most familiar procedure: they add when asked to multiply, or subtract when asked to divide. The written explanation usually reveals they never read the operation sign.",
    tells: [
      /add(ed)? (it|them|the)/i,
      /plus|added together/i,
      /subtract(ed)?|took away|minused/i,
    ],
    skills: ["s3-multiply", "s4-divide", "s2-add-unlike"],
    strategy:
      "Operation sort: 20 flashcards, student sorts by operation BEFORE solving. Sign-reading ritual: circle the operation, say it aloud, then compute.",
  },
  {
    id: "M-XMULT",
    name: "Cross-multiplication overextension",
    short: "Cross-multiplies everywhere — even for multiplication",
    description:
      "The student over-generalizes the cross-multiplication trick (valid for comparing fractions and for division) into plain multiplication: a/b × c/d becomes (a·d)/(b·c).",
    tells: [
      /cross[- ]?multipl/i,
      /butterfly/i,
      /multipl(y|ied) (across|diagonal|cross)/i,
    ],
    skills: ["s3-multiply", "s5-compare"],
    strategy:
      "Area model: literally draw the rectangle for 1/2 × 1/3 and count the overlap. Connect 'of' language: 'half OF a third'.",
  },
  {
    id: "M-FLIP",
    name: "Inverted flip",
    short: "In division, flips the wrong fraction (3 ÷ 1/2 = 1/6)",
    description:
      "The classic division error: the student knows division involves flipping, but flips the first number (the dividend) instead of the divisor — or skips the flip and multiplies straight across.",
    tells: [
      /flip(ped)? (the )?(first|left|3)/i,
      /flip(ped)? the wrong/i,
      /flipped.*then multipl/i,
      /switch(ed)? (the )?(first|left)/i,
    ],
    skills: ["s4-divide"],
    strategy:
      "Keep-Change-Flip chant with visual: 'How many halves fit in 3?' — count them on a number line (6). Meaning before mantra.",
  },
  {
    id: "M-REDSUB",
    name: "Subtractive reduction",
    short: "Simplifies by subtracting the same number from top and bottom",
    description:
      "The student 'cancels' by subtracting: 4/6 becomes 2/4 by taking 2 off each part. The result 'looks simpler' but is a different number, because subtraction changes the ratio.",
    tells: [
      /subtract(ed)? (the|2|two) (same|from|off)/i,
      /took 2 (off|from) (each|both)/i,
      /cancel?ed? by (subtracting|taking)/i,
    ],
    skills: ["s1-simplify"],
    strategy:
      "Balancing scale: show 4/6 and 2/4 as different pizza remainders. Equivalence must preserve value: divide, never subtract.",
  },
  {
    id: "M-TOPS",
    name: "Numerator-only addition",
    short: "Adds numerators but keeps one denominator (2/3 + 1/4 = 3/3)",
    description:
      "The student adds the tops and reuses one of the original denominators, as if the bottom were a label rather than a quantity that participates in the arithmetic.",
    tells: [
      /add(ed)? (the )?tops?( only| just)?/i,
      /kept (the )?(same )?(bottom|denominator)/i,
      /bottom stays/i,
    ],
    citation: "Stigler, Givvin & Thompson (2010), MathAMATYC Educator",
    skills: ["s2-add-unlike"],
    strategy:
      "Unlike-denominator alarm drill: if the bottoms differ, STOP — the fold-the-paper routine first, then add.",
  },
];

export const MISCONCEPTION_BY_ID: Record<string, Misconception> =
  Object.fromEntries(MISCONCEPTIONS.map((m) => [m.id, m]));

/** For the architecture diagram / roster: DENDRITE's agents. */
export interface AgentSpec {
  id: string;
  name: string;
  glyph: string;
  role: string;
  engine: "deterministic" | "hybrid";
}

export const AGENTS: AgentSpec[] = [
  { id: "scribe", name: "Scribe", glyph: "✎", role: "Reads handwriting: parses answers & reasoning to exact rationals", engine: "hybrid" },
  { id: "tracer", name: "Tracer", glyph: "◈", role: "Bayesian Knowledge Tracing: per-skill mastery posteriors", engine: "deterministic" },
  { id: "pathologist", name: "Pathologist", glyph: "⚕", role: "Diagnoses misconceptions against the research taxonomy", engine: "hybrid" },
  { id: "cartographer", name: "Cartographer", glyph: "⌖", role: "Draws the live knowledge map from mastery + clusters", engine: "deterministic" },
  { id: "architect", name: "Architect", glyph: "◧", role: "Designs 3-station reteach plans from the policy table", engine: "hybrid" },
  { id: "gardener", name: "Gardener", glyph: "↻", role: "FSRS memory scheduler: when to re-check each student", engine: "deterministic" },
  { id: "herald", name: "Herald", glyph: "❝", role: "Drafts parent updates behind a readability gate", engine: "hybrid" },
  { id: "maestro", name: "Maestro", glyph: "⌘", role: "Orchestrator: routes every event, enforces contracts, streams the feed", engine: "deterministic" },
];
