/**
 * The Rubric — deterministic scoring & signature detection.
 *
 * For every (item, student answer) we produce:
 *  - correctness in [0,1]  (exact rational match, or tolerance match on decimals)
 *  - matched signature(s): numeric evidence (answer equals a known
 *    characteristic wrong answer) CONFIRMED by lexical evidence (the
 *    student's explanation contains the misconception's "tells")
 *  - a verbatim quote (the receipt — Pathologist must cite student words)
 *
 * Scoring is pure pattern matching, every time — deterministic, rule-based,
 * no exceptions.
 */
import { Item } from "../data/items";
import { FRACTIONS_FULL, Kit, kitItemById, kitMcById } from "../data/kits";
import { ParsedAnswer, extractChoice, negatedAt, parseStudentAnswer } from "./parser";
import { Rational, answerMatches, eqRat } from "./rational";

export interface SignatureEvidence {
  misconceptionId: string;
  numericMatch: boolean;
  lexicalMatch: boolean;
  confidence: number; // 0..1
}

export interface RubricResult {
  itemId: string;
  skill: string;
  raw: string;
  parsed: ParsedAnswer;
  /** 1 = fully correct, 0.5 = correct value unconfirmed/decimal, 0 = incorrect */
  score: number;
  correct: boolean;
  signatures: SignatureEvidence[];
  /** the strongest diagnosis, if any */
  diagnosis: SignatureEvidence | null;
  /** verbatim quote of the student's reasoning (truncated) */
  quote: string;
  /** classification for the Pathologist */
  bucket: "correct" | "diagnosed" | "undetected-error" | "uninterpretable";
}

/** Scoring runs against a kit (curated or teacher-built). The default is
 * the original fractions bank, so every existing call site and test keeps
 * working unchanged. */
export function scoreAnswer(
  itemId: string,
  rawAnswer: string,
  kit: Kit = FRACTIONS_FULL
): RubricResult {
  const item = kitItemById(kit)[itemId];
  if (!item) {
    // unknown item for this kit — degrade honestly, never crash
    return {
      itemId,
      skill: "unknown",
      raw: rawAnswer.trim().slice(0, 140),
      parsed: { kind: "none", value: null, confidence: 0, extracted: null, showedWork: false },
      score: 0,
      correct: false,
      signatures: [],
      diagnosis: null,
      quote: rawAnswer.trim().slice(0, 140),
      bucket: "uninterpretable",
    };
  }
  const MC = kitMcById(kit);
  const parsed = parseStudentAnswer(rawAnswer);
  const raw = rawAnswer.trim();
  const quote = raw.length > 140 ? raw.slice(0, 137) + "…" : raw;

  // ---- choice items -------------------------------------------------------
  if (item.type === "choice") {
    const choice = extractChoice(rawAnswer, item.options || []);
    let correct = false;
    let value: Rational | null = null;
    if (choice === "EQUAL") {
      value = rat1();
    } else if (choice) {
      // choice strings are of the form "a/b"
      const [n, d] = choice.split("/").map((x) => parseInt(x, 10));
      value = { n, d };
      correct = item.correctLabel === choice;
    }
    const signatures: SignatureEvidence[] = [];
    if (!correct && value) {
      for (const [mcId, wrongs] of Object.entries(item.signatures)) {
        const numericMatch = wrongs.some((w) => value && eqRat(w, value));
        const mc = MC[mcId];
        const lexicalMatch = mc ? mc.tells.some((t) => lexicalHit(rawAnswer, t)) : false;
        if (numericMatch || lexicalMatch) {
          signatures.push({
            misconceptionId: mcId,
            numericMatch,
            lexicalMatch,
            confidence: clamp((numericMatch ? 0.55 : 0.2) + (lexicalMatch ? 0.4 : 0)),
          });
        }
      }
    }
    const best = bestSignature(signatures);
    const interpretable = value !== null;
    return {
      itemId,
      skill: item.skill,
      raw,
      parsed: { ...parsed, value: value ?? parsed.value, kind: value ? "exact" : parsed.kind },
      score: correct ? 1 : 0,
      correct,
      signatures,
      diagnosis: best,
      quote,
      bucket: correct
        ? "correct"
        : best
        ? "diagnosed"
        : interpretable
        ? "undetected-error"
        : "uninterpretable",
    };
  }

  // ---- numeric items ------------------------------------------------------
  const correct = answerMatches(toStudent(parsed), item.correct);
  const signatures: SignatureEvidence[] = [];
  if (!correct && parsed.value) {
    for (const [mcId, wrongs] of Object.entries(item.signatures)) {
      const numericMatch = wrongs.some((w) => eqRat(w, parsed.value!));
      const mc = MC[mcId];
      const lexicalMatch = mc ? mc.tells.some((t) => lexicalHit(rawAnswer, t)) : false;
      // numeric match alone is strong (0.72); lexical alone is weak (0.35); both: 0.95
      if (numericMatch || lexicalMatch) {
        signatures.push({
          misconceptionId: mcId,
          numericMatch,
          lexicalMatch,
          confidence: numericMatch && lexicalMatch
            ? 0.95
            : numericMatch
            ? 0.72
            : 0.35,
        });
      }
    }
  }
  const best = bestSignature(signatures);
  const score = correct ? 1 : 0;
  return {
    itemId,
    skill: item.skill,
    raw,
    parsed,
    score,
    correct: score >= 0.5,
    signatures,
    diagnosis: best,
    quote,
    bucket: correct
      ? "correct"
      : best
      ? "diagnosed"
      : parsed.value
      ? "undetected-error"
      : "uninterpretable",
  };
}

function bestSignature(sigs: SignatureEvidence[]): SignatureEvidence | null {
  if (!sigs.length) return null;
  return sigs.reduce((a, b) => (b.confidence > a.confidence ? b : a));
}

/**
 * A lexical tell only counts when the student actually asserts it —
 * "I did NOT add the tops and the bottoms" is a denial, not a tell.
 */
function lexicalHit(raw: string, tell: RegExp): boolean {
  const re = new RegExp(tell.source, tell.flags.replace("g", "") + "g");
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw))) {
    if (!negatedAt(raw, m.index)) return true;
  }
  return false;
}

function rat1(): Rational {
  return { n: 1, d: 1 };
}

function clamp(x: number): number {
  return Math.max(0, Math.min(1, x));
}

/** Batch score one student's whole scan. */
export function scoreStudent(
  answers: Record<string, string>,
  kit: Kit = FRACTIONS_FULL
): RubricResult[] {
  return Object.entries(answers).map(([itemId, raw]) =>
    scoreAnswer(itemId, raw, kit)
  );
}

/** All items that exercise a skill — used by Tracer. */
export function itemsForSkill(skillId: string, kit: Kit = FRACTIONS_FULL): Item[] {
  return kit.items.filter((i) => i.skill === skillId);
}

/** Adapt ParsedAnswer to answerMatches' stricter input. */
function toStudent(p: ParsedAnswer): { kind: "exact" | "approx"; value: Rational } | null {
  if (!p.value) return null;
  return { kind: p.kind === "approx" ? "approx" : "exact", value: p.value };
}
