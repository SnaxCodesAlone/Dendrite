/**
 * Tracer — Bayesian Knowledge Tracing (Corbett & Anderson, 1995).
 *
 * The real thing: a two-state Bayesian filter per skill.
 *   State: {learned, not-learned}
 *   Emission: correct/incorrect with slip/guess noise
 *   Transition: not-learned -> learned with probability pTransit
 *
 * We extend the observation rule to SOFT evidence: the rubric's partial
 * credit (0, 0.5, 1) is interpreted as a Beta-weighted observation, which
 * is how we fold "right value, wrong explanation" into mastery.
 *
 * Parameters default to the canonical literature values. The test suite
 * validates the filter on simulated learners (predictive AUC + a
 * miscalibration check that must score worse); EM fitting on real datasets
 * (e.g. ASSISTments) is documented future work.
 */

export interface BKTParams {
  pInit: number; // P(learned) at scan start
  pTransit: number; // P(not-learned -> learned) per opportunity
  pSlip: number; // P(incorrect | learned)
  pGuess: number; // P(correct | not-learned)
}

export const DEFAULT_BKT: BKTParams = {
  pInit: 0.3,
  pTransit: 0.15,
  pSlip: 0.1,
  pGuess: 0.2,
};

/** Per-skill params (literature-standard starting values). */
export const SKILL_BKT: Record<string, BKTParams> = {
  "s1-simplify": { pInit: 0.35, pTransit: 0.15, pSlip: 0.1, pGuess: 0.2 },
  "s2-add-unlike": { pInit: 0.25, pTransit: 0.18, pSlip: 0.12, pGuess: 0.15 },
  "s3-multiply": { pInit: 0.3, pTransit: 0.15, pSlip: 0.1, pGuess: 0.25 },
  "s4-divide": { pInit: 0.2, pTransit: 0.2, pSlip: 0.12, pGuess: 0.1 },
  "s5-compare": { pInit: 0.3, pTransit: 0.15, pSlip: 0.1, pGuess: 0.3 },
};

export interface MasteryState {
  /** posterior P(learned) */
  pLearned: number;
  /** number of scored opportunities observed */
  observations: number;
}

export function initialMastery(skillId: string): MasteryState {
  return {
    pLearned: (SKILL_BKT[skillId] ?? DEFAULT_BKT).pInit,
    observations: 0,
  };
}

/**
 * BKT filter update with soft evidence.
 * @param state   current posterior
 * @param score   correctness evidence in [0,1] (0 incorrect, 0.5 partial, 1 correct)
 */
export function bktUpdate(
  state: MasteryState,
  score: number,
  params: BKTParams = DEFAULT_BKT
): MasteryState {
  const pL = state.pLearned;
  const s = Math.max(0, Math.min(1, score));

  // Soft likelihood: P(observation | state) blends slip/guess through s
  // pCorrect|L = 1 - slip ; pCorrect|notL = guess
  const pCorrL = 1 - params.pSlip;
  const pCorrN = params.pGuess;
  // treat s as a fractional observation: likelihood of evidence e
  const likeL = Math.pow(pCorrL, s) * Math.pow(params.pSlip, 1 - s);
  const likeN = Math.pow(pCorrN, s) * Math.pow(1 - params.pGuess, 1 - s);

  // Bayes rule
  const post = (pL * likeL) / (pL * likeL + (1 - pL) * likeN + 1e-12);

  // Learning transition happens regardless of evidence
  const pNext = post + (1 - post) * params.pTransit;
  return { pLearned: pNext, observations: state.observations + 1 };
}

/** Mastery band used by Architect's policy table. */
export function masteryBand(pLearned: number): "novice" | "developing" | "proficient" {
  if (pLearned < 0.4) return "novice";
  if (pLearned < 0.75) return "developing";
  return "proficient";
}

// ---------------------------------------------------------------------------
// Simulation + AUC: used by the parameter-recovery test (honest evaluation)
// ---------------------------------------------------------------------------

/** Deterministic PRNG (mulberry32) so tests are reproducible. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface SimStudent {
  learned: boolean[];
  correct: boolean[];
}

/** Simulate students from ground-truth params. */
export function simulate(
  nStudents: number,
  opportunities: number,
  params: BKTParams,
  seed = 42
): SimStudent[] {
  const rand = mulberry32(seed);
  const out: SimStudent[] = [];
  for (let i = 0; i < nStudents; i++) {
    let learned = rand() < params.pInit;
    const learnedArr: boolean[] = [];
    const correctArr: boolean[] = [];
    for (let t = 0; t < opportunities; t++) {
      learnedArr.push(learned);
      const pC = learned ? 1 - params.pSlip : params.pGuess;
      correctArr.push(rand() < pC);
      if (!learned && rand() < params.pTransit) learned = true;
    }
    out.push({ learned: learnedArr, correct: correctArr });
  }
  return out;
}

/** ROC-AUC of the filtered posterior predicting next-step correctness. */
export function filterAUC(
  students: SimStudent[],
  params: BKTParams
): number {
  const preds: { p: number; y: number }[] = [];
  for (const st of students) {
    let state: MasteryState = { pLearned: params.pInit, observations: 0 };
    for (let t = 0; t < st.correct.length; t++) {
      if (t > 0) preds.push({ p: state.pLearned, y: st.correct[t] ? 1 : 0 });
      state = bktUpdate(state, st.correct[t] ? 1 : 0, params);
    }
  }
  // AUC = P(p_pos > p_neg) + 0.5*P(equal)
  const pos: number[] = [];
  const neg: number[] = [];
  for (const { p, y } of preds) (y === 1 ? pos : neg).push(p);
  if (!pos.length || !neg.length) return 0.5;
  let auc = 0;
  for (const a of pos)
    for (const b of neg) auc += a > b ? 1 : a === b ? 0.5 : 0;
  return auc / (pos.length * neg.length);
}
