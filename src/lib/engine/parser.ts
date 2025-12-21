/**
 * Scribe's deterministic extraction core.
 *
 * Parses the messy reality of student handwriting typed into a phone:
 *   "2/3 + 1/4 = 3/7 because you just add the tops and bottoms"
 *   "i think its 0.9166"
 *   "3 over 7"
 *   "one half"
 *   "2 1/2"
 *
 * A tiny recursive-descent parser over exact rationals — the spine of
 * answer reading. Whatever it cannot read surfaces honestly as
 * uninterpretable; the rest of the pipeline never guesses.
 */
import {
  Rational,
  addRat,
  divRat,
  mulRat,
  rat,
  subRat,
} from "./rational";

export interface ParsedAnswer {
  /** null when nothing parseable was found */
  value: Rational | null;
  /** "exact" when parsed as a fraction/integer, "approx" for decimals */
  kind: "exact" | "approx" | "none";
  /** how confident Scribe is in the extraction, 0..1 */
  confidence: number;
  /** the raw span the value was extracted from */
  extracted: string | null;
  /** true when the student wrote an intermediate expression like "2/3 + 1/4" */
  showedWork: boolean;
}

const NUMBER_WORDS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7,
  eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13,
  fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18,
  nineteen: 19, twenty: 20,
};

const FRACTION_WORDS: Record<string, [number, number]> = {
  "half": [1, 2], "halves": [1, 2], "third": [1, 3], "thirds": [1, 3],
  "quarter": [1, 4], "quarters": [1, 4], "fourth": [1, 4], "fourths": [1, 4],
  "fifth": [1, 5], "fifths": [1, 5], "sixth": [1, 6], "sixths": [1, 6],
  "seventh": [1, 7], "sevenths": [1, 7], "eighth": [1, 8], "eighths": [1, 8],
  "ninth": [1, 9], "ninths": [1, 9], "tenth": [1, 10], "tenths": [1, 10],
  "eleventh": [1, 11], "elevenths": [1, 11], "twelfth": [1, 12],
  "twelfths": [1, 12], "thirteenth": [1, 13], "thirteenths": [1, 13],
  "fifteenth": [1, 15], "fifteenths": [1, 15], "sixteenth": [1, 16],
  "sixteenths": [1, 16],
};

/** Longest-first alternations so "seventeen sevenths" matches whole words. */
const NUM_WORD_ALT = Object.keys(NUMBER_WORDS)
  .sort((a, b) => b.length - a.length)
  .join("|");
const DEN_WORD_ALT = Object.keys(FRACTION_WORDS)
  .sort((a, b) => b.length - a.length)
  .join("|");

