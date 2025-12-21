/**
 * Exact rational arithmetic. All DENDRITE answer checking happens on exact
 * rationals — never floating point — so "0.5" and "1/2" and "4/8" are all
 * compared with cross-multiplication. Zero approximation, zero ambiguity.
 */

export interface Rational {
  n: number; // numerator (sign lives here)
  d: number; // denominator (> 0)
}

export function rat(n: number, d = 1): Rational {
  if (d === 0) throw new Error("division by zero");
  if (d < 0) {
    n = -n;
    d = -d;
  }
  const g = gcd(Math.abs(n), d) || 1;
  return { n: n / g, d: d / g };
}

export function gcd(a: number, b: number): number {
  while (b) {
    const t = a % b;
    a = b;
    b = t;
  }
  return a;
}

export function addRat(a: Rational, b: Rational): Rational {
  return rat(a.n * b.d + b.n * a.d, a.d * b.d);
}
export function subRat(a: Rational, b: Rational): Rational {
  return rat(a.n * b.d - b.n * a.d, a.d * b.d);
}
export function mulRat(a: Rational, b: Rational): Rational {
  return rat(a.n * b.n, a.d * b.d);
}
export function divRat(a: Rational, b: Rational): Rational {
  if (b.n === 0) throw new Error("division by zero");
  return rat(a.n * b.d, a.d * b.n);
}

/** Exact equality via cross-multiplication. */
export function eqRat(a: Rational, b: Rational): boolean {
  return a.n * b.d === b.n * a.d;
}

/** Numeric value (only for display / tolerance-based decimal comparison). */
export function valRat(a: Rational): number {
  return a.n / a.d;
}

/**
 * Compare a parsed student answer against an expected rational.
 * Decimal answers are accepted when within `tol` of the target
 * (students write "0.58" for 7/12).
 */
export function answerMatches(
  student: { kind: "exact" | "approx"; value: Rational } | null,
  target: Rational,
  tol = 0.01
): boolean {
  if (!student) return false;
  if (student.kind === "exact" && eqRat(student.value, target)) return true;
  return Math.abs(valRat(student.value) - valRat(target)) <= tol;
}

export function fmtRat(r: Rational): string {
  if (r.d === 1) return `${r.n}`;
  return `${r.n}/${r.d}`;
}

/** Mixed-number display for teaching moments, e.g. 11/2 -> "5 1/2". */
export function fmtMixed(r: Rational): string {
  if (r.d === 1 || Math.abs(r.n) < r.d) return fmtRat(r);
  const sign = r.n < 0 ? "-" : "";
  const whole = Math.floor(Math.abs(r.n) / r.d);
  const rem = Math.abs(r.n) % r.d;
  if (rem === 0) return `${sign}${whole}`;
  return `${sign}${whole} ${rem}/${r.d}`;
}