/** Strip filler: everything after causal markers is reasoning, not the answer. */
function stripReasoning(s: string): string {
  const head = s.split(/\b(because|since|so |bc|cuz|which is|thats why|that's why|idk|i think|maybe)\b/i)[0];
  if (head.trim().length) return head;
  // marker at the very start ("i think its 0.9166") — keep the tail instead
  return s.replace(/^(i think|maybe|idk|bc|cuz)\s+/i, "");
}

/** If a student wrote "a/b = c/d", the answer is the last side. */
function takeFinalSide(s: string): string {
  if (s.includes("=")) {
    const parts = s.split("=").filter((p) => p.trim().length);
    if (parts.length > 1) return parts[parts.length - 1];
  }
  return s;
}

/** "one and a half", "two and 3 quarters" -> mixed number. */
function parseMixedWords(s: string): Rational | null {
  const m = s.match(
    new RegExp(`^(${NUM_WORD_ALT})\\s+(?:and\\s+)?(?:a\\s+|an\\s+)?(${DEN_WORD_ALT})$`, "i")
  );
  if (!m) return null;
  const whole = NUMBER_WORDS[m[1].toLowerCase()];
  const [n, d] = FRACTION_WORDS[m[2].toLowerCase()];
  return rat(whole * d + n, d);
}

function parseWords(s: string): Rational | null {
  const t = s.trim().toLowerCase().replace(/\s+/g, " ");
  if (NUMBER_WORDS[t] !== undefined) return rat(NUMBER_WORDS[t]);
  if (FRACTION_WORDS[t]) {
    const [n, d] = FRACTION_WORDS[t];
    return rat(n, d);
  }
  const wordFrac = t.match(new RegExp(`^(${NUM_WORD_ALT})\\s+(${DEN_WORD_ALT})$`));
  if (wordFrac) {
    const num = NUMBER_WORDS[wordFrac[1]];
    const [n, d] = FRACTION_WORDS[wordFrac[2]];
    return rat(num * n, d);
  }
  return parseMixedWords(t);
}

// ---------------------------------------------------------------------------
// Recursive-descent expression parser over rationals:
//   expr := term (('+'|'-') term)*
//   term := factor (('×'|'x'|'*'|'÷'|'/') factor)*
//   factor := number ['/' number] | '(' expr ')' | mixed number
// ---------------------------------------------------------------------------

interface Tok {
  type: "num" | "op" | "lparen" | "rparen";
  value?: number;
  op?: string;
}

function tokenize(s: string): Tok[] | null {
  const out: Tok[] = [];
  let i = 0;
  const str = s.replace(/[×]/g, "*").replace(/[÷]/g, "/").replace(/[–—−]/g, "-");
  while (i < str.length) {
    const c = str[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (/[0-9]/.test(c)) {
      let num = "";
      while (i < str.length && /[0-9.]/.test(str[i])) num += str[i++];
      const f = parseFloat(num);
      if (isNaN(f)) return null;
      out.push({ type: "num", value: f });
      continue;
    }
    if ("+-*/".includes(c)) {
      out.push({ type: "op", op: c });
      i++;
      continue;
    }
    if (c === "(") {
      out.push({ type: "lparen" });
      i++;
      continue;
    }
    if (c === ")") {
      out.push({ type: "rparen" });
      i++;
      continue;
    }
    // "3 over 7"
    if (str.slice(i, i + 5).toLowerCase() === "over ") {
      out.push({ type: "op", op: "/" });
      i += 5;
      continue;
    }
    return null; // unknown char -> not a clean expression
  }
  return out.length ? out : null;
}

class ExprParser {
  pos = 0;
  constructor(private toks: Tok[]) {}

  peek(): Tok | undefined {
    return this.toks[this.pos];
  }
  next(): Tok | undefined {
    return this.toks[this.pos++];
  }

  parseExpression(): Rational | null {
    let left = this.parseTerm();
    if (!left) return null;
    while (true) {
      const t = this.peek();
      if (!t || t.type !== "op" || (t.op !== "+" && t.op !== "-")) break;
      this.next();
      const right = this.parseTerm();
      if (!right) return null;
      left = t.op === "+" ? addRat(left, right) : subRat(left, right);
    }
    return left;
  }

  parseTerm(): Rational | null {
    let left = this.parseFactor();
    if (!left) return null;
    while (true) {
      const t = this.peek();
      if (!t || t.type !== "op" || (t.op !== "*" && t.op !== "/")) break;
      this.next();
      const right = this.parseFactor();
      if (!right) return null;
      try {
        left = t.op === "*" ? mulRat(left, right) : divRat(left, right);
      } catch {
        return null;
      }
    }
    return left;
  }

  parseFactor(): Rational | null {
    const t = this.next();
    if (!t) return null;
    if (t.type === "lparen") {
      const v = this.parseExpression();
      const close = this.next();
      if (!v || !close || close.type !== "rparen") return null;
      return v;
    }
    if (t.type !== "num" || t.value === undefined) return null;
    // integer / integer (exact) or decimal (approx-but-we-can-rationalize)
    if (Number.isInteger(t.value)) {
      const nxt = this.peek();
      if (nxt && nxt.type === "op" && nxt.op === "/") {
        this.next();
        const denom = this.parseFactor();
        if (!denom || denom.n !== Math.floor(denom.n) || denom.d !== 1)
          return null;
        if (denom.n === 0) return null;
        return rat(t.value, denom.n);
      }
    }
    // decimal -> exact rational via 10^decimals
    const str = String(t.value);
    if (str.includes(".")) {
      const decs = str.split(".")[1].length;
      return rat(Math.round(t.value * 10 ** decs), 10 ** decs);
    }
    return rat(t.value);
  }
}

export function parseExpression(s: string): Rational | null {
  const toks = tokenize(s);
  if (!toks) return null;
  const p = new ExprParser(toks);
  const v = p.parseExpression();
  if (!v || p.pos !== toks.length) return null; // must consume everything
  return v;
}

// ---------------------------------------------------------------------------
// Conclusion-first writers. Half of a real class explains BEFORE answering:
//   "12 goes in so 11/12"          ·  "not 3/11, its 3/7"
//   "i made them 8/12 and 3/12 then added and got 11/24"
// The value AFTER the last conclusion marker is the answer; everything before
// it is work. Bare integers never count as conclusions here ("the 12" in
// work is not an answer).
// ---------------------------------------------------------------------------
const STRONG_CONCLUSION =
  /\b(?:so|got|gets|answer\s*:|answer is|equals|came\s*to|comes\s*to|that\s*makes|makes)\b/gi;
const WEAK_CONCLUSION = /\b(?:is|it'?s|its)\b/gi;

function extractFromText(s: string): {
  value: Rational;
  kind: "exact" | "approx";
  extracted: string;
} | null {
  const finalSide = takeFinalSide(s).trim();
  const expr = parseExpression(finalSide);
  if (expr) return { value: expr, kind: "exact", extracted: finalSide };
  const stripped = finalSide
    .replace(/^(is |it's |its |i got |answer: |answer is )/, "")
    .trim();
  const words = parseWords(stripped);
  if (words) return { value: words, kind: "exact", extracted: finalSide };
  const frac = finalSide.match(/(-?\d+)\s*(?:\/| over )\s*(\d+)/);
  if (frac && parseInt(frac[2], 10) !== 0) {
    return {
      value: rat(parseInt(frac[1], 10), parseInt(frac[2], 10)),
      kind: "exact",
      extracted: frac[0],
    };
  }
  const dec = finalSide.match(/-?\d+\.\d+/);
  if (dec) {
    const decs = dec[0].split(".")[1].length;
    return {
      value: rat(Math.round(parseFloat(dec[0]) * 10 ** decs), 10 ** decs),
      kind: "approx",
      extracted: dec[0],
    };
  }
  return null;
}

function conclusionTail(
  s: string,
  strong: boolean
): { value: Rational; kind: "exact" | "approx"; extracted: string } | null {
  const re = strong ? STRONG_CONCLUSION : WEAK_CONCLUSION;
  re.lastIndex = 0;
  let m: RegExpExecArray | null;
  let last = -1;
  while ((m = re.exec(s))) last = m.index + m[0].length;
  if (last < 0) return null;
  const tail = s.slice(last).trim();
  if (!tail) return null;
  const hit = extractFromText(tail);
  return hit ? { value: hit.value, kind: hit.kind, extracted: hit.extracted } : null;
}

/**
 * Main entry: parse a student's raw written answer into a rational.
 * Strategy (deterministic, in order):
 *  1. zero-denominators and unicode slashes are normalized/hard-stopped
 *  2. strip reasoning, take final side of "="
 *  3. leading answer, then conclusion-first tails ("...so 11/12", "not 3/11, its 3/7")
 *  4. full expression parse (captures "2/3 + 1/4" as shown work)
 *  5. word numbers ("one half", "eleven twelfths", "six")
 *  6. fall back to the first "a/b" or decimal anywhere in the text
 */
export function parseStudentAnswer(raw: string): ParsedAnswer {
  const cleaned = raw
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ")
    // unicode fraction slash (2⁄4) and division slash are plain slashes
    .replace(/[\u2044\u2215]/g, "/");
  // a zero denominator is not a number — honest "uninterpretable", never 5
  if (/(^|\s)(-?\d+)\s*\/\s*0(?!\d)/.test(cleaned)) {
    return { value: null, kind: "none", confidence: 0, extracted: null, showedWork: false };
  }
  const noReasoning = stripReasoning(cleaned).trim();

  // Mixed numerals first: "2 1/2", "1 3 over 4" -> rat(2*2+1, 2)
  const mixed = noReasoning.match(
    /^(\d+)\s+(\d+)\s*(?:\/| over )\s*(\d+)(?=\s*[.,;:!?)]|\s+(?:because|since|so |i |its |it's |and |then )|$)/
  );
  if (mixed) {
    const w = parseInt(mixed[1], 10);
    const n = parseInt(mixed[2], 10);
    const d = parseInt(mixed[3], 10);
    return {
      value: rat(w * d + n, d || 1),
      kind: "exact",
      confidence: 0.9,
      extracted: mixed[0],
      showedWork: false,
    };
  }

  // Leading answer: the student stated the answer FIRST, then showed work
  // ("11/12. i made the bottoms the same first, 2/3 = 8/12…"). Only when the
  // leading number is NOT the start of an expression (no operator follows).
  const lead = noReasoning.match(
    /^(\d+\s*\/\s*\d+|\d+\.\d+)(?!\s*[+\-*/×÷])(?=\s*[.,;:!?)\n]|\s+(?:because|since|so |i |its |it's |and |then )|$)/
  );
  if (lead) {
    const lv = parseExpression(lead[1]);
    if (lv) {
      return {
        value: lv,
        kind: "exact",
        confidence: 0.9,
        extracted: lead[1],
        showedWork: /=|\bover\b/.test(noReasoning) || /\d\s*[+\-*/×÷]\s*\d/.test(noReasoning),
      };
    }
  }

  // Conclusion-first writers: the answer follows the work ("...so 11/12",
  // "...and got 11/24", "not 3/11, its 3/7").
  const strongTail = conclusionTail(cleaned, true);
  if (strongTail) {
    return {
      value: strongTail.value,
      kind: strongTail.kind,
      confidence: 0.85,
      extracted: strongTail.extracted,
      showedWork: true,
    };
  }
  const weakTail = conclusionTail(cleaned, false);
  if (weakTail) {
    return {
      value: weakTail.value,
      kind: weakTail.kind,
      confidence: 0.75,
      extracted: weakTail.extracted,
      showedWork: true,
    };
  }

  const finalSide = takeFinalSide(noReasoning).trim();

  // Full expression / single fraction
  const expr = parseExpression(finalSide);
  if (expr) {
    return {
      value: expr,
      kind: "exact",
      confidence: 0.95,
      extracted: finalSide,
      showedWork: /\s[+\-*/]\s|\bover\b/.test(finalSide) || /\d\s*[+\-*/×÷]\s*\d/.test(cleaned),
    };
  }

  // Word forms
  const words = parseWords(finalSide.replace(/^(is |it's |its |i got |answer: )/, "").trim());
  if (words) {
    return {
      value: words,
      kind: "exact",
      confidence: 0.8,
      extracted: finalSide,
      showedWork: false,
    };
  }

  // Regex fallback: first a/b (with optional spaces or "over"), then decimal, then integer
  const frac = finalSide.match(/(-?\d+)\s*(?:\/| over )\s*(\d+)/);
  if (frac && parseInt(frac[2], 10) !== 0) {
    const v = rat(parseInt(frac[1], 10), parseInt(frac[2], 10));
    return { value: v, kind: "exact", confidence: 0.7, extracted: frac[0], showedWork: false };
  }
  const dec = finalSide.match(/-?\d+\.\d+/);
  if (dec) {
    const str = dec[0];
    const decs = str.split(".")[1].length;
    return {
      value: rat(Math.round(parseFloat(str) * 10 ** decs), 10 ** decs),
      kind: "approx",
      confidence: 0.65,
      extracted: str,
      showedWork: false,
    };
  }
  const int = finalSide.match(/-?\d+/);
  if (int) {
    return {
      value: rat(parseInt(int[0], 10)),
      kind: "exact",
      confidence: 0.5,
      extracted: int[0],
      showedWork: false,
    };
  }
  return { value: null, kind: "none", confidence: 0, extracted: null, showedWork: false };
}

/** Negation scanner shared by choice extraction and the rubric's lexical tells. */
const NEGATOR_RE =
  /\b(?:not|never|no|don'?t|didn'?t|doesn'?t|isn'?t|aren'?t|wasn'?t|won'?t|wouldn'?t|can'?t|cannot|hardly|barely)\b|\w+n['’]t\b/gi;

export function negatedAt(text: string, index: number): boolean {
  NEGATOR_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = NEGATOR_RE.exec(text))) {
    if (m.index >= index) break;
    // "no wait" is a correction of the PREVIOUS mention, not a negator of the next
    if (m[0].toLowerCase() === "no" && /^\s*wait\b/i.test(text.slice(m.index + 2, m.index + 10)))
      continue;
    const between = text.slice(m.index + m[0].length, index);
    if (between.length <= 30 && !/[.!?]/.test(between)) return true;
  }
  return false;
}

/** Correction phrases void the mention just before them ("2/3, no wait 3/4"). */
const CORRECTION_RE =
  /,?\s*(?:no wait|wait,|wait no|actually|scratch that|never mind|nevermind|oops|j\/k|jk)\b/i;

function correctedAt(text: string, index: number, length: number): boolean {
  return CORRECTION_RE.test(text.slice(index + length, index + length + 30));
}

/** For comparison items: which of the two fractions did the student pick? */
export function extractChoice(raw: string, options: string[]): string | null {
  const cleaned = raw.toLowerCase();
  // equality claims FIRST: "same. 3/4 is one away and 2/3 is one away so they tie"
  // names both fractions — the tie language is the answer. But "same amount of
  // pieces" in a correct explanation is NOT a tie claim, so we require the
  // equality word to end its sentence or directly precede "because".
  if (
    /\b(same|equal|equally|identical|tie|tied)\b\s*[,.;:!?]/.test(cleaned) ||
    /\bequal because\b|\bthey tie\b|\bit'?s a tie\b|\bboth are (the )?(same|equal|one away)\b/.test(cleaned)
  )
    return "EQUAL";
  // Collect every mention of every option; self-corrections ("not 3/11, its
  // 3/7") and negated mentions don't count — the student's final pick does.
  const mentions: { opt: string; i: number }[] = [];
  for (const opt of options) {
    const o = opt.toLowerCase();
    let from = 0;
    while (true) {
      const i = cleaned.indexOf(o, from);
      if (i === -1) break;
      mentions.push({ opt, i });
      from = i + o.length;
    }
  }
  if (!mentions.length) return null;
  mentions.sort((a, b) => a.i - b.i);
  const alive = mentions.filter(
    (m) => !negatedAt(cleaned, m.i) && !correctedAt(cleaned, m.i, m.opt.length)
  );
  if (alive.length) return alive[0].opt;
  return mentions[mentions.length - 1].opt;
}
